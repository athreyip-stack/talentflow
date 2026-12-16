"""Dashboard and reviewer statistics, always computed from the database."""
from __future__ import annotations

from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.core.domain import (
    APPLICATION_ROLES, CANDIDATE_STATE, RECRUITER_STATE, REVIEWER_ROLES, ROLE_INFO, STATUSES,
)
from app.core.permissions import PERMISSIONS
from app.core import workflow
from app.models.models import ActivityLog, Application, Candidate
from app.services.application_service import app_dict


def _counts(db: Session, column, filters) -> dict[str, int]:
    stmt = select(column, func.count()).group_by(column)
    for f in filters:
        stmt = stmt.where(f)
    return {k: v for k, v in db.execute(stmt).all()}


def dashboard(db: Session, role: Optional[str] = None, reviewer_role: Optional[str] = None) -> dict:
    filters = []
    if role:
        filters.append(Application.role == role)
    if reviewer_role:
        filters.append(Application.reviewer_role == reviewer_role)

    by_status = _counts(db, Application.status, filters)
    by_role = _counts(db, Application.role, filters)
    by_reviewer = _counts(db, Application.reviewer_role, filters)
    total = sum(by_status.values())

    cand_stmt = select(func.count(Candidate.id)).join(Application)
    for f in filters:
        cand_stmt = cand_stmt.where(f)
    total_candidates = db.scalar(cand_stmt) or 0

    iso_stmt = select(func.count(Application.id)).where(Application.submitted_at.is_(None))
    for f in filters:
        iso_stmt = iso_stmt.where(f)
    non_iso = db.scalar(iso_stmt) or 0

    matrix = {r: {s: 0 for s in STATUSES} for r in APPLICATION_ROLES}
    stmt = select(Application.role, Application.status, func.count()).group_by(Application.role, Application.status)
    for f in filters:
        stmt = stmt.where(f)
    for r, s, n in db.execute(stmt).all():
        matrix.setdefault(r, {}).setdefault(s, 0)
        matrix[r][s] = n

    recent_stmt = select(Application).options(joinedload(Application.candidate)).order_by(
        Application.updated_at.desc(), Application.id.desc()).limit(6)
    for f in filters:
        recent_stmt = recent_stmt.where(f)
    recent = [app_dict(a) for a in db.scalars(recent_stmt).unique()]

    activity = db.scalars(select(ActivityLog).order_by(ActivityLog.id.desc()).limit(8)).all()

    return {
        "filters": {"role": role, "reviewer_role": reviewer_role},
        "totals": {
            "candidates": total_candidates,
            "applications": total,
            "pending": by_status.get("pending", 0),
            "open": by_status.get("open", 0),
            "under_review": by_status.get("open", 0),
            "closed": by_status.get("closed", 0),
            "non_iso_dates": non_iso,
        },
        "by_status": [{"status": s, "count": by_status.get(s, 0),
                       "candidate_state": CANDIDATE_STATE[s], "recruiter_state": RECRUITER_STATE[s]}
                      for s in STATUSES],
        "by_role": [{"role": r, "count": by_role.get(r, 0)} for r in APPLICATION_ROLES],
        "by_reviewer_role": [{"reviewer_role": r, "count": by_reviewer.get(r, 0)} for r in REVIEWER_ROLES],
        "role_status_matrix": matrix,
        "recent_applications": recent,
        "recent_activity": [
            {"id": e.id, "created_at": e.created_at, "actor_role": e.actor_role, "category": e.category,
             "action": e.action, "outcome": e.outcome, "entity_ref": e.entity_ref, "description": e.description}
            for e in activity
        ],
    }


def reviewers(db: Session) -> list[dict]:
    rows = db.execute(select(Application.reviewer_role, Application.status, func.count())
                      .group_by(Application.reviewer_role, Application.status)).all()
    out = []
    for rr in REVIEWER_ROLES:
        counts = {s: 0 for s in STATUSES}
        for r, s, n in rows:
            if r == rr:
                counts[s] = n
        can_transition = [t.label for t in workflow.TRANSITIONS
                          if workflow.evaluate(rr, "_", rr, t)[0]]
        out.append({
            "reviewer_role": rr, "label": ROLE_INFO[rr]["label"], "summary": ROLE_INFO[rr]["summary"],
            "total": sum(counts.values()), "by_status": counts,
            "workflow_actions": can_transition,
            "permissions": [a for a, (roles, _) in PERMISSIONS.items() if rr in roles],
            "read_only": not can_transition,
        })
    return out
