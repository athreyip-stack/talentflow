"""HTTP-level tests: the API must enforce rules regardless of what the UI sends."""
from pathlib import Path

from tests.conftest import as_role

DATA = Path(__file__).resolve().parents[2] / "data"
HEADER = "application_id,role,status,submitted_date,reviewer_role\n"


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"


def test_role_header_required(client):
    assert client.get("/api/applications").status_code == 401
    assert client.get("/api/applications", headers=as_role("admin")).status_code == 400


def test_seed_matches_source(client):
    r = client.get("/api/applications?limit=500", headers=as_role("viewer")).json()
    assert r["total"] == 24
    first = r["items"][0]
    assert first["application_id"] == "APPLICATION-0001"
    assert first["submitted_date"] == "Submitted Date 1"  # preserved verbatim
    assert first["submitted_date_is_iso"] is False


def test_dashboard_counts_from_db(client):
    t = client.get("/api/dashboard", headers=as_role("viewer")).json()["totals"]
    assert (t["applications"], t["pending"], t["open"], t["closed"], t["candidates"]) == (24, 10, 9, 5, 24)
    f = client.get("/api/dashboard?role=owner", headers=as_role("viewer")).json()["totals"]
    assert f["applications"] == 10


def test_filters_and_search(client):
    h = as_role("viewer")
    assert client.get("/api/applications?status=closed", headers=h).json()["total"] == 5
    assert client.get("/api/applications?reviewer_role=viewer", headers=h).json()["total"] == 9
    assert client.get("/api/applications?q=0012", headers=h).json()["total"] == 1


def test_valid_transition_persists(client):
    r = client.post("/api/applications/APPLICATION-0001/transitions",
                    json={"action": "start_review"}, headers=as_role("recruiter"))
    assert r.status_code == 200, r.text
    d = client.get("/api/applications/APPLICATION-0001", headers=as_role("viewer")).json()
    assert d["status"] == "open"
    assert d["history"][-1]["from_status"] == "pending" and d["history"][-1]["actor_role"] == "recruiter"
    assert client.get("/api/dashboard", headers=as_role("viewer")).json()["totals"]["open"] == 10


def test_viewer_forbidden_even_with_crafted_request(client):
    r = client.post("/api/applications/APPLICATION-0001/transitions",
                    json={"to_status": "open"}, headers=as_role("viewer"))
    assert r.status_code == 403 and r.json()["code"] == "permission_denied"
    log = client.get("/api/activity?outcome=denied", headers=as_role("owner")).json()
    assert log["total"] == 1


def test_recruiter_cannot_review_viewer_assigned(client):
    r = client.post("/api/applications/APPLICATION-0002/transitions",
                    json={"action": "start_review"}, headers=as_role("recruiter"))
    assert r.status_code == 403
    # owner reassigns, then recruiter can act
    assert client.patch("/api/applications/APPLICATION-0002", json={"reviewer_role": "recruiter"},
                        headers=as_role("owner")).status_code == 200
    assert client.post("/api/applications/APPLICATION-0002/transitions",
                       json={"action": "start_review"}, headers=as_role("recruiter")).status_code == 200


def test_invalid_transition_409(client):
    r = client.post("/api/applications/APPLICATION-0004/transitions",
                    json={"to_status": "pending"}, headers=as_role("owner"))
    assert r.status_code == 409 and r.json()["code"] == "invalid_transition"
    r = client.post("/api/applications/APPLICATION-0001/transitions",
                    json={"action": "reopen"}, headers=as_role("owner"))
    assert r.status_code == 409


def test_status_cannot_be_patched(client):
    r = client.patch("/api/applications/APPLICATION-0001", json={"status": "closed"}, headers=as_role("owner"))
    assert r.status_code == 422
    assert "workflow transition" in r.json()["detail"]


def test_reassign_requires_owner(client):
    r = client.patch("/api/applications/APPLICATION-0001", json={"reviewer_role": "viewer"},
                     headers=as_role("recruiter"))
    assert r.status_code == 403


