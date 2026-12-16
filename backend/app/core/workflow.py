"""Application state machine.

States come from the supplied data (pending, open, closed). Transitions and the
roles allowed to run them are TalentFlow design decisions, documented in
docs/WORKFLOW.md because the brief does not define them.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

from app.core.domain import ACTOR_ROLES


@dataclass(frozen=True)
class Transition:
    key: str
    label: str
    from_status: str
    to_status: str
    description: str
    actors: tuple[str, ...]
    scope: str  # "assigned_reviewer" | "submitter" | "owner_only"


TRANSITIONS: tuple[Transition, ...] = (
    Transition(
        "start_review", "Start review", "pending", "open",
        "The assigned recruiter picks up a pending application.",
        ("owner", "recruiter"), "assigned_reviewer",
    ),
    Transition(
        "return_to_queue", "Return to queue", "open", "pending",
        "The review is paused and the application goes back to the pending queue.",
        ("owner", "recruiter"), "assigned_reviewer",
    ),
    Transition(
        "close", "Close application", "open", "closed",
        "Review is complete and the application is closed.",
        ("owner", "recruiter"), "assigned_reviewer",
    ),
    Transition(
        "withdraw", "Withdraw", "pending", "closed",
        "The submitting party withdraws an application before review starts.",
        ("owner", "agent", "requester"), "submitter",
    ),
    Transition(
        "reopen", "Reopen", "closed", "open",
        "An owner reopens a closed application for further review.",
        ("owner",), "owner_only",
    ),
)

BY_KEY = {t.key: t for t in TRANSITIONS}


def find(from_status: str, to_status: str) -> Optional[Transition]:
    return next(
        (t for t in TRANSITIONS if t.from_status == from_status and t.to_status == to_status), None
    )


def evaluate(actor: str, app_role: str, reviewer_role: str, t: Transition) -> tuple[bool, str]:
    """Return (allowed, reason) for `actor` running transition `t` on an application."""
    if actor not in t.actors:
        allowed = ", ".join(t.actors)
        return False, f"The '{actor}' role cannot {t.label.lower()}. Allowed roles: {allowed}."
    if actor == "owner":
        return True, "Owners have full workflow rights."
    if t.scope == "assigned_reviewer" and reviewer_role != actor:
        return False, (
            f"This application's reviewer role is '{reviewer_role}', which is read-only. "
            "An owner must reassign it to 'recruiter' before it can be reviewed."
        )
    if t.scope == "submitter" and app_role != actor:
        return False, (
            f"Only the submitting party ('{app_role}') or an owner can withdraw this application."
        )
    return True, "Allowed."


def options_for(actor: str, status: str, app_role: str, reviewer_role: str) -> list[dict]:
    out = []
    for t in TRANSITIONS:
        if t.from_status != status:
            continue
        ok, reason = evaluate(actor, app_role, reviewer_role, t)
        out.append(
            {"action": t.key, "label": t.label, "from_status": t.from_status,
             "to_status": t.to_status, "allowed": ok, "reason": reason}
        )
    return out


def describe() -> list[dict]:
    return [
        {
            "action": t.key, "label": t.label, "from_status": t.from_status,
            "to_status": t.to_status, "description": t.description, "scope": t.scope,
            "roles": {r: r in t.actors for r in ACTOR_ROLES},
        }
        for t in TRANSITIONS
    ]
