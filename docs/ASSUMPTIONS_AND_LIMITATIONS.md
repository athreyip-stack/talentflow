# Assumptions and limitations

## Assumptions (conservative, documented decisions)

| ID | Assumption | Why |
|---|---|---|
| A1 | `submitted_date` values that aren't ISO 8601 import with a warning, and the original text is kept | The dictionary says ISO, but all 24 supplied values are placeholders. Rejecting them would discard the whole dataset |
| A2 | The permitted values for role, status and reviewer_role are exactly the observed values | The dictionary gives only one example per field |
| A3 | `role` = application role (submitting party); `reviewer_role` = reviewer role | The column names and dictionary meanings ("Role" vs "Reviewer role") |
| A4 | Transitions: start review, return to queue, close, withdraw, reopen (see WORKFLOW.md) | The brief asks for transition permissions but defines none. The smallest useful set using only the 3 supplied states |
| A5 | Recruiters may act only on applications whose reviewer_role is `recruiter`; viewer is read-only | Gives the `reviewer_role` column a real meaning in the workflow |
| A6 | Agent and requester may withdraw only applications with their own role | There are no user identities, so "own" means a matching role |
| A7 | Owner acts as workspace owner with full rights in the demo | Someone has to be able to reassign, reopen, import and reset |
| A8 | Candidate profiles are synthetic and 1:1 with applications | There is no candidate entity in the source. The brief allows clearly labelled synthetic additions |
| A9 | "Under review" = `open` | No separate status exists |
| A10 | Applications created in the app start as `pending` and need an ISO date | Imported records keep their supplied status |

## Limitations

- **The demo role selector isn't authentication.** Anyone using the browser can choose any role. It exists so permissions can be tested locally. Real deployment would need login (for example OAuth or JWT) mapped to these roles. The authorisation layer is already server-side and wouldn't change.
- **No individual users.** Ownership checks are role based (A6), because the dataset has no user IDs.
- **No date analytics.** Supplied dates are placeholders, so no time-series charts are drawn.
- **SQLite** suits local single-user use. For concurrent multi-user use, switch `TALENTFLOW_DATABASE_URL` to PostgreSQL.
- **No deletes.** Records are never deleted through the UI, to preserve the audit trail. Use *Reset demo data* to start over.
- **Uploads** are limited to 2 MB of CSV or JSON.
- **Frontend tests** are a TypeScript type-check, a production build and a scripted browser walk-through (see TESTING_EVIDENCE.md). No unit-test framework was added for the UI, to keep dependencies small.
