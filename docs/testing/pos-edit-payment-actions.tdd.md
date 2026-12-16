# POS Edit Payment Actions — TDD Evidence

## Source and journeys

Requirements were provided directly in the 26 October 2026 task prompt.

- An admin opening a POS order can see current payment details and access method/reset actions without frontend status or ownership gates hiding them.
- A payment-method change remains part of the modal's common Save Changes sequence.
- A confirmed reset sends only `RESET_PAYMENT`, refreshes the order, and preserves unrelated draft edits.
- Backend rejections remain visible and do not optimistically change the order.

## RED/GREEN evidence

| Guarantee | Test | RED evidence | GREEN evidence |
|---|---|---|---|
| Completed, paid, delivered, invoiced, gateway-associated, or differently-owned POS orders still expose payment actions for backend validation | `order-payment-edit.test.mjs: offers payment actions...` | Missing `canOfferPosPaymentActions` export caused the focused test to fail | Focused suite passed |
| Reset payload is exactly `{ action: "RESET_PAYMENT" }` | `order-payment-edit.test.mjs: reset uses the backend contract...` | Old helper required refund references and corrections | Focused suite passed |
| Current method/reference fall back to recorded payment data | `order-payment-edit.test.mjs: current payment selection...` | Missing `getCurrentPaymentSelection` export caused the focused test to fail | Focused suite passed |
| Existing action diffing and sequential partial-failure behavior remains intact | `order-edit-actions.test.mjs` | Existing regression coverage reused | Focused suite passed |

## Validation

- `node --test --experimental-test-coverage lib/order-payment-edit.test.mjs lib/order-edit-actions.test.mjs`
  - 12 passed, 0 failed.
  - 95.68% line, 92.31% branch, 100% function coverage across the helpers.
- `npm.cmd run build`
  - Production build completed successfully.
- `git diff --check`
  - Passed; only line-ending notices were emitted.

## Known gap

No authenticated browser session was available for live backend acceptance/rejection testing. The UI continues to surface the backend's response message and refreshes only after successful reset requests.

## POS-style payment selector follow-up

The Edit Order payment section now follows the POS interaction pattern: direct Cash, Card, and UPI buttons, with the optional transaction-ID input shown only for Card/UPI. The duplicated current-payment summary and explanatory block were removed. The existing 12 payment/action tests pass and `npm.cmd run build` completes successfully; visual browser validation remains unavailable without an authenticated session.
