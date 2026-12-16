# Database schema (SQLite via SQLAlchemy 2)

The tables are created automatically on startup (`app/database/init_db.py`). If the database is empty, it is seeded from `data/practice-data.csv` through the normal import pipeline.

```mermaid
erDiagram
    applications ||--|| candidates : "has synthetic profile"
    applications ||--o{ status_history : "has"
    import_batches ||--o{ applications : "created"
    import_batches ||--o{ import_row_results : "records every row"
    validation_runs ||--o{ validation_results : "contains"
    activity_log }o..o{ applications : "entity_ref"
```

## applications

| Column | Type | Notes |
|---|---|---|
| id | INTEGER PK | internal |
| application_id | VARCHAR(64) UNIQUE | **source field**, kept as text |
| role | VARCHAR(32) | **source field**: owner, agent, requester |
| status | VARCHAR(32) | **source field**: pending, open, closed; changed only by workflow |
| submitted_date_raw | VARCHAR(128) | **source field** `submitted_date`, unchanged |
| submitted_at | DATETIME NULL | parsed value, set only if `submitted_date_raw` is ISO 8601 |
| reviewer_role | VARCHAR(32) | **source field**: recruiter, viewer |
| origin | VARCHAR(16) | seed, import or manual |
| import_batch_id | FK → import_batches NULL | batch that created the row |
| source_row | JSON NULL | the untouched original record (untrimmed, original case) |
| created_at / updated_at | DATETIME | UTC |

## candidates (synthetic)

| Column | Type | Notes |
|---|---|---|
| id | INTEGER PK | |
| candidate_ref | VARCHAR(32) UNIQUE | `CAND-0001` … |
| application_pk | FK → applications UNIQUE | 1:1 |
| display_name | VARCHAR(120) NULL | optional, entered by a user |
| notes | TEXT NULL | optional |
| is_synthetic | BOOLEAN | always true for this dataset |

## status_history

`id, application_pk FK, from_status NULL, to_status, action (imported, created, start_review, …), actor_role, note NULL, created_at`

## activity_log

`id, created_at, actor_role, category (application, workflow, candidate, import, validation, security, system), action, outcome (success, denied, error), entity_ref NULL, description, details JSON NULL`

## import_batches

`id, created_at, actor_role, filename, stored_path, file_format (csv or json), mode (seed or upload), status (completed or failed), total_rows, imported_count, rejected_count, duplicate_count, warning_count, file_errors JSON, file_warnings JSON`

## import_row_results

`id, batch_id FK, row_number, application_id NULL, outcome (imported, rejected, duplicate), errors JSON, warnings JSON, raw JSON`

## validation_runs and validation_results

`validation_runs(id, created_at, actor_role, total, passed, failed, duration_ms)`
`validation_results(id, run_id FK, test_id, test_case, category, input, expected, observed, passed, evidence, error_details)`

Timestamps are stored as naive UTC (SQLite has no time-zone type) and shown in the browser's local time.
