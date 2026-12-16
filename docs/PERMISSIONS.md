# Role permission matrix

## Roles

| Role | Kind | Source column | Description |
|---|---|---|---|
| owner | Application role | `role` | Submitting party. In the demo it is also the workspace owner, with full rights |
| agent | Application role | `role` | Submits as an agent; can withdraw its own pending applications |
| requester | Application role | `role` | Submits applications; can withdraw its own pending applications |
| recruiter | Reviewer role | `reviewer_role` | Reviews applications assigned to the recruiter role |
| viewer | Reviewer role | `reviewer_role` | Read-only reviewer; can't change any record |

The acting role is sent on every request as the `X-Demo-Role` header and chosen with the "Acting as" selector. A missing header returns 401 and an unknown role returns 400.

## Capabilities

| Capability | owner | agent | requester | recruiter | viewer |
|---|:-:|:-:|:-:|:-:|:-:|
| View records (dashboard, lists, history) | ✓ | ✓ | ✓ | ✓ | ✓ |
| Create application | ✓ | ✓ own role only | ✓ own role only | – | – |
| Edit submitted date | ✓ | – | – | – | – |
| Reassign reviewer role | ✓ | – | – | – | – |
| Edit candidate profile (synthetic fields) | ✓ | – | – | ✓ | – |
| Preview import | ✓ | – | – | ✓ | – |
| Import data | ✓ | – | – | – | – |
| Run validation suite | ✓ | – | – | ✓ | – |
| Export CSV | ✓ | – | – | ✓ | – |
| Reset demo data | ✓ | – | – | – | – |

## Workflow transitions

| Transition | owner | agent | requester | recruiter | viewer |
|---|:-:|:-:|:-:|:-:|:-:|
| Start review (pending → open) | ✓ | – | – | ✓ if assigned | – |
| Return to queue (open → pending) | ✓ | – | – | ✓ if assigned | – |
| Close application (open → closed) | ✓ | – | – | ✓ if assigned | – |
| Withdraw (pending → closed) | ✓ | ✓ if own | ✓ if own | – | – |
| Reopen (closed → open) | ✓ | – | – | – | – |

"If assigned" means the application's `reviewer_role` is `recruiter`. "If own" means the application's `role` equals the acting role.

## How it is enforced

- `backend/app/core/permissions.py` holds the capability matrix. `activity_service.ensure()` checks it on every endpoint that changes data.
- `backend/app/core/workflow.py::evaluate()` checks transition roles and scope.
- Pydantic schemas reject `status` in create and update bodies (422), so status can only change through a transition.
- Denied attempts are written to `activity_log` with outcome `denied`.
- The frontend hides buttons the role can't use. That is presentation only. Tests in `backend/tests/test_api.py` send crafted requests directly to the API and confirm that 403, 409 and 422 are returned.
