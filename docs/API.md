# API reference

Base URL `http://127.0.0.1:8000`. Interactive docs are at **/docs** (Swagger) and **/redoc**.
Every `/api/*` endpoint except `/api/health` and the report CSV needs the header `X-Demo-Role: owner|agent|requester|recruiter|viewer`.

Errors always look like `{"detail": "<human readable message>", "code": "<code>"}`.

| Status | code | When |
|---|---|---|
| 400 | – | Unknown role header |
| 401 | – | Missing role header |
| 403 | permission_denied | Role not allowed (attempt is logged) |
| 404 | not_found | Unknown application, candidate, batch or run |
| 409 | invalid_transition | Transition not in the state machine |
| 413 | – | Upload larger than 2 MB |
| 422 | validation_error | Invalid body, for example a `status` field in a create or update |

## Endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | Liveness and database check |
| GET | `/api/me` | Acting role, permissions, workflow actions |
| GET | `/api/dashboard?role=&reviewer_role=` | All dashboard statistics (computed) |
| GET | `/api/applications?q=&status=&role=&reviewer_role=&origin=&sort=&order=&limit=&offset=` | Paged list. Each item includes `available_transitions` for the acting role |
| POST | `/api/applications` | Create (always starts as pending) |
| GET | `/api/applications/{application_id}` | Detail, plus `history` and `source_row` |
| PATCH | `/api/applications/{application_id}` | Update `reviewer_role` and/or `submitted_date` (owner) |
| GET | `/api/applications/{application_id}/history` | Status history |
| GET | `/api/applications/{application_id}/transitions` | Transition options with allowed and reason |
| POST | `/api/applications/{application_id}/transitions` | Run a transition: `{"action": "start_review"}` or `{"to_status": "open"}`, plus an optional `note` |
| GET | `/api/workflow` | States, transitions, roles, invalid examples |
| GET | `/api/candidates?q=&state=&role=&limit=&offset=` | Paged candidates |
| GET | `/api/candidates/{ref}` | Candidate with application and history |
| PATCH | `/api/candidates/{ref}` | Update `display_name`, `notes` (owner, recruiter) |
| GET | `/api/recruiters` | Workload and permissions per reviewer role |
| POST | `/api/imports/preview` | multipart `file`: validate without saving |
| POST | `/api/imports` | multipart `file`: import valid rows (owner) |
| GET | `/api/imports` · `/api/imports/{id}` | Batch history and row results |
| POST | `/api/validation/runs` | Run the validation suite (owner, recruiter) |
| GET | `/api/validation/runs` · `/api/validation/runs/{id}` | Run history and results |
| GET | `/api/validation/runs/{id}/report.csv` | Report in the validation-template columns |
| GET | `/api/activity?q=&category=&outcome=&actor_role=&limit=&offset=` | Audit log |
| GET | `/api/meta/dictionary` | Data dictionary plus permitted values and rules |
| GET | `/api/meta/permissions` | Full permission matrix |
| GET | `/api/system/info` | Version, Python, record counts |
| POST | `/api/system/reset` | Reset to the supplied dataset (owner) |
| GET | `/api/export/applications.csv` | Export in the original 5-column layout (owner, recruiter) |

## Examples

```bash
# Transition as recruiter
curl -X POST http://127.0.0.1:8000/api/applications/APPLICATION-0001/transitions \
  -H "X-Demo-Role: recruiter" -H "Content-Type: application/json" \
  -d '{"action":"start_review","note":"Picked up"}'
# 200 {"message":"APPLICATION-0001 is now 'open'.","application":{...}}

# The same request as viewer
# 403 {"detail":"Permission denied: The 'viewer' role cannot start review. Allowed roles: owner, recruiter.","code":"permission_denied"}

# Forbidden path
curl -X POST .../APPLICATION-0004/transitions -H "X-Demo-Role: owner" -H "Content-Type: application/json" -d '{"to_status":"pending"}'
# 409 {"detail":"Transition closed → pending is not permitted by the workflow.","code":"invalid_transition"}

# Import preview
curl -X POST http://127.0.0.1:8000/api/imports/preview -H "X-Demo-Role: owner" -F "file=@data/mock-input.json"
```
