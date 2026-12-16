"""Activity log helpers. Callers own the transaction unless noted."""
from __future__ import annotations

from typing import Any, Optional

from sqlalchemy.orm import Session

from app.core.permissions import PERMISSIONS, PermissionDenied, is_allowed
from app.models.models import ActivityLog


def log(
    db: Session,
    actor: str,
    category: str,
    action: str,
    description: str,
    outcome: str = "success",
    entity_ref: Optional[str] = None,
    details: Optional[dict[str, Any]] = None,
) -> ActivityLog:
    entry = ActivityLog(
        actor_role=actor, category=category, action=action, outcome=outcome,
        entity_ref=entity_ref, description=description, details=details,
    )
    db.add(entry)
    return entry


def deny(db: Session, actor: str, action: str, message: str, entity_ref: Optional[str] = None):
    """Record a permission-denied attempt (committed immediately) and raise."""
    db.rollback()
    log(db, actor, "security", action, message, outcome="denied", entity_ref=entity_ref)
    db.commit()
    raise PermissionDenied(message, action)


def ensure(db: Session, actor: str, action: str, entity_ref: Optional[str] = None) -> None:
    if not is_allowed(actor, action):
        desc = PERMISSIONS[action][1]
        deny(db, actor, action,
             f"Permission denied: the '{actor}' role cannot perform '{action}' ({desc}).",
             entity_ref)
