"""REST API routes (all under /api)."""
from __future__ import annotations

import csv
import io
import platform
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import PlainTextResponse
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.api.deps import get_actor
from app.core import workflow
from app.core.config import APP_NAME, APP_VERSION, DATABASE_URL, DICTIONARY_FILE, MAX_UPLOAD_BYTES, SEED_FILE
from app.core.domain import (
    ACTOR_ROLES, CANDIDATE_STATE, PERMITTED_VALUES, RECRUITER_STATE, ROLE_INFO, STATUS_DESCRIPTIONS, STATUSES,
)
from app.core.permissions import allowed_actions, matrix
from app.database.session import engine, get_db
from app.database.init_db import init_db
from app.models.models import (
    ActivityLog, Application, Candidate, ImportBatch, ValidationRun,
)
from app.schemas.schemas import ApplicationCreate, ApplicationUpdate, CandidateUpdate, TransitionRequest
from app.services import (
    activity_service, application_service as svc, import_service, stats_service, validation_service,
)

router = APIRouter(prefix="/api")


def _page(items, total, limit, offset):
    return {"items": items, "total": total, "limit": limit, "offset": offset}


# ---------------- health & session ----------------
@router.get("/health", tags=["system"])
def health(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "ok", "service": APP_NAME, "version": APP_VERSION, "database": "ok"}


@router.get("/me", tags=["system"])
def me(actor: str = Depends(get_actor)):
    return {"role": actor, **ROLE_INFO[actor], "permissions": allowed_actions(actor),
            "workflow_actions": [t.key for t in workflow.TRANSITIONS if actor in t.actors]}


