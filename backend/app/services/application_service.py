"""Application, candidate and workflow business logic."""
from __future__ import annotations

import re
from datetime import datetime
from typing import Optional

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.core import workflow
from app.core.domain import (
    APPLICATION_ROLES, CANDIDATE_STATE, RECRUITER_STATE, REVIEWER_ROLES, STATUSES,
)
from app.core.permissions import DomainValidationError, NotFound, WorkflowError
from app.models.models import Application, Candidate, StatusHistory, utcnow
from app.services import activity_service
from app.services.import_service import ID_PATTERN, create_application_record

SORTABLE = {
    "application_id": Application.application_id,
    "role": Application.role,
    "status": Application.status,
    "reviewer_role": Application.reviewer_role,
    "submitted_date": Application.submitted_date_raw,
    "updated_at": Application.updated_at,
}


# ---------- serialisation ----------
def candidate_brief(c: Optional[Candidate]) -> Optional[dict]:
    if not c:
        return None
    return {"candidate_ref": c.candidate_ref, "display_name": c.display_name,
            "is_synthetic": c.is_synthetic}


def app_dict(a: Application, actor: Optional[str] = None) -> dict:
    d = {
        "application_id": a.application_id, "role": a.role, "status": a.status,
        "submitted_date": a.submitted_date_raw,
        "submitted_at": a.submitted_at, "submitted_date_is_iso": a.submitted_at is not None,
        "reviewer_role": a.reviewer_role, "origin": a.origin, "import_batch_id": a.import_batch_id,
        "candidate_state": CANDIDATE_STATE[a.status], "recruiter_state": RECRUITER_STATE[a.status],
        "candidate": candidate_brief(a.candidate),
        "created_at": a.created_at, "updated_at": a.updated_at,
    }
    if actor:
        d["available_transitions"] = workflow.options_for(actor, a.status, a.role, a.reviewer_role)
    return d


def history_dict(h: StatusHistory) -> dict:
    return {"id": h.id, "from_status": h.from_status, "to_status": h.to_status, "action": h.action,
            "actor_role": h.actor_role, "note": h.note, "created_at": h.created_at}


def candidate_dict(c: Candidate, full: bool = False) -> dict:
    a = c.application
    d = {
        "candidate_ref": c.candidate_ref, "display_name": c.display_name, "notes": c.notes,
        "is_synthetic": c.is_synthetic, "application_id": a.application_id,
        "application_role": a.role, "status": a.status, "candidate_state": CANDIDATE_STATE[a.status],
        "reviewer_role": a.reviewer_role, "origin": a.origin,
        "created_at": c.created_at, "updated_at": c.updated_at,
    }
    if full:
        d["application"] = app_dict(a)
        d["history"] = [history_dict(h) for h in a.history]
    return d


# ---------- queries ----------
def get_app(db: Session, application_id: str) -> Application:
    a = db.scalar(select(Application).options(joinedload(Application.candidate))
                  .where(Application.application_id == application_id))
    if not a:
        raise NotFound(f"Application {application_id} was not found.")
    return a


def list_apps(db: Session, q: Optional[str] = None, status: Optional[str] = None,
              role: Optional[str] = None, reviewer_role: Optional[str] = None,
              origin: Optional[str] = None, sort: str = "application_id", order: str = "asc",
              limit: int = 50, offset: int = 0) -> tuple[list[Application], int]:
    stmt = select(Application).options(joinedload(Application.candidate)).outerjoin(Candidate)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Application.application_id.ilike(like),
                              Application.submitted_date_raw.ilike(like),
                              Candidate.candidate_ref.ilike(like),
                              Candidate.display_name.ilike(like)))
    for col, val in ((Application.status, status), (Application.role, role),
                     (Application.reviewer_role, reviewer_role), (Application.origin, origin)):
        if val:
            stmt = stmt.where(col == val)
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    col = SORTABLE.get(sort, Application.application_id)
    stmt = stmt.order_by(col.desc() if order == "desc" else col.asc(), Application.id.asc())
    return list(db.scalars(stmt.limit(limit).offset(offset)).unique()), total or 0


def next_application_id(db: Session) -> str:
    nums = [int(m.group(1)) for aid in db.scalars(select(Application.application_id))
            if (m := re.match(r"^APPLICATION-(\d+)$", aid))]
    return f"APPLICATION-{(max(nums) if nums else 0) + 1:04d}"


# ---------- commands ----------
def create_application(db: Session, actor: str, data: dict) -> Application:
    activity_service.ensure(db, actor, "create_application")
    role = data["role"]
    if actor in ("agent", "requester") and role != actor:
        activity_service.deny(
            db, actor, "create_application",
            f"Permission denied: the '{actor}' role can only submit applications with role '{actor}'.")
    app_id = (data.get("application_id") or "").strip() or next_application_id(db)
    if not ID_PATTERN.match(app_id):
        raise DomainValidationError("application_id must follow the pattern APPLICATION-0000.")
    if db.scalar(select(Application.id).where(Application.application_id == app_id)):
        raise DomainValidationError(f"{app_id} already exists. Duplicate application IDs are not allowed.")
    submitted = (data.get("submitted_date") or "").strip() or utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")
    try:
        submitted_at = datetime.fromisoformat(submitted.replace("Z", "+00:00")).replace(tzinfo=None)
    except ValueError:
        raise DomainValidationError("submitted_date must be an ISO 8601 date/time, e.g. 2026-12-12 or 2026-12-12T10:30:00Z.")
    clean = {"application_id": app_id, "role": role, "status": "pending",
             "submitted_date": submitted, "submitted_at": submitted_at,
             "reviewer_role": data["reviewer_role"],
             "display_name": (data.get("candidate_display_name") or "").strip() or None,
             "notes": (data.get("candidate_notes") or "").strip() or None}
    app = create_application_record(db, clean, actor, "manual", note="Created in TalentFlow")
    activity_service.log(db, actor, "application", "application_created",
                         f"Created {app_id} (role {role}, reviewer {data['reviewer_role']}) in pending.",
                         entity_ref=app_id)
    db.commit()
    return get_app(db, app_id)


