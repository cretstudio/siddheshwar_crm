# Cash payment account-book routing — TDD evidence

## Source and journey

No plan file was supplied. The journey was derived from the request: when an administrator completes or records a cash POS payment, the receipt should be posted directly to the active Cash in Hand account book without asking the user to choose a bank account.

## RED and GREEN

| Stage | Command | Result | Evidence |
|---|---|---|---|
| RED | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs` | Expected failure | 3 tests failed because cash payloads omitted `bankAccountId` and accepted cash payments without a Cash in Hand account. |
| RED (account identity) | `node --experimental-strip-types --test lib/bank-accounts.test.mjs` | Expected failure | The resolver selected the label match instead of the cash account whose account number ends in `0000`. |
| RED (POS API mode) | `node --experimental-strip-types --test lib/offline-sale-checkout.test.mjs` | Expected failure | POS requested `DROPDOWN` accounts, whose compact response does not reliably include the account number required for the `0000` match. |
| RED (record-payment API mode) | `node --experimental-strip-types --test lib/order-pos-payment.test.mjs` | Expected failure | Pending POS Record Payment also requested `DROPDOWN` accounts and could miss the permanent `0000` cash account. |
| GREEN | `node --experimental-strip-types --test lib/bank-accounts.test.mjs lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/offline-sale-checkout.test.mjs` | Passed | 49 passed, 0 failed. |
| Build | `npm.cmd run build` | Passed | Next.js compiled and generated all 81 static pages, including `/offlinesale` and `/orders/[id]`. |
| Typecheck | `npx.cmd tsc --noEmit` | Existing repository failures | The command reported errors in unrelated analytics, contact-request, shared UI, and utility files; it reported no errors in the cash-routing files. |

## Test specification

| # | What is guaranteed | Test file | Type | Result |
|---|---|---|---|---|
| 1 | Cash in Hand is resolved first by an account number ending in `0000`, with account labels retained as a fallback. | `lib/bank-accounts.test.mjs` | Unit | PASS |
| 2 | A cash POS checkout submits the Cash in Hand `bankAccountId` and rejects checkout when that account is unavailable. | `lib/pos-payment-accounts.test.mjs` | Unit | PASS |
| 3 | Recording a pending order's cash payment submits the Cash in Hand `bankAccountId`, including wallet-plus-cash payments. | `lib/order-pos-payment.test.mjs` | Unit | PASS |
| 4 | POS checkout resolves Cash in Hand automatically and completes cash sales without an account picker. | `lib/offline-sale-checkout.test.mjs` | Source integration | PASS |
| 5 | The Record Payment dialog automatically assigns Cash in Hand when Cash is selected. | `lib/order-pos-payment.test.mjs` | Source integration | PASS |
| 6 | POS cash lookup requests `FULL` active accounts so the account-number suffix is available. | `lib/offline-sale-checkout.test.mjs` | Source integration | PASS |

## Coverage and known gaps

The project has no configured coverage command, so no percentage was reported. The focused unit and source-integration suites cover the changed branches, and the production build passed. The repository-wide typecheck is not clean because of pre-existing errors outside this change. No authenticated mutation was sent to a live backend, so no real account-book entry was created during verification.

Checkpoint commits were not created because the working tree already contained unrelated user changes in the two UI files touched by this work.