def test_create_application_rules(client):
    r = client.post("/api/applications", json={"role": "requester", "reviewer_role": "recruiter"},
                    headers=as_role("requester"))
    assert r.status_code == 201 and r.json()["status"] == "pending"
    assert r.json()["application_id"] == "APPLICATION-0025"
    assert client.post("/api/applications", json={"role": "owner", "reviewer_role": "recruiter"},
                       headers=as_role("agent")).status_code == 403
    assert client.post("/api/applications", json={"role": "owner", "reviewer_role": "recruiter", "status": "open"},
                       headers=as_role("owner")).status_code == 422
    assert client.post("/api/applications", json={"role": "owner", "reviewer_role": "recruiter"},
                       headers=as_role("viewer")).status_code == 403


def test_import_preview_and_commit(client):
    content = (HEADER + "APPLICATION-0001,owner,pending,Submitted Date 1,recruiter\n"
               "APPLICATION-0050, Agent ,open,2026-11-30,recruiter\n"
               "APPLICATION-0051,owner,approved,2026-11-30,recruiter\n"
               "APPLICATION-0052,owner,,2026-11-30,viewer\n")
    files = {"file": ("batch.csv", content.encode(), "text/csv")}
    p = client.post("/api/imports/preview", files=files, headers=as_role("owner")).json()
    assert [r["outcome"] for r in p["rows"]] == ["duplicate", "valid", "rejected", "rejected"]
    assert client.get("/api/applications", headers=as_role("viewer")).json()["total"] == 24  # preview saves nothing

    assert client.post("/api/imports", files=files, headers=as_role("recruiter")).status_code == 403
    b = client.post("/api/imports", files=files, headers=as_role("owner")).json()
    assert (b["imported_count"], b["rejected_count"], b["duplicate_count"]) == (1, 2, 1)
    assert Path(b["stored_path"]).exists()
    a = client.get("/api/applications/APPLICATION-0050", headers=as_role("viewer")).json()
    assert a["role"] == "agent" and a["submitted_date_is_iso"] is True
    assert a["source_row"]["role"] == " Agent "  # raw value preserved


def test_import_json_mock_input(client):
    content = (DATA / "mock-input.json").read_bytes()
    p = client.post("/api/imports/preview", files={"file": ("mock-input.json", content, "application/json")},
                    headers=as_role("owner")).json()
    assert p["total_rows"] == 24 and p["duplicate_count"] == 24  # same records as the seeded CSV


def test_import_missing_column_rejected(client):
    files = {"file": ("x.csv", b"application_id,role\nAPPLICATION-0099,owner\n", "text/csv")}
    b = client.post("/api/imports", files=files, headers=as_role("owner")).json()
    assert b["status"] == "failed" and b["imported_count"] == 0


def test_validation_suite_runs_and_passes(client):
    assert client.post("/api/validation/runs", headers=as_role("viewer")).status_code == 403
    r = client.post("/api/validation/runs", headers=as_role("recruiter")).json()
    assert r["total"] >= 3 and r["failed"] == 0, [x for x in r["results"] if not x["passed"]]
    csv_text = client.get(f"/api/validation/runs/{r['id']}/report.csv").text
    assert csv_text.startswith("test_id,test_case,expected,observed,pass_fail,evidence")


def test_candidate_edit_permissions(client):
    assert client.patch("/api/candidates/CAND-0001", json={"display_name": "Demo"},
                        headers=as_role("viewer")).status_code == 403
    r = client.patch("/api/candidates/CAND-0001", json={"display_name": "Demo candidate"},
                     headers=as_role("recruiter"))
    assert r.status_code == 200 and r.json()["display_name"] == "Demo candidate"


def test_reset_owner_only(client):
    client.post("/api/applications", json={"role": "owner", "reviewer_role": "recruiter"}, headers=as_role("owner"))
    assert client.post("/api/system/reset", headers=as_role("recruiter")).status_code == 403
    assert client.post("/api/system/reset", headers=as_role("owner")).status_code == 200
    assert client.get("/api/applications", headers=as_role("viewer")).json()["total"] == 24
