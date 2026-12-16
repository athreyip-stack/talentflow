"""Executable validation suite.

Each case runs the real import / workflow / permission code against an isolated
in-memory database seeded from the supplied practice-data.csv. The observed
outcome is captured from what the code actually returned or raised. Nothing is
hard-coded as passing. Results are stored in the main database.
"""
from __future__ import annotations

import csv
import io
import json
import time
from typing import Callable

from sqlalchemy import func, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import SEED_FILE
from app.core.permissions import DomainValidationError, PermissionDenied, WorkflowError
from app.database.session import Base, make_engine
from app.models.models import ActivityLog, Application, StatusHistory, ValidationResult, ValidationRun
from app.services import activity_service, application_service, import_service

HEADER = "application_id,role,status,submitted_date,reviewer_role\n"


def _sandbox() -> Session:
    engine = make_engine("sqlite://", poolclass=StaticPool)
    Base.metadata.create_all(engine)
    return sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)()


def _seeded() -> Session:
    db = _sandbox()
    import_service.commit_import(db, "system", SEED_FILE.name, SEED_FILE.read_bytes(),
                                 mode="seed", store_file=False, stored_path=str(SEED_FILE))
    return db


def _analyse(db: Session, name: str, content: str):
    parsed = import_service.parse_upload(name, content.encode())
    return parsed, import_service.analyse(db, parsed)


Case = Callable[[], dict]


def t01_normal() -> dict:
    db = _sandbox()
    batch = import_service.commit_import(db, "system", SEED_FILE.name, SEED_FILE.read_bytes(),
                                         mode="seed", store_file=False)
    n = db.scalar(select(func.count(Application.id)))
    statuses = dict(db.execute(select(Application.status, func.count()).group_by(Application.status)).all())
    ok = batch.imported_count == 24 and batch.rejected_count == 0 and batch.duplicate_count == 0 and n == 24
    return {
        "input": f"Supplied {SEED_FILE.name} (24 records, 5 columns)",
        "expected": "24 imported, 0 rejected, 0 duplicates; 24 rows in database",
        "observed": f"{batch.imported_count} imported, {batch.rejected_count} rejected, "
                    f"{batch.duplicate_count} duplicates; {n} rows in database; status counts {statuses}",
        "passed": ok,
        "evidence": f"ImportBatch status={batch.status}; {batch.warning_count} rows carry the non-ISO "
                    f"submitted_date warning (original text preserved)",
    }


def t02_missing() -> dict:
    db = _sandbox()
    empty, _ = _analyse(db, "empty.csv", "")
    _, rows = _analyse(db, "blank.csv", HEADER + "APPLICATION-0100,owner,,Submitted Date 1,recruiter\n"
                                                 ",agent,open,Submitted Date 2,viewer\n")
    errs = [e for r in rows for e in r.errors]
    ok = (empty.file_errors == ["The file is empty."] and len(rows) == 2
          and all(r.outcome == "rejected" for r in rows)
          and "status: required value is empty." in errs and "application_id: required value is empty." in errs)
    return {
        "input": "(a) empty file; (b) row with empty status; (c) row with empty application_id",
        "expected": "(a) file rejected 'The file is empty.'; (b)+(c) both rows rejected with 'required value is empty'",
        "observed": f"(a) file_errors={empty.file_errors}; (b)+(c) outcomes={[r.outcome for r in rows]}",
        "passed": ok,
        "evidence": "Row errors: " + " | ".join(errs),
    }


def t03_constraint() -> dict:
    db = _sandbox()
    _, rows = _analyse(db, "bad.csv", HEADER + "APPLICATION-0101,manager,approved,Submitted Date 1,admin\n")
    r = rows[0]
    ok = r.outcome == "rejected" and len(r.errors) == 3
    return {
        "input": "role='manager', status='approved', reviewer_role='admin'",
        "expected": "Row rejected with 3 'not a permitted value' errors",
        "observed": f"outcome={r.outcome}; {len(r.errors)} errors",
        "passed": ok,
        "evidence": " | ".join(r.errors),
    }


def t04_invalid_transition() -> dict:
    db = _seeded()
    try:
        application_service.transition(db, "owner", "APPLICATION-0004", to_status="pending")
        observed, ok, err = "Transition was accepted", False, None
    except WorkflowError as e:
        observed, ok, err = f"WorkflowError (HTTP 409): {e.message}", True, None
    status = db.scalar(select(Application.status).where(Application.application_id == "APPLICATION-0004"))
    ok = ok and status == "closed"
    return {
        "input": "owner requests APPLICATION-0004 closed → pending",
        "expected": "Rejected as not permitted by the workflow; status stays 'closed'",
        "observed": observed + f"; status now '{status}'",
        "passed": ok, "evidence": "No transition closed→pending exists in the state machine", "error": err,
    }


