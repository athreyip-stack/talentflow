# Phase 1: Source analysis and requirements

## Source files

| # | File (as stored in `data/`) | What it contains |
|---|---|---|
| 1 | `source/project-brief.png` | Project brief: *map candidate and recruiter states with transition permissions*. Deliverables: workflow and schema, validation evidence, README, original-to-output workflow. Acceptance: at least 3 validation cases with expected result, observed result and evidence, plus reproducible setup. Working conditions: synthetic inputs only, no credentials or personal information, local environment only. |
| 2 | `practice-data.csv` | 24 records with 5 columns: `application_id, role, status, submitted_date, reviewer_role` |
| 3 | `mock-input.json` | The same 24 records as a JSON array (checked programmatically: identical field for field) |
| 4 | `data-dictionary.csv` | One row per field: example value and meaning or unit |
| 5 | `validation-template.csv` | Columns `test_id, test_case, expected, observed, pass_fail, evidence`, with rows T01 Normal input, T02 Missing or empty input, T03 Constraint violation |

The development prompt mentions both a "dictionary CSV" and a "data dictionary CSV". Only **one** dictionary file was supplied. The fifth file is the JSON mock input, which the prompt also mentions ("support the supplied mock JSON input format"). TalentFlow supports both CSV and JSON import.

## Field profile (computed from all 24 records)

| Field | Observed values | Count |
|---|---|---|
| `application_id` | `APPLICATION-0001` … `APPLICATION-0024` | 24 unique |
| `role` | owner 10 · agent 8 · requester 6 | 3 values |
| `status` | pending 10 · open 9 · closed 5 | 3 values |
| `submitted_date` | "Submitted Date 1" … "Submitted Date 5" | 5 values, all placeholder text |
| `reviewer_role` | recruiter 15 · viewer 9 | 2 values |

## Relationships between files

- The CSV and JSON hold the same dataset in two formats. The CSV is the primary seed. Importing the JSON afterwards correctly reports 24 duplicates.
- The data dictionary describes the five CSV columns, one for one.
- The validation template defines the minimum test cases and the report columns. TalentFlow's validation report is written in exactly these columns (`docs/validation-report.csv`).

## Contradictions and gaps, with the decision taken for each

| # | Finding | Decision |
|---|---|---|
| C1 | The dictionary says `submitted_date` is an **ISO date/time**, but every value is placeholder text such as "Submitted Date 1". | The original text is kept unchanged (`submitted_date_raw`). A parsed timestamp is stored only when the value is valid ISO 8601. Non-ISO values import with a **warning**, not a rejection, because rejecting them would reject the whole supplied dataset. The dashboard therefore draws no date trends. New records created in the app require ISO dates. |
| C2 | Dictionary values are labelled "fictional practice value", with only one example per field. | The permitted values are the complete observed set (closed vocabulary). Anything else is a constraint violation. |
| C3 | No candidate entity, names or contact fields exist. | No identities are invented. Each application gets a **synthetic** candidate reference (`CAND-xxxx`, 1:1). Optional `display_name` and `notes` are entered by users and flagged as synthetic. |
| C4 | No recruiter people exist, only reviewer roles. | The Recruiters page groups workload by reviewer role. No recruiter names are invented. |
| C5 | No transitions or permissions are defined, only 3 status values. | Transitions and permissions were designed conservatively and documented in [WORKFLOW.md](WORKFLOW.md) and [PERMISSIONS.md](PERMISSIONS.md). No stages such as shortlisted or interview are added. |
| C6 | The prompt asks for "under review" counts, but there is no such status. | "Under review" is the candidate-facing label of `open` and is shown as *Open · under review*. |
| C7 | `role` and `reviewer_role` both look like user roles. | `role` = **application role** (who submitted: owner, agent, requester). `reviewer_role` = **reviewer role** (who reviews: recruiter, viewer). The demo selector offers all five as acting personas. |

## Requirements summary

1. Map candidate and recruiter states with transition permissions → the state machine plus two perspectives on each status (see WORKFLOW.md).
2. Workflow and schema → state machine, permission matrix, database schema.
3. At least 3 validation cases with expected, observed and evidence → 12 executable cases, plus 30 pytest tests.
4. Reproducible: inputs, assumptions, setup and limitations → README, `start.sh`, docs.
5. Preserve the source data and document transformations → raw rows stored and the source files never modified (DATA_IMPORT.md).
6. Product identity → TalentFlow branding only. No assignment or curriculum wording appears anywhere in the interface.
