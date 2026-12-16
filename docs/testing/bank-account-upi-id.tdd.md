# Bank account UPI ID — TDD evidence

## Journey

No plan file was supplied. An administrator can enter an optional UPI ID while adding a bank account and update that value later from the shared Edit Bank Account popup.

The checkout does not include a bank-account OpenAPI definition for this property, so the frontend uses the conventional camel-case API name `upiId`.

## RED / GREEN

| Stage | Command | Result | Evidence |
|---|---|---|---|
| RED | `node --test lib/bank-accounts.test.mjs` | Expected failure | 18 passed, 1 failed because the account form did not contain a UPI ID field. |
| GREEN | `node --test lib/bank-accounts.test.mjs` | Passed | 19 passed, 0 failed after wiring `upiId` through the form and payload. |
| TypeScript | `npx.cmd tsc --noEmit` | Existing repository failures | No error references the bank-account page; unrelated errors remain in analytics, contact requests, dashboard, POS, shared UI, and library files. |

## Guarantees

| # | Guarantee | Test | Result |
|---|---|---|---|
| 1 | UPI ID appears after Account number in the Add/Edit Bank Account popup. | `account form presents people first, then bank details, balance, and note` | PASS |
| 2 | The field is bound to form state and uses the optional `upiId` API property. | Same test | PASS |
| 3 | Editing only sends `upiId` when its normalized value changed. | Same test | PASS |

## Coverage and gaps

The repository has no configured component-test coverage command. The focused source-contract suite passed; authenticated browser validation remains a follow-up gap. Checkpoint commits were not created because the touched files already contain unrelated uncommitted user work.
