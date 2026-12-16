# Testing evidence

All of the following were run on 12 Dec 2026 on a **clean copy** of the project (no virtual environment, no `node_modules`, no database), started only with `./start.sh`, on Python 3.11.18 and Node 22.

## 1. Backend automated tests (pytest)

```
$ cd backend && .venv/bin/python -m pytest -v
======================== 30 passed, 1 warning in 2.38s =========================
```

| File | Covers |
|---|---|
| `tests/test_api.py` | Health, role header, seed fidelity, dashboard counts, filters and search, valid transition persistence, crafted forbidden requests (403), recruiter scope, invalid transitions (409), status not patchable (422), reviewer reassignment rights, creation rules, CSV preview and commit with duplicates and errors, JSON mock input, missing column, validation suite, candidate edit rights, reset rights |
| `tests/test_workflow_unit.py` | State machine integrity, no closed → pending path, viewer never allowed, owner always allowed, recruiter scope, row validator (ISO date, non-ISO warning, normalisation) |

## 2. In-app validation suite

12 of 12 cases passed. See [VALIDATION_REPORT.md](VALIDATION_REPORT.md).

## 3. Launch verification

```
$ ./start.sh
  TalentFlow is running
  FRONTEND URL:       http://localhost:5173
  BACKEND URL:        http://127.0.0.1:8000
  API DOCUMENTATION:  http://127.0.0.1:8000/docs

$ curl http://127.0.0.1:8000/api/health
{"status":"ok","service":"TalentFlow","version":"1.0.0","database":"ok"}
GET /docs → 200 · GET http://localhost:5173/ → 200 · deep link /applications/APPLICATION-0001 → 200
CORS preflight from http://localhost:5173 → access-control-allow-origin: http://localhost:5173
```

## 4. Frontend checks

- `npm run build` runs `tsc -b` (strict TypeScript, no unused locals) and then `vite build`. It finishes with 0 errors.
- `npm audit` reports 0 vulnerabilities.

## 5. Scripted browser walk-through (Chrome via Playwright)

Opened all 9 navigation pages plus the detail pages, then:

1. Switched to **recruiter**, ran *Start review* on APPLICATION-0001 with a note. The status badge became **Open**.
2. Switched to **viewer**, revealed the restricted actions and sent *Close application*. The server returned **403** and the UI showed "Permission denied: The 'viewer' role cannot close application."
3. As **owner**, previewed and imported a 5-row CSV (2 valid, 2 rejected, 1 duplicate).
4. Ran the validation suite: **12/12 passed**.
5. Created a new application (APPLICATION-0027) and reloaded the browser. The record persisted.
6. Checked the mobile layout at 390 px wide.

```
after transition badge: Open
toast: Start review |  | APPLICATION-0001 is now 'open'. |  | Permission denied |  | The 'viewer' role cannot close application. Allowed roles: owner, recruiter.
validation summary: Run #1 12/12 passed
created url: http://localhost:5173/applications/APPLICATION-0027
after refresh h1: APPLICATION-0027
console errors: [
 "Failed to load resource: the server responded with a status of 403 (Forbidden)"
]
5xx: []
```

The one console error is the intentional 403 from step 2. No 5xx responses occurred.

## 6. UI 2.0 redesign verification (16 Dec 2026)

Everything below was run against the redesigned frontend (sidebar footer "TalentFlow · UI 2.0") on freshly reset data.

**Backend tests:** `pytest`: 30 passed, 1 warning in 3.51s
**Frontend:** `npm run build` (strict TypeScript + Vite): ✓ built in 3.58s. `npm audit`: 0 vulnerabilities.

**API integration:** every endpoint the UI calls, requested with the frontend's origin:

```
GET  /api/health                                      200
GET  /api/me                                          200
GET  /api/dashboard                                   200
GET  /api/applications?limit=5                        200
GET  /api/applications/APPLICATION-0001               200
GET  /api/applications/APPLICATION-0001/transitions   200
GET  /api/workflow                                    200
GET  /api/candidates?limit=5                          200
GET  /api/candidates/CAND-0001                        200
GET  /api/recruiters                                  200
GET  /api/imports                                     200
GET  /api/validation/runs                             200
GET  /api/activity?limit=5                            200
GET  /api/meta/dictionary                             200
GET  /api/meta/permissions                            200
GET  /api/system/info                                 200
GET  /api/export/applications.csv                     200
POST /api/imports/preview (mock-input.json)           200
POST /api/applications/APPLICATION-0001/transitions viewer 403
OPTIONS CORS preflight from localhost:5173: access-control-allow-origin: http://localhost:5173
```

**Browser walk-through:** Chrome via Playwright, every page and interaction. The screenshots saved to `docs/screenshots/redesign-v2/` come from this run.

```
PASS page loads / 
PASS page loads /candidates 
PASS page loads /applications 
PASS page loads /workflow 
PASS page loads /recruiters 
PASS page loads /import 
PASS page loads /validation 
PASS page loads /activity 
PASS page loads /settings 
PASS page loads /applications/APPLICATION-0001 
PASS page loads /candidates/CAND-0002 
PASS redesign hero visible 
PASS dashboard total 24 Total applications  24  All records in the database
PASS dashboard filter role=owner -> 10 Total applications  10  All records in the database
PASS pipeline stage click filters 
PASS applications closed tab = 5 rows 
PASS sort desc first row 0024 
PASS search 0012 -> 1 row 
PASS recruiter start_review via menu 
PASS quick action return_to_queue 
PASS recruiter denied on viewer-assigned (403) 
PASS viewer sees no allowed actions 
PASS candidates table view 
PASS candidates under review tab = 9 
PASS candidate profile saved 
PASS tester closed->pending 409 
PASS import preview shows rejected 
PASS import committed 
PASS validation 12/12 
PASS activity shows denied events 
PASS notifications open 
PASS reassign reviewer 
PASS export csv downloads 
PASS created + persists after refresh http://localhost:5173/applications/APPLICATION-0027
passed 34 / 34
API responses by status: {200: 332, 201: 3, 403: 1, 409: 1}
console errors: ['Failed to load resource: the server responded with a status of 403 (Forbidden)', 'Failed to load resource: the server responded with a status of 409 (Conflict)']
5xx: []
```

The only console messages are the intentional 403 (viewer/recruiter denial) and 409 (forbidden transition) responses.

## Screenshots

Screenshots are generated by the browser test run and are not stored in the repository. Run the app locally to see the interface.
