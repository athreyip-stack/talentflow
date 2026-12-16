# TalentFlow

**Recruitment management and candidate workflow platform.** You can track applications, candidates and reviewer workload, move applications through a permission-controlled workflow, import CSV or JSON data with full validation, and audit every action.

| | |
|---|---|
| Frontend | React 18 · Vite 6 · TypeScript · Tailwind CSS 4 · React Router 7 · Axios · Plus Jakarta Sans (bundled, works offline) |
| Backend | Python 3.11 · FastAPI · Pydantic 2 · SQLAlchemy 2 |
| Database | SQLite (`backend/talentflow.db`, created and seeded automatically) |
| Tests | Pytest (30 tests) plus an in-app validation suite (12 executable cases) |




## Screenshots

| Dashboard | Recruitment workflow |
|---|---|
| ![Dashboard](assets/screenshots/dashboard.png) | ![Recruitment workflow](assets/screenshots/workflow.png) |
| **Validation** | **Applications** |
| ![Validation](assets/screenshots/validation.png) | ![Applications](assets/screenshots/applications.png) |
| **Candidates** | **Mobile** |
| ![Candidates](assets/screenshots/candidates.png) | ![Mobile](assets/screenshots/mobile.png) |

---

## Quick start on a MacBook

### 1. Install the prerequisites (one time)

```bash
# Homebrew: skip if `brew --version` already works
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

brew install python@3.11 node      # Node 20 or newer is required
python3.11 --version               # should print Python 3.11.x
node --version                     # should print v20 or newer
```

### 2. Start everything with one command

```bash
cd path/to/talentflow
./start.sh
```

On the first run `start.sh` creates `backend/.venv` with Python 3.11, installs `requirements.txt`, sets up and seeds the database from `data/practice-data.csv`, and runs `npm install`. It then starts both servers and prints:

```
FRONTEND URL:       http://localhost:5173
BACKEND URL:        http://127.0.0.1:8000
API DOCUMENTATION:  http://127.0.0.1:8000/docs
```

Press **Ctrl+C** to stop both servers.

### Alternative: two terminals

```bash
# Terminal 1: backend
cd talentflow/backend
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m app.database.init_db          # creates and seeds the database (safe to re-run)
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

```bash
# Terminal 2: frontend
cd talentflow/frontend
cp .env.example .env                    # VITE_API_BASE_URL=http://127.0.0.1:8000
npm install
npm run dev                             # always serves on http://localhost:5173
```

### Run the tests

```bash
cd talentflow/backend && source .venv/bin/activate && pytest
cd talentflow/frontend && npm run build   # TypeScript type-check plus production build
```

### Troubleshooting

| Symptom | Fix |
|---|---|
| `Port 8000/5173 is already in use` | `lsof -iTCP:8000 -sTCP:LISTEN`, then `kill <PID>` |
| `Python 3.11 was not found` | `brew install python@3.11`, or run `PYTHON=/path/to/python3.11 ./start.sh` |
| The sidebar shows "API unreachable" | The backend is not running. Check terminal 1, or `curl http://127.0.0.1:8000/api/health` |
| You want a clean dataset | Settings → Reset demo data (as owner), or `python -m app.database.init_db --reset` |
| `permission denied: ./start.sh` | `chmod +x start.sh` |

---

## Five-minute demo script

1. **Dashboard**: 24 applications (10 pending, 9 open, 5 closed). All figures come from the API.
2. **Acting as → Recruiter**. Open `APPLICATION-0001` and click **Start review**. It moves to `open`, the history updates and the dashboard count changes.
3. Still as recruiter, open `APPLICATION-0002`, which is assigned to the *viewer* reviewer role. Start review is refused, because recruiters act only on applications assigned to them.
4. **Acting as → Viewer**. Click **Show restricted** and send any action. The **server** returns HTTP 403 and the attempt appears under *Activity History → Permission denied*.
5. **Recruitment Workflow → Transition tester**. Send `APPLICATION-0004` from closed to pending. You get HTTP 409, because the state machine has no such transition.
6. **Data Import** as owner: upload a CSV containing an invalid status, a missing value and a duplicate. Preview shows each row's outcome. Import saves only the valid rows and reports the rest.
7. **Validation → Run validation suite**: 12 cases run against the real code. Download the report in the supplied template format.

---

## What is in the box

| Page | Highlights |
|---|---|
| Dashboard | KPI cards, pipeline, status distribution, reviewer assignment, role × status matrix, recent applications and activity, filters |
| Candidates | Synthetic candidate profiles (CAND-xxxx), search and filters, profile edit (owner/recruiter), workflow actions, history |
| Applications | Sortable and filterable table, search, pagination, create, detail page with workflow, edit, history and original source record |
| Recruitment Workflow | State diagram, candidate/recruiter state mapping, transition permission matrix, live board, transition tester |
| Recruiters | Workload by reviewer role, permissions, review queue, reviewer reassignment (owner) |
| Data Import | CSV/JSON upload, preview, row-level errors and warnings, duplicate detection, import summary, batch history |
| Validation | Executes 12 test cases; shows expected vs actual output, pass/fail and evidence; CSV report in template format |
| Activity History | Persisted audit log with search and filters, including permission-denied attempts |
| Settings | Current role, permission matrix, data dictionary, system info, CSV export, demo reset |

## Project structure

```
talentflow/
├── start.sh                    one-command launcher
├── backend/
│   ├── app/
│   │   ├── api/                REST routes and role dependency
│   │   ├── core/               config, domain vocabulary, permission matrix, state machine
│   │   ├── database/           engine/session, init and seed
│   │   ├── models/             SQLAlchemy models
│   │   ├── schemas/            Pydantic request schemas
│   │   ├── services/           import, application/workflow, stats, validation, activity
│   │   └── main.py             FastAPI app, CORS, error handlers
│   ├── tests/                  pytest (API, workflow, import)
│   └── requirements.txt
├── frontend/
│   └── src/{components,hooks,layouts,pages,services,types}
├── data/                       supplied source files (never modified) and imports/
└── docs/                       design, API, validation and testing evidence
```

## Documentation

| Document | Contents |
|---|---|
| [Requirements analysis](docs/REQUIREMENTS_ANALYSIS.md) | What each source file says, contradictions, decisions |
| [Architecture](docs/ARCHITECTURE.md) | Components, request flow, design choices |
| [Workflow and state transitions](docs/WORKFLOW.md) | States, transitions, diagram, invalid transitions |
| [Role permission matrix](docs/PERMISSIONS.md) | Who can do what, and how it is enforced |
| [Database schema](docs/DATABASE_SCHEMA.md) | Tables, columns, relationships |
| [API reference](docs/API.md) | Every endpoint, with request and response examples |
| [Data import](docs/DATA_IMPORT.md) | Original-to-output workflow, validation rules |
| [Validation report](docs/VALIDATION_REPORT.md) | Executed test cases (also `docs/validation-report.csv`) |
| [UI design system](docs/UI_DESIGN.md) | Palette, typography, components, page layouts |
| [Testing evidence](docs/TESTING_EVIDENCE.md) | Pytest output, API checks, browser test results |
| [Assumptions and limitations](docs/ASSUMPTIONS_AND_LIMITATIONS.md) | Every documented decision |

## Data and privacy

All records come from the supplied synthetic dataset. TalentFlow adds no personal data. Candidate profiles are synthetic references, and their optional display names are typed in by the user. The demo role selector is a local testing aid, not authentication. No credentials are stored anywhere.