def update_application(db: Session, actor: str, application_id: str, data: dict) -> Application:
    app = get_app(db, application_id)
    changes = []
    if "reviewer_role" in data and data["reviewer_role"] is not None and data["reviewer_role"] != app.reviewer_role:
        activity_service.ensure(db, actor, "reassign_reviewer", application_id)
        changes.append(f"reviewer role {app.reviewer_role} → {data['reviewer_role']}")
        app.reviewer_role = data["reviewer_role"]
    if "submitted_date" in data and data["submitted_date"] is not None and data["submitted_date"].strip() != app.submitted_date_raw:
        activity_service.ensure(db, actor, "edit_application", application_id)
        s = data["submitted_date"].strip()
        try:
            app.submitted_at = datetime.fromisoformat(s.replace("Z", "+00:00")).replace(tzinfo=None)
        except ValueError:
            db.rollback()
            raise DomainValidationError("submitted_date must be an ISO 8601 date/time.")
        changes.append(f"submitted date '{app.submitted_date_raw}' → '{s}'")
        app.submitted_date_raw = s
    if not changes:
        return app
    app.updated_at = utcnow()
    activity_service.log(db, actor, "application", "application_updated",
                         f"Updated {application_id}: " + "; ".join(changes) + ".", entity_ref=application_id)
    db.commit()
    return get_app(db, application_id)


def transition(db: Session, actor: str, application_id: str, action: Optional[str] = None,
               to_status: Optional[str] = None, note: Optional[str] = None) -> Application:
    app = get_app(db, application_id)
    if to_status is not None and to_status not in STATUSES:
        raise DomainValidationError(f"'{to_status}' is not a valid status. Allowed: {', '.join(STATUSES)}.")
    if action:
        t = workflow.BY_KEY.get(action)
        if not t:
            raise DomainValidationError(f"Unknown workflow action '{action}'.")
        if t.from_status != app.status:
            _reject(db, actor, application_id,
                    f"'{t.label}' is not available: {application_id} is '{app.status}', "
                    f"but this action requires '{t.from_status}'.")
    elif to_status:
        if to_status == app.status:
            _reject(db, actor, application_id, f"{application_id} is already '{app.status}'.")
        t = workflow.find(app.status, to_status)
        if not t:
            _reject(db, actor, application_id,
                    f"Transition {app.status} → {to_status} is not permitted by the workflow.")
    else:
        raise DomainValidationError("Provide either 'action' or 'to_status'.")

    ok, reason = workflow.evaluate(actor, app.role, app.reviewer_role, t)
    if not ok:
        activity_service.deny(db, actor, f"transition:{t.key}", f"Permission denied: {reason}", application_id)

    prev = app.status
    app.status = t.to_status
    app.updated_at = utcnow()
    db.add(StatusHistory(application_pk=app.id, from_status=prev, to_status=t.to_status,
                         action=t.key, actor_role=actor, note=(note or "").strip() or None))
    activity_service.log(db, actor, "workflow", t.key,
                         f"{t.label}: {application_id} moved {prev} → {t.to_status}.",
                         entity_ref=application_id, details={"from": prev, "to": t.to_status})
    db.commit()
    return get_app(db, application_id)


def _reject(db: Session, actor: str, ref: str, message: str):
    activity_service.log(db, actor, "workflow", "invalid_transition", message, outcome="error", entity_ref=ref)
    db.commit()
    raise WorkflowError(message)


def get_candidate(db: Session, ref: str) -> Candidate:
    c = db.scalar(select(Candidate).options(joinedload(Candidate.application))
                  .where(Candidate.candidate_ref == ref))
    if not c:
        raise NotFound(f"Candidate {ref} was not found.")
    return c


def list_candidates(db: Session, q: Optional[str] = None, state: Optional[str] = None,
                    role: Optional[str] = None, limit: int = 50, offset: int = 0):
    stmt = select(Candidate).join(Application).options(joinedload(Candidate.application))
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Candidate.candidate_ref.ilike(like), Candidate.display_name.ilike(like),
                              Application.application_id.ilike(like)))
    if state:
        stmt = stmt.where(Application.status == state)
    if role:
        stmt = stmt.where(Application.role == role)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    items = list(db.scalars(stmt.order_by(Candidate.id).limit(limit).offset(offset)).unique())
    return items, total


def update_candidate(db: Session, actor: str, ref: str, data: dict) -> Candidate:
    activity_service.ensure(db, actor, "edit_candidate", ref)
    c = get_candidate(db, ref)
    for k in ("display_name", "notes"):
        if k in data:
            v = (data[k] or "").strip() or None
            setattr(c, k, v)
    c.updated_at = utcnow()
    activity_service.log(db, actor, "candidate", "candidate_updated",
                         f"Updated profile for {ref} ({c.application.application_id}).", entity_ref=ref)
    db.commit()
    return get_candidate(db, ref)


def validate_choice(value: str, allowed: list[str], field: str) -> str:
    if value not in allowed:
        raise DomainValidationError(f"{field} must be one of: {', '.join(allowed)}.")
    return value


__all__ = ["APPLICATION_ROLES", "REVIEWER_ROLES"]
