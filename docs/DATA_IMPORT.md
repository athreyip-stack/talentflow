# Data import and the original-to-output workflow

```mermaid
flowchart LR
    A[Source file<br/>practice-data.csv / mock-input.json<br/>or uploaded CSV/JSON] --> B[Store copy<br/>data/imports/TIMESTAMP_name<br/>original never overwritten]
    B --> C[Parse<br/>UTF-8, CSV header or JSON array]
    C --> D{File checks<br/>empty? required columns?}
    D -- fail --> X[Batch status = failed<br/>file_errors recorded<br/>nothing imported]
    D -- pass --> E[Row validation<br/>required, text type,<br/>permitted values, ISO date]
    E --> F[Duplicate check<br/>in file + in database]
    F --> G[Preview<br/>per-row outcome, errors, warnings]
    G -- owner clicks Import --> H[(applications<br/>+ candidates<br/>+ status_history)]
    G --> I[(import_row_results<br/>every row, every outcome)]
    H --> J[Activity log + summary]
```

## Validation rules

| Check | Result |
|---|---|
| Empty file, invalid UTF-8, invalid JSON, JSON not an array | File rejected |
| Missing any of the 5 required columns | File rejected, listing the missing columns |
| Extra columns | Warning; ignored but kept in `source_row` |
| Field missing, null or empty | Row rejected (`required value is empty`) |
| JSON value not a string (number, boolean, list) | Row rejected (`expected text but received int`) |
| `role`, `status`, `reviewer_role` not a permitted value | Row rejected, listing the allowed values |
| Leading or trailing spaces, upper case in coded fields | Normalised with a warning |
| `application_id` not matching `APPLICATION-0000` | Warning (the dictionary only says "preserve as text") |
| `submitted_date` not ISO 8601 | Warning; text kept, `submitted_at` left empty |
| Same `application_id` earlier in the file | Rejected as duplicate (first occurrence kept) |
| `application_id` already in the database | Rejected as duplicate (never overwritten) |

## Transformations, all documented and reversible

| Transformation | Where the original is kept |
|---|---|
| Trim whitespace, lower-case coded values | `applications.source_row`, `import_row_results.raw` |
| Parse ISO dates into `submitted_at` | `submitted_date_raw` holds the exact original text |
| Add synthetic candidate `CAND-xxxx` | New table; no source field changed |

## Results with the supplied files

| File | Records | Imported | Rejected | Duplicates | Warnings |
|---|---|---|---|---|---|
| `practice-data.csv` (seed) | 24 | 24 | 0 | 0 | 24 (non-ISO date) |
| `mock-input.json` (after seeding) | 24 | 0 | 0 | 24 | 24 |

The files in `data/` are read only, never written.
