# Order detail sales-channel display — TDD evidence

## User journey

As an admin viewing an order, I want Sales Channel listed before Billing Type,
with Billing Type hidden for online orders where it is not relevant.

As an admin viewing an offline order, I do not want online fulfillment lifecycle
cards such as Order Status or Delivery Status shown in the summary.

As an admin reviewing an order, I want contextual delivery and gift indicators
beside the order number and a compact product table with extended item details
available from an eye-view dialog.

## Red

The focused tests initially failed because the offline-order lifecycle helper,
gift-wrap detector, product-image resolver, and product-details dialog wiring
were not yet implemented.

## Green

`node --test --experimental-test-coverage lib/order-detail-display.test.mjs`
passes 18 tests with 100% line coverage for the display helper.

| What is guaranteed | Test type | Result |
| --- | --- | --- |
| ONLINE is matched case-insensitively and hides Billing Type | Unit | PASS |
| POS, other, and missing sales channels retain Billing Type | Unit | PASS |
| Sales Channel is rendered before the conditional Billing Type field | Source integration | PASS |
| Offline and legacy POS orders hide both Order Status and Delivery Status summary cards | Unit + source integration | PASS |
| Online and missing-channel orders retain lifecycle summary cards | Unit | PASS |
| The order-number heading does not render order or payment status tags beside it | Source integration | PASS |
| Two-hour delivery and gift-wrap badges render beside the order number only when present | Unit + source integration | PASS |
| Product image resolution supports snapshot, variant, and product media fallbacks | Unit | PASS |
| Extended item metadata opens from an accessible eye action while barcode remains visible in the table | Source integration | PASS |
