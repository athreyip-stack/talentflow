"""Role permission matrix (single source of truth, enforced server-side)."""
from __future__ import annotations

from app.core.domain import ACTOR_ROLES


class PermissionDenied(Exception):
    def __init__(self, message: str, action: str = ""):
        super().__init__(message)
        self.message = message
        self.action = action


class WorkflowError(Exception):
    """Raised for transitions the state machine does not allow (HTTP 409)."""

    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


class NotFound(Exception):
    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


class DomainValidationError(Exception):
    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


# action -> (roles allowed, description)
PERMISSIONS: dict[str, tuple[set[str], str]] = {
    "view_records": (set(ACTOR_ROLES), "View dashboards, applications, candidates and history"),
    "create_application": (
        {"owner", "agent", "requester"},
        "Submit a new application (agent/requester only under their own role)",
    ),
    "edit_application": ({"owner"}, "Edit the submitted date of an application"),
    "reassign_reviewer": ({"owner"}, "Change an application's reviewer role"),
    "edit_candidate": ({"owner", "recruiter"}, "Edit synthetic candidate display name and notes"),
    "import_data": ({"owner"}, "Import CSV / JSON data"),
    "preview_import": ({"owner", "recruiter"}, "Preview and validate an import file without saving"),
    "run_validation": ({"owner", "recruiter"}, "Execute the validation suite"),
    "export_data": ({"owner", "recruiter"}, "Export applications as CSV"),
    "reset_data": ({"owner"}, "Reset demo data to the supplied dataset"),
}


def is_allowed(actor: str, action: str) -> bool:
    roles, _ = PERMISSIONS[action]
    return actor in roles


def allowed_actions(actor: str) -> list[str]:
    return [a for a in PERMISSIONS if is_allowed(actor, a)]


def matrix() -> list[dict]:
    return [
        {"action": a, "description": d, "roles": {r: r in roles for r in ACTOR_ROLES}}
        for a, (roles, d) in PERMISSIONS.items()
    ]
