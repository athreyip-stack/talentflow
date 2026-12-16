# Architecture

```mermaid
flowchart LR
    subgraph Browser["Browser · http://localhost:5173"]
        UI[React + TypeScript pages] --> SVC[services/api.ts<br/>Axios + X-Demo-Role header]
    end
    SVC -- REST JSON over CORS --> API
    subgraph Backend["FastAPI · http://127.0.0.1:8000"]
        API[api/routes.py] --> DEP[deps.get_actor]
        API --> S1[application_service<br/>workflow + RBAC]
        API --> S2[import_service]
        API --> S3[validation_service]
        API --> S4[stats_service]
        S1 & S2 & S3 --> ACT[activity_service]
        S1 --> WF[core/workflow.py]
        S1 & S2 & ACT --> PERM[core/permissions.py]
    end
    S1 & S2 & S3 & S4 & ACT --> DB[(SQLite<br/>talentflow.db)]
    S2 --> FS[data/imports/<br/>stored upload copies]
    S3 --> MEM[(in-memory SQLite<br/>per test case)]
```

## Layers

| Layer | Responsibility |
|---|---|
| `core/` | Configuration, domain vocabulary (permitted values, state labels), permission matrix, state machine. No I/O |
| `models/` | SQLAlchemy ORM tables |
| `schemas/` | Pydantic request validation (`extra="forbid"`, blocks direct status edits) |
| `services/` | All business rules. Routes stay thin, and the validation suite calls these same functions |
| `api/` | HTTP mapping, pagination, file upload, CSV responses |
| `main.py` | App factory, CORS, domain exception → HTTP error mapping, startup database init |

## Key design decisions

- **One rule source.** The permission matrix and transitions are defined once in `core/` and exposed through `/api/meta/permissions` and `/api/workflow`. The Workflow and Settings pages draw their tables from the API, so the docs, UI and enforcement can't drift apart.
- **Server-calculated actions.** Each application response carries `available_transitions` for the acting role. The UI uses it to show buttons, and the server re-checks on POST.
- **Audit everything.** Every successful change, refused attempt, import and validation run writes to `activity_log` in the same transaction (denials commit separately so they survive the rollback).
- **Isolated validation.** Each validation case builds a fresh in-memory database seeded from the supplied CSV, so running the suite never changes the live data.
- **Preserve the source.** Raw records are stored as JSON next to the normalised columns, and uploaded files are copied under new names.
- **Fixed ports.** Vite runs with `strictPort` on 5173. Uvicorn binds 127.0.0.1:8000. CORS allows `http://localhost:5173` and `http://127.0.0.1:5173` (configurable with `TALENTFLOW_CORS_ORIGINS`).

## Configuration

| Variable | Default | Where |
|---|---|---|
| `TALENTFLOW_DATABASE_URL` | `sqlite:///backend/talentflow.db` | backend env or `backend/.env` |
| `TALENTFLOW_CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | backend |
| `TALENTFLOW_DATA_DIR` | `<project>/data` | backend |
| `VITE_API_BASE_URL` | `http://127.0.0.1:8000` | `frontend/.env` |