def t05_unauthorised() -> dict:
    db = _seeded()
    try:
        application_service.transition(db, "viewer", "APPLICATION-0001", action="start_review")
        observed, ok = "Action was accepted", False
    except PermissionDenied as e:
        observed, ok = f"PermissionDenied (HTTP 403): {e.message}", True
    denied = db.scalar(select(func.count(ActivityLog.id)).where(ActivityLog.outcome == "denied"))
    status = db.scalar(select(Application.status).where(Application.application_id == "APPLICATION-0001"))
    ok = ok and denied == 1 and status == "pending"
    return {
        "input": "viewer runs 'start_review' on APPLICATION-0001 (pending)",
        "expected": "HTTP 403 permission denied; status unchanged; attempt written to activity log",
        "observed": observed + f"; status '{status}'; denied log entries={denied}",
        "passed": ok, "evidence": "Checked on the server by workflow.evaluate(); the UI is not trusted",
    }


def t06_duplicates() -> dict:
    db = _seeded()
    _, rows = _analyse(db, "dupes.csv", HEADER
                       + "APPLICATION-0001,owner,pending,Submitted Date 1,recruiter\n"
                       + "APPLICATION-0200,agent,open,2026-12-01,recruiter\n"
                       + "APPLICATION-0200,agent,open,2026-12-01,recruiter\n")
    outs = [r.outcome for r in rows]
    ok = outs == ["duplicate", "valid", "duplicate"]
    return {
        "input": "APPLICATION-0001 (already in database) + APPLICATION-0200 listed twice",
        "expected": "outcomes duplicate, valid, duplicate",
        "observed": "outcomes " + ", ".join(outs),
        "passed": ok, "evidence": " | ".join(e for r in rows for e in r.errors),
    }


def t07_types() -> dict:
    db = _sandbox()
    payload = json.dumps([{"application_id": "APPLICATION-0300", "role": 123, "status": True,
                           "submitted_date": None, "reviewer_role": ["recruiter"]}])
    _, rows = _analyse(db, "types.json", payload)
    r = rows[0]
    ok = r.outcome == "rejected" and len(r.errors) == 4
    return {
        "input": 'JSON: role=123, status=true, submitted_date=null, reviewer_role=["recruiter"]',
        "expected": "Row rejected with 4 type errors",
        "observed": f"outcome={r.outcome}; {len(r.errors)} errors",
        "passed": ok, "evidence": " | ".join(r.errors),
    }


def t08_missing_column() -> dict:
    db = _sandbox()
    parsed, rows = _analyse(db, "nocol.csv", "application_id,role,status,submitted_date\n"
                                             "APPLICATION-0400,owner,open,Submitted Date 1\n")
    ok = bool(parsed.file_errors) and "reviewer_role" in parsed.file_errors[0] and rows == []
    return {
        "input": "CSV without the reviewer_role column",
        "expected": "Whole file rejected: missing required column reviewer_role",
        "observed": f"file_errors={parsed.file_errors}; rows analysed={len(rows)}",
        "passed": ok, "evidence": "Column check runs before row validation",
    }


def t09_scope() -> dict:
    db = _seeded()
    try:
        application_service.transition(db, "recruiter", "APPLICATION-0003", action="start_review")
        observed, ok = "Action was accepted", False
    except PermissionDenied as e:
        observed, ok = f"PermissionDenied: {e.message}", True
    return {
        "input": "recruiter runs 'start_review' on APPLICATION-0003 (reviewer_role=viewer)",
        "expected": "Denied, because the assigned reviewer role is read-only",
        "observed": observed, "passed": ok,
        "evidence": "Rule: recruiters may act only on applications whose reviewer_role is 'recruiter'",
    }


def t10_valid_transition() -> dict:
    db = _seeded()
    app = application_service.transition(db, "recruiter", "APPLICATION-0001", action="start_review",
                                         note="Validation suite")
    hist = db.scalars(select(StatusHistory).where(StatusHistory.application_pk == app.id)
                      .order_by(StatusHistory.id)).all()
    last = hist[-1]
    ok = app.status == "open" and last.from_status == "pending" and last.to_status == "open"
    return {
        "input": "recruiter runs 'start_review' on APPLICATION-0001 (pending, reviewer_role=recruiter)",
        "expected": "Status becomes 'open'; history row pending→open by recruiter",
        "observed": f"status '{app.status}'; last history {last.from_status}→{last.to_status} "
                    f"by {last.actor_role}",
        "passed": ok, "evidence": f"{len(hist)} history entries (import + transition)",
    }


