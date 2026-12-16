"""Domain vocabulary derived from the supplied files.

Permitted values are the complete set of values observed in practice-data.csv /
mock-input.json. The data dictionary gives only one example per field, so the
platform treats the observed set as a closed vocabulary (documented assumption A2).
"""
from __future__ import annotations

SOURCE_FIELDS = ["application_id", "role", "status", "submitted_date", "reviewer_role"]

APPLICATION_ROLES = ["owner", "agent", "requester"]  # value of the `role` column
REVIEWER_ROLES = ["recruiter", "viewer"]  # value of the `reviewer_role` column
STATUSES = ["pending", "open", "closed"]
ACTOR_ROLES = ["owner", "agent", "requester", "recruiter", "viewer"]  # demo personas

PERMITTED_VALUES = {
    "role": APPLICATION_ROLES,
    "status": STATUSES,
    "reviewer_role": REVIEWER_ROLES,
}

# One application status, two perspectives ("map candidate and recruiter states").
CANDIDATE_STATE = {"pending": "Submitted", "open": "Under review", "closed": "Closed"}
RECRUITER_STATE = {"pending": "Awaiting review", "open": "In review", "closed": "Closed"}

STATUS_DESCRIPTIONS = {
    "pending": "Received and waiting for an assigned recruiter to start review.",
    "open": "Actively under review by the assigned recruiter.",
    "closed": "Final state. No further review activity unless an owner reopens it.",
}

ROLE_INFO = {
    "owner": {
        "label": "Owner",
        "kind": "application",
        "summary": "Application role. In the demo it is also the workspace owner, with full administrative rights.",
    },
    "agent": {
        "label": "Agent",
        "kind": "application",
        "summary": "Application role. Submits applications as an agent and may withdraw its own pending applications.",
    },
    "requester": {
        "label": "Requester",
        "kind": "application",
        "summary": "Application role. Submits applications and may withdraw its own pending applications.",
    },
    "recruiter": {
        "label": "Recruiter",
        "kind": "reviewer",
        "summary": "Reviewer role. Moves applications through review when it is the assigned reviewer role.",
    },
    "viewer": {
        "label": "Viewer",
        "kind": "reviewer",
        "summary": "Reviewer role with read-only access. Cannot change any record.",
    },
}
