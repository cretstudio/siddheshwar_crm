# Transaction History Initiated By TDD Evidence

## Source and user journey

No plan file was supplied. The journey was derived from the completed backend contract that adds `createdBy: { id, name }` to bank-account transaction history.

As an administrator, I want to see who initiated each Account Book transaction and expense so that ledger activity is attributable without exposing a raw employee UUID.

## RED and GREEN evidence

- RED: `node --test --experimental-strip-types lib/bank-accounts.test.mjs lib/expenses.test.mjs` ran the new tests and failed because `getBankAccountInitiatorName` was not exported and neither history table consumed `createdBy`.
- RED checkpoint: `c944d67 test: add initiated-by transaction history coverage`.
- GREEN: the same focused command passed all 35 tests after both transaction types accepted `createdBy`, both tables rendered an `Initiated By` column, and the shared formatter handled missing names.
- GREEN checkpoint: `0f5a842 feat: show transaction initiator in account histories`.

## Test specification

| # | What is guaranteed | Test or command | Type | Result | Evidence |
|---|---|---|---|---|---|
| 1 | A populated `createdBy.name` is trimmed and displayed; missing or blank names render an em dash | `lib/bank-accounts.test.mjs` | Unit | PASS | `formats the transaction initiator from the createdBy relation` |
| 2 | Account Book accepts the new relation and renders an `Initiated By` column with correct loading, error, empty, and footer spans | `lib/bank-accounts.test.mjs` | Contract | PASS | `account book is a full permission-gated page with history and popup fund actions` |
| 3 | Expenses preserves `createdBy` while merging account histories and renders the initiator column | `lib/expenses.test.mjs` | Contract | PASS | `expense history displays the API transaction initiator` |
| 4 | Both affected routes compile in the production application | `npm.cmd run build` | Integration | PASS | `/bank-accounts/[id]/account-book` and `/expenses` generated among 81 routes |

## Coverage and known gaps

- `node --test --experimental-strip-types --experimental-test-coverage lib/bank-accounts.test.mjs lib/expenses.test.mjs` passed all 35 tests.
- Combined helper coverage: 99.71% lines, 87.04% branches, and 100% functions.
- This implementation consumes the documented response contract; it does not independently exercise the live authenticated backend response.
- The UI intentionally displays the human-readable name and falls back to an em dash instead of exposing `createdById`.
