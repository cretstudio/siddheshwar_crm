# Offline Sale Account Selection TDD Evidence

## Journey

- A POS cashier choosing Cash, Card, UPI, Split, or wallet payment must choose the receiving bank account before the sale is submitted.

## RED and GREEN

- RED: `node --test lib/offline-sale-checkout.test.mjs` failed because a selected payment method rendered `Complete Sale` and bypassed the account picker.
- GREEN: `node --test lib/offline-sale-checkout.test.mjs lib/bank-accounts.test.mjs` passed all 19 tests after making `CreateOrderAccountButton` the POS footer action for every payment state.
- Integration: `npm.cmd run build` passed and generated `/offlinesale`.

## Guarantee

Card and other payment methods retain their existing validation, but a valid payment can no longer submit without selecting an active account. The selected account ID continues to be sent as `bankAccountId` in the order payload.