def t11_withdraw_scope() -> dict:
    db = _seeded()
    try:
        application_service.transition(db, "agent", "APPLICATION-0006", action="withdraw")
        first, ok1 = "accepted", False
    except PermissionDenied:
        first, ok1 = "denied", True
    app = application_service.transition(db, "requester", "APPLICATION-0006", action="withdraw")
    ok = ok1 and app.status == "closed"
    return {
        "input": "agent then requester withdraw APPLICATION-0006 (role=requester, pending)",
        "expected": "agent denied; requester allowed; status 'closed'",
        "observed": f"agent {first}; requester accepted; status '{app.status}'",
        "passed": ok, "evidence": "Withdraw is limited to the submitting party or an owner",
    }


def t12_create_rules() -> dict:
    db = _seeded()
    try:
        application_service.create_application(db, "agent", {"role": "owner", "reviewer_role": "recruiter"})
        a, ok1 = "accepted", False
    except PermissionDenied:
        a, ok1 = "denied", True
    try:
        application_service.create_application(db, "owner", {"application_id": "APPLICATION-0001",
                                                              "role": "owner", "reviewer_role": "recruiter"})
        b, ok2 = "accepted", False
    except DomainValidationError as e:
        b, ok2 = f"rejected ({e.message})", True
    new = application_service.create_application(db, "requester", {"role": "requester", "reviewer_role": "recruiter"})
    ok = ok1 and ok2 and new.status == "pending" and new.application_id == "APPLICATION-0025"
    return {
        "input": "agent creates role=owner; owner reuses APPLICATION-0001; requester creates own application",
        "expected": "denied; duplicate rejected; new APPLICATION-0025 created in 'pending'",
        "observed": f"{a}; {b}; created {new.application_id} in '{new.status}'",
        "passed": ok, "evidence": "Creation always starts in 'pending'; IDs are unique",
    }


CASES: list[tuple[str, str, str, Case]] = [
    ("T01", "Normal input", "Import", t01_normal),
    ("T02", "Missing or empty input", "Import", t02_missing),
    ("T03", "Constraint violation", "Import", t03_constraint),
    ("T04", "Invalid state transition", "Workflow", t04_invalid_transition),
    ("T05", "Unauthorised action", "Access control", t05_unauthorised),
    ("T06", "Duplicate records", "Import", t06_duplicates),
    ("T07", "Incorrect data types", "Import", t07_types),
    ("T08", "Missing required column", "Import", t08_missing_column),
    ("T09", "Reviewer scope enforcement", "Access control", t09_scope),
    ("T10", "Valid transition persists with history", "Workflow", t10_valid_transition),
    ("T11", "Withdraw limited to submitter", "Access control", t11_withdraw_scope),
    ("T12", "Application creation rules", "Workflow", t12_create_rules),
]


def run_suite(db: Session, actor: str) -> ValidationRun:
    activity_service.ensure(db, actor, "run_validation")
    start = time.perf_counter()
    run = ValidationRun(actor_role=actor)
    db.add(run)
    db.flush()
    for test_id, name, category, fn in CASES:
        try:
            r = fn()
            res = ValidationResult(run_id=run.id, test_id=test_id, test_case=name, category=category,
                                   input=r["input"], expected=r["expected"], observed=r["observed"],
                                   passed=bool(r["passed"]), evidence=r["evidence"],
                                   error_details=r.get("error") if r["passed"] else (r.get("error") or r["observed"]))
        except Exception as exc:  # a crash is a recorded failure, not a hidden one
            res = ValidationResult(run_id=run.id, test_id=test_id, test_case=name, category=category,
                                   input="-", expected="-", observed="Test raised an exception",
                                   passed=False, evidence="-", error_details=f"{type(exc).__name__}: {exc}")
        db.add(res)
        run.total += 1
        run.passed += int(res.passed)
        run.failed += int(not res.passed)
    run.duration_ms = int((time.perf_counter() - start) * 1000)
    activity_service.log(db, actor, "validation", "validation_run",
                         f"Validation suite run #{run.id}: {run.passed}/{run.total} passed.",
                         outcome="success" if run.failed == 0 else "error", entity_ref=f"RUN-{run.id}")
    db.commit()
    db.refresh(run)
    return run


def report_csv(run: ValidationRun) -> str:
    """Render results in the supplied validation-template.csv column layout."""
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["test_id", "test_case", "expected", "observed", "pass_fail", "evidence"])
    for r in run.results:
        w.writerow([r.test_id, r.test_case, r.expected, r.observed, "PASS" if r.passed else "FAIL",
                    f"Input: {r.input}. {r.evidence}"])
    return buf.getvalue()
