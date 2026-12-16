"""Unit tests for the state machine and import validator (no HTTP, no DB)."""
import pytest

from app.core import workflow
from app.core.domain import ACTOR_ROLES, STATUSES
from app.services.import_service import validate_row

GOOD = {"application_id": "APPLICATION-0999", "role": "owner", "status": "pending",
        "submitted_date": "2026-12-12T10:00:00Z", "reviewer_role": "recruiter"}


def test_every_transition_uses_known_states():
    for t in workflow.TRANSITIONS:
        assert t.from_status in STATUSES and t.to_status in STATUSES and t.from_status != t.to_status


def test_no_path_back_to_pending_from_closed():
    assert workflow.find("closed", "pending") is None


@pytest.mark.parametrize("actor", ACTOR_ROLES)
def test_viewer_never_allowed(actor):
    for t in workflow.TRANSITIONS:
        ok, _ = workflow.evaluate("viewer", "owner", "recruiter", t)
        assert ok is False


def test_owner_always_allowed():
    assert all(workflow.evaluate("owner", "agent", "viewer", t)[0] for t in workflow.TRANSITIONS)


def test_recruiter_scope():
    t = workflow.BY_KEY["close"]
    assert workflow.evaluate("recruiter", "agent", "recruiter", t)[0] is True
    assert workflow.evaluate("recruiter", "agent", "viewer", t)[0] is False


def test_valid_row_iso_date():
    r = validate_row(dict(GOOD), 1)
    assert r.outcome == "valid" and r.clean["submitted_at"] is not None and not r.warnings


def test_non_iso_date_kept_with_warning():
    r = validate_row({**GOOD, "submitted_date": "Submitted Date 3"}, 1)
    assert r.outcome == "valid" and r.clean["submitted_date"] == "Submitted Date 3"
    assert any("ISO 8601" in w for w in r.warnings)


def test_case_and_whitespace_normalised_with_warning():
    r = validate_row({**GOOD, "status": " OPEN "}, 1)
    assert r.outcome == "valid" and r.clean["status"] == "open" and len(r.warnings) == 2
