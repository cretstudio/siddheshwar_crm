# Pending POS record-payment flow — TDD evidence

## Source and user journey

The journey was derived from the requested backend contract and verified against
the live OpenAPI definition for
`PATCH /v1/pos/order/{orderId}/recordPayment` on 14 October 2026.

As an admin viewing an unpaid pending offline POS order, I want the invoice
button replaced by a POS-style Record Payment dialog so that I can finish the
sale with Cash, UPI, Card, or Split payment. Wallet payment remains available
in the backend payload helper but is intentionally not exposed in this dialog. After success, the updated
order should display Download Invoice again.

## RED

`node --test lib/order-pos-payment.test.mjs` failed with
`ERR_MODULE_NOT_FOUND` because the payment eligibility and payload builder did
not exist.

## GREEN

`node --test --experimental-test-coverage lib/order-pos-payment.test.mjs`
passes the focused record-payment test suite.

The related order regression run passes 34 tests with 99.05% line, 96.55%
branch, and 100% function coverage across the exercised helpers.

## Collection-account update

The account-selection update began with five expected failures in
`node --experimental-strip-types --test lib/order-pos-payment.test.mjs`:
normal and split payloads omitted account IDs, validation did not require them,
and the dialog did not load or display collection accounts.

After implementation, the focused suite passes 9 tests and the combined POS
payment regression command passes 27 tests. Record Payment now loads active
accounts through dropdown mode, requires `bankAccountId` for normal UPI/Card,
uses `upiBankAccountId` and `cardBankAccountId` for split payments, and enables
each transaction ID only after its account is selected.

| What is guaranteed | Test type | Result |
| --- | --- | --- |
| Only `PENDING` + unpaid + `NOT_CREATED` offline POS orders expose payment recording | Unit | PASS |
| Cash, UPI, Card, Split, wallet-only, and wallet-plus-payment payloads follow the API contract | Unit | PASS |
| Invalid totals, missing references, split mismatches, and wallet customer requirements are rejected before submission | Unit | PASS |
| The Record Payment dialog exposes Cash, UPI, Card, and Split but not Wallet | Source integration | PASS |
| The detail page calls the record-payment endpoint with PATCH and contains both conditional actions | Source integration | PASS |
| A successful payment performs a full page reload so the completed order and latest invoice fields are fetched | Source integration | PASS |
| Normal UPI and Card payments require and submit `bankAccountId` | Unit + source integration | PASS |
| Split UPI and Card components independently require and submit their collection-account IDs | Unit + source integration | PASS |
| Record Payment loads active accounts and keeps each transaction ID disabled until an account is selected | Source integration | PASS |
| The production application compiles and generates all routes | Build | PASS |

## Known gaps and merge evidence

The authenticated mutation was not sent to production during verification, so
no real order or payment was changed. No checkpoint commits were created because
the working tree already contains the user's uncommitted changes; the RED/GREEN
commands above preserve the evidence without modifying Git history.
