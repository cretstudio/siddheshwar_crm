# Bank account status toggle — TDD evidence

## Source and journey

No plan file was supplied. The journey was derived from the requested change:

- As an authorized administrator, I can activate or deactivate a bank account directly from the bank-accounts table so I do not need to open the edit form.
- As a read-only administrator, I can see the current status but cannot change it.

## RED / GREEN report

| Stage | Command | Result | Evidence |
|---|---|---|---|
| RED | `node --test lib/bank-accounts.test.mjs` | Expected failure | 18 passed, 1 failed because the table did not contain a Status column. |
| GREEN | `node --test lib/bank-accounts.test.mjs` | Passed | 19 passed, 0 failed. |
| Inactive-row RED | `node --test lib/bank-accounts.test.mjs` | Expected failure | 18 passed, 1 failed because inactive rows had no muted styling. |
| Inactive-row GREEN | `node --test lib/bank-accounts.test.mjs` | Passed | 19 passed, 0 failed after adding the conditional grey row style. |
| TypeScript | `npx.cmd tsc --noEmit` | Existing repository failures | No error referenced `app/(app)/bank-accounts/page.tsx`; unrelated existing errors remain in analytics, contact requests, dashboard, POS, shared UI, and library files. |

## Guarantees

| # | What is guaranteed | Test | Type | Result |
|---|---|---|---|---|
| 1 | The account table includes a Status column while continuing to omit opening, credit, and debit columns. | `account table omits opening, credit, and debit columns while exposing a status toggle` | Source-contract unit test | PASS |
| 2 | Each row exposes an accessible Active/Inactive switch. | Same test | Source-contract unit test | PASS |
| 3 | Changing the switch sends a status-only `PATCH` request to the account endpoint. | Same test | Source-contract unit test | PASS |
| 4 | The switch is disabled without update permission and while that row is being updated. | Same test | Source-contract unit test | PASS |
| 5 | Inactive accounts render with a muted grey row background and text. | Same test | Source-contract unit test | PASS |

## Coverage and known gaps

The repository has no coverage script or configured component-test runner, so a numeric coverage result is unavailable. The focused Node test suite passed. Browser-level interaction remains a follow-up gap; the request/response behavior is covered by the existing source-contract testing style used for this page.

Checkpoint commits were intentionally not created because the active files already contained unrelated uncommitted user work.
