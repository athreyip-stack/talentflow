# Workflow and state transitions

## States (from the supplied data)

| Status | Candidate state | Recruiter state | Meaning | Terminal |
|---|---|---|---|---|
| `pending` | Submitted | Awaiting review | Received; waiting for the assigned recruiter | No |
| `open` | Under review | In review | Actively being reviewed | No |
| `closed` | Closed | Closed | Final. Only an owner can reopen it | Yes |

Each application has **one** status. The candidate and recruiter labels are two views of it. This is how the brief's *map candidate and recruiter states* is met without inventing extra stages.

## State diagram

```mermaid
stateDiagram-v2
    direction LR
    [*] --> pending : create / import
    pending --> open : Start review<br/>(assigned recruiter, owner)
    open --> pending : Return to queue<br/>(assigned recruiter, owner)
    open --> closed : Close application<br/>(assigned recruiter, owner)
    pending --> closed : Withdraw<br/>(submitter, owner)
    closed --> open : Reopen<br/>(owner)
```

New applications created in the app always start as `pending`. Imported records keep their supplied status, and an `imported` history entry records it.

## Transitions

| Key | Label | From → To | Roles | Extra condition (scope) |
|---|---|---|---|---|
| `start_review` | Start review | pending → open | owner, recruiter | Recruiter only if the application's `reviewer_role` = `recruiter` |
| `return_to_queue` | Return to queue | open → pending | owner, recruiter | Same as above |
| `close` | Close application | open → closed | owner, recruiter | Same as above |
| `withdraw` | Withdraw | pending → closed | owner, agent, requester | Agent or requester only if the application's `role` equals their own role (they submitted it) |
| `reopen` | Reopen | closed → open | owner | none |

The **owner** acts as workspace owner in the demo and may run every transition.

## Invalid transitions (always rejected, HTTP 409)

- Any pair not in the table, for example `closed → pending` or `open → open`.
- An action whose `from` state doesn't match the current status, for example `reopen` on a pending application.
- Same-state requests.

Each rejection is logged in Activity History with outcome `error`.

## Permission failures (HTTP 403)

The role isn't listed for the transition, or the scope condition fails. The attempt is written to the activity log with outcome `denied` **before** the error is returned, and the record is left unchanged.

## Enforcement path

```mermaid
sequenceDiagram
    participant UI as React UI
    participant API as FastAPI /transitions
    participant WF as core/workflow.py
    participant DB as SQLite
    UI->>API: POST {action | to_status, note} + X-Demo-Role
    API->>DB: load application
    API->>WF: resolve transition from current status
    alt no such transition
        API->>DB: log invalid_transition (error)
        API-->>UI: 409 invalid_transition
    else role or scope not allowed
        API->>DB: log denied attempt
        API-->>UI: 403 permission_denied
    else allowed
        API->>DB: update status + status_history + activity_log
        API-->>UI: 200 {message, application}
    end
```

The UI uses `available_transitions` (calculated on the server for the current role) to decide which buttons to show. That is only a convenience. The server re-checks every request, which the "Show restricted" toggle and the transition tester demonstrate.

Source: `backend/app/core/workflow.py`, `backend/app/services/application_service.py::transition`.
