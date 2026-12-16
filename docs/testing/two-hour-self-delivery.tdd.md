# Two-hour self-delivery flow — TDD evidence

## Contract

- A placed COD order must be accepted before fulfillment can start.
- Starting fulfillment for a two-hour order posts `{}` to
  `POST /v1/orders/{orderId}/fulfillment`; it does not collect package
  dimensions or create a Delhivery shipment/label.
- A successful start moves the order to `PROCESSING` /
  `OUT_FOR_DELIVERY`, closes the dialog, and refreshes the Orders page without
  redirecting the user.
- Only active two-hour orders in that state appear in Self Delivery.
- Marking an order delivered happens from Self Delivery and patches the order
  to `COMPLETED` / `DELIVERED`.

## RED

The focused tests initially failed because the manual fulfillment state,
filtered queue URL, page, navigation item, and two-hour dialog behavior did not
exist.

## GREEN

Run:

```powershell
node --test lib/order-fulfillment.test.mjs lib/self-delivery.test.mjs lib/self-delivery-navigation.test.mjs
```

Result: 15 tests passed, 0 failed.

The focused source regression also guarantees that the Self Delivery summary
does not render the removed "Orders appear here after manual fulfillment
starts" helper card.

Production verification:

```powershell
npm.cmd run build
```

Result: the optimized Next.js build completed successfully and generated the
`/self-delivery` route.

## Remaining environment limitation

The repository has pre-existing TypeScript errors outside this flow, so a
repo-wide `tsc --noEmit` is not green. None of its reported errors reference
the files changed for this feature. ESLint cannot run because the repository
does not contain the ESLint 9 flat configuration file it expects.