# ---------------- dashboard ----------------
@router.get("/dashboard", tags=["dashboard"])
def dashboard(role: Optional[str] = None, reviewer_role: Optional[str] = None,
              db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    return stats_service.dashboard(db, role or None, reviewer_role or None)


# ---------------- applications ----------------
@router.get("/applications", tags=["applications"])
def list_applications(q: Optional[str] = None, status: Optional[str] = None, role: Optional[str] = None,
                      reviewer_role: Optional[str] = None, origin: Optional[str] = None,
                      sort: str = "application_id", order: str = Query("asc", pattern="^(asc|desc)$"),
                      limit: int = Query(50, ge=1, le=500), offset: int = Query(0, ge=0),
                      db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    items, total = svc.list_apps(db, q, status or None, role or None, reviewer_role or None,
                                 origin or None, sort, order, limit, offset)
    return _page([svc.app_dict(a, actor) for a in items], total, limit, offset)


@router.post("/applications", status_code=201, tags=["applications"])
def create_application(body: ApplicationCreate, db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    return svc.app_dict(svc.create_application(db, actor, body.model_dump()), actor)


@router.get("/applications/{application_id}", tags=["applications"])
def get_application(application_id: str, db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    a = svc.get_app(db, application_id)
    d = svc.app_dict(a, actor)
    d["source_row"] = a.source_row
    d["history"] = [svc.history_dict(h) for h in a.history]
    return d


@router.patch("/applications/{application_id}", tags=["applications"])
def update_application(application_id: str, body: ApplicationUpdate,
                       db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    return svc.app_dict(svc.update_application(db, actor, application_id, body.model_dump(exclude_unset=True)), actor)


@router.get("/applications/{application_id}/history", tags=["applications"])
def application_history(application_id: str, db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    return [svc.history_dict(h) for h in svc.get_app(db, application_id).history]


@router.get("/applications/{application_id}/transitions", tags=["workflow"])
def application_transitions(application_id: str, db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    a = svc.get_app(db, application_id)
    return workflow.options_for(actor, a.status, a.role, a.reviewer_role)


@router.post("/applications/{application_id}/transitions", tags=["workflow"])
def run_transition(application_id: str, body: TransitionRequest,
                   db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    a = svc.transition(db, actor, application_id, body.action, body.to_status, body.note)
    return {"message": f"{a.application_id} is now '{a.status}'.", "application": svc.app_dict(a, actor)}


# ---------------- workflow metadata ----------------
@router.get("/workflow", tags=["workflow"])
def workflow_definition(db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    counts = dict(db.execute(select(Application.status, func.count()).group_by(Application.status)).all())
    return {
        "states": [{"status": s, "candidate_state": CANDIDATE_STATE[s], "recruiter_state": RECRUITER_STATE[s],
                    "description": STATUS_DESCRIPTIONS[s], "count": counts.get(s, 0),
                    "terminal": s == "closed"} for s in STATUSES],
        "transitions": workflow.describe(),
        "roles": [{"role": r, **ROLE_INFO[r]} for r in ACTOR_ROLES],
        "invalid_examples": [
            {"from_status": "closed", "to_status": "pending", "reason": "Closed applications can only be reopened to 'open'."},
            {"from_status": "pending", "to_status": "pending", "reason": "Same-state transitions are rejected."},
        ],
    }


# ---------------- candidates ----------------
@router.get("/candidates", tags=["candidates"])
def list_candidates(q: Optional[str] = None, state: Optional[str] = None, role: Optional[str] = None,
                    limit: int = Query(50, ge=1, le=500), offset: int = Query(0, ge=0),
                    db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    items, total = svc.list_candidates(db, q, state or None, role or None, limit, offset)
    return _page([svc.candidate_dict(c) for c in items], total, limit, offset)


@router.get("/candidates/{candidate_ref}", tags=["candidates"])
def get_candidate(candidate_ref: str, db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    c = svc.get_candidate(db, candidate_ref)
    d = svc.candidate_dict(c, full=True)
    d["application"]["available_transitions"] = workflow.options_for(
        actor, c.application.status, c.application.role, c.application.reviewer_role)
    return d


@router.patch("/candidates/{candidate_ref}", tags=["candidates"])
def update_candidate(candidate_ref: str, body: CandidateUpdate,
                     db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    return svc.candidate_dict(svc.update_candidate(db, actor, candidate_ref, body.model_dump(exclude_unset=True)), full=True)


# ---------------- recruiters ----------------
@router.get("/recruiters", tags=["recruiters"])
def recruiters(db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    return stats_service.reviewers(db)


# ---------------- imports ----------------
async def _read_upload(file: UploadFile) -> bytes:
    content = await file.read()
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, detail=f"File is larger than {MAX_UPLOAD_BYTES // 1024} KB.")
    return content


def _batch_dict(b: ImportBatch, rows: bool = False) -> dict:
    d = {"id": b.id, "created_at": b.created_at, "actor_role": b.actor_role, "filename": b.filename,
         "stored_path": b.stored_path, "file_format": b.file_format, "mode": b.mode, "status": b.status,
         "total_rows": b.total_rows, "imported_count": b.imported_count, "rejected_count": b.rejected_count,
         "duplicate_count": b.duplicate_count, "warning_count": b.warning_count,
         "file_errors": b.file_errors, "file_warnings": b.file_warnings}
    if rows:
        d["rows"] = [{"row_number": r.row_number, "application_id": r.application_id, "outcome": r.outcome,
                      "errors": r.errors, "warnings": r.warnings, "raw": r.raw} for r in b.rows]
    return d


@router.post("/imports/preview", tags=["imports"])
async def preview_import(file: UploadFile = File(...), db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    activity_service.ensure(db, actor, "preview_import")
    content = await _read_upload(file)
    parsed = import_service.parse_upload(file.filename or "upload", content)
    return import_service.summarise(parsed, import_service.analyse(db, parsed))


@router.post("/imports", status_code=201, tags=["imports"])
async def commit_import(file: UploadFile = File(...), db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    activity_service.ensure(db, actor, "import_data")
    content = await _read_upload(file)
    batch = import_service.commit_import(db, actor, file.filename or "upload", content)
    return _batch_dict(batch, rows=True)


@router.get("/imports", tags=["imports"])
def list_imports(db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    return [_batch_dict(b) for b in db.scalars(select(ImportBatch).order_by(ImportBatch.id.desc())).all()]


@router.get("/imports/{batch_id}", tags=["imports"])
def get_import(batch_id: int, db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    b = db.get(ImportBatch, batch_id)
    if not b:
        raise HTTPException(404, detail=f"Import batch {batch_id} was not found.")
    return _batch_dict(b, rows=True)


# ---------------- validation ----------------
def _run_dict(r: ValidationRun, results: bool = True) -> dict:
    d = {"id": r.id, "created_at": r.created_at, "actor_role": r.actor_role, "total": r.total,
         "passed": r.passed, "failed": r.failed, "duration_ms": r.duration_ms}
    if results:
        d["results"] = [{"test_id": x.test_id, "test_case": x.test_case, "category": x.category,
                         "input": x.input, "expected": x.expected, "observed": x.observed,
                         "passed": x.passed, "evidence": x.evidence, "error_details": x.error_details}
                        for x in r.results]
    return d


@router.post("/validation/runs", status_code=201, tags=["validation"])
def run_validation(db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    return _run_dict(validation_service.run_suite(db, actor))


@router.get("/validation/runs", tags=["validation"])
def list_runs(db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    return [_run_dict(r, False) for r in db.scalars(select(ValidationRun).order_by(ValidationRun.id.desc()).limit(20))]


@router.get("/validation/runs/{run_id}", tags=["validation"])
def get_run(run_id: int, db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    r = db.get(ValidationRun, run_id)
    if not r:
        raise HTTPException(404, detail=f"Validation run {run_id} was not found.")
    return _run_dict(r)


@router.get("/validation/runs/{run_id}/report.csv", tags=["validation"], response_class=PlainTextResponse)
def run_report(run_id: int, db: Session = Depends(get_db)):
    r = db.get(ValidationRun, run_id)
    if not r:
        raise HTTPException(404, detail=f"Validation run {run_id} was not found.")
    return PlainTextResponse(validation_service.report_csv(r), media_type="text/csv",
                             headers={"Content-Disposition": f'attachment; filename="validation-report-run-{run_id}.csv"'})


# ---------------- activity ----------------
@router.get("/activity", tags=["activity"])
def activity(q: Optional[str] = None, category: Optional[str] = None, outcome: Optional[str] = None,
             actor_role: Optional[str] = None, limit: int = Query(50, ge=1, le=500), offset: int = Query(0, ge=0),
             db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    stmt = select(ActivityLog)
    if q:
        like = f"%{q}%"
        stmt = stmt.where(ActivityLog.description.ilike(like) | ActivityLog.entity_ref.ilike(like))
    for col, val in ((ActivityLog.category, category), (ActivityLog.outcome, outcome),
                     (ActivityLog.actor_role, actor_role)):
        if val:
            stmt = stmt.where(col == val)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(stmt.order_by(ActivityLog.id.desc()).limit(limit).offset(offset)).all()
    return _page([{"id": e.id, "created_at": e.created_at, "actor_role": e.actor_role, "category": e.category,
                   "action": e.action, "outcome": e.outcome, "entity_ref": e.entity_ref,
                   "description": e.description, "details": e.details} for e in rows], total, limit, offset)


# ---------------- metadata & system ----------------
@router.get("/meta/dictionary", tags=["meta"])
def dictionary(actor: str = Depends(get_actor)):
    rows = list(csv.DictReader(io.StringIO(DICTIONARY_FILE.read_text(encoding="utf-8-sig"))))
    for r in rows:
        r["permitted_values"] = PERMITTED_VALUES.get(r["field"])
        r["platform_rule"] = {
            "application_id": "Required text, unique, kept exactly as supplied",
            "role": "Required; one of the permitted values",
            "status": "Required; one of the permitted values; changes only through workflow transitions",
            "submitted_date": "Required text; parsed when ISO 8601, otherwise kept as text with a warning",
            "reviewer_role": "Required; one of the permitted values; decides who can review",
        }.get(r["field"], "")
    return rows


@router.get("/meta/permissions", tags=["meta"])
def permissions(actor: str = Depends(get_actor)):
    return {"roles": [{"role": r, **ROLE_INFO[r]} for r in ACTOR_ROLES],
            "actions": matrix(), "transitions": workflow.describe()}


@router.get("/system/info", tags=["system"])
def system_info(db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    count = lambda m: db.scalar(select(func.count(m.id))) or 0  # noqa: E731
    return {"app": APP_NAME, "version": APP_VERSION, "python": platform.python_version(),
            "database_url": DATABASE_URL.replace(str(SEED_FILE.parents[1]), "<project>"),
            "seed_file": SEED_FILE.name, "dialect": engine.dialect.name,
            "counts": {"applications": count(Application), "candidates": count(Candidate),
                       "activity": count(ActivityLog), "imports": count(ImportBatch),
                       "validation_runs": count(ValidationRun)}}


@router.post("/system/reset", tags=["system"])
def reset(db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    activity_service.ensure(db, actor, "reset_data")
    db.close()
    init_db(reset=True)
    from app.database.session import SessionLocal
    with SessionLocal() as s:
        activity_service.log(s, actor, "system", "data_reset", "Demo data reset to the supplied dataset.")
        s.commit()
    return {"message": "Demo data has been reset to the supplied dataset."}


@router.get("/export/applications.csv", tags=["system"], response_class=PlainTextResponse)
def export_csv(db: Session = Depends(get_db), actor: str = Depends(get_actor)):
    activity_service.ensure(db, actor, "export_data")
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["application_id", "role", "status", "submitted_date", "reviewer_role"])
    for a in db.scalars(select(Application).order_by(Application.id)):
        w.writerow([a.application_id, a.role, a.status, a.submitted_date_raw, a.reviewer_role])
    activity_service.log(db, actor, "system", "export", "Exported applications as CSV.")
    db.commit()
    return PlainTextResponse(buf.getvalue(), media_type="text/csv",
                             headers={"Content-Disposition": 'attachment; filename="talentflow-applications.csv"'})
