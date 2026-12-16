# Store Pickup Fulfillment Endpoint TDD Evidence

## Source and user journey

No plan file was supplied. The journey was derived from the completed backend fulfillment contract and the live Swagger definition checked on 2026-11-21.

As an administrator, I want Store Pickup to use the same fulfillment endpoint as delivery orders so that attribution and COD collection account data are persisted consistently.

## RED and GREEN evidence

- RED: `node --test --experimental-strip-types lib/store-pickup.test.mjs lib/order-fulfillment.test.mjs` ran 28 tests and failed four Store Pickup cases because the helper and both UI paths still used `markDelivered` and `/admin/{orderId}/mark-delivered`.
- RED checkpoint: `d8d5a95 test: require fulfillment endpoint for store pickup`.
- GREEN: the same command passed all 28 tests after the helper and both UI paths were moved to `POST /v1/orders/{orderId}/fulfillment`.
- GREEN checkpoint: `e3ef1d3 fix: create store pickup through fulfillment endpoint`.

## Click-path audit

| Touchpoint | Request sequence | Final state | Result |
|---|---|---|---|
| Placed COD Store Pickup | Require bank account, accept order, create fulfillment, close dialog, refresh order | Fulfillment response and refreshed order preserve attribution | PASS |
| Confirmed COD Store Pickup | Require bank account, skip acceptance, create fulfillment, close dialog, refresh order | No duplicate acceptance call | PASS |
| Prepaid Store Pickup | Hide bank account selector, create fulfillment without `bankAccountId`, close dialog, refresh order | Backend receives only non-empty attribution | PASS |
| Acceptance failure | Accept call throws; fulfillment callback is not invoked | Dialog remains available and action state resets | PASS |

No sequential undo, stale-state overwrite, or competing Store Pickup mutation was found. The Self Delivery page retains its separate mark-delivered action.

## Backend contract verification

The live Swagger document at `https://api-lnp.cret.cloud/docs` declares:

- `POST /v1/orders/{orderId}/fulfillment` for standard, 2-hour, and Store Pickup fulfillment.
- Optional `leadSourceId` or `leadSourceIds` and `salesRepresentativeId` for every fulfillment type.
- Required `bankAccountId` for Store Pickup + COD and omission for prepaid Store Pickup and delivery orders.
- A `201` response containing `data.order` with updated attribution and `data.shipment`.

## Coverage and verification

- `node --test --experimental-strip-types --experimental-test-coverage lib/store-pickup.test.mjs lib/order-fulfillment.test.mjs`: 28/28 passed; 100% lines, 96.97% branches, and 100% functions.
- `npm.cmd run build`: passed and generated both `/orders` and `/orders/[id]` among 81 routes.
- Known gap: no authenticated live fulfillment was created because that would mutate a real order. End-to-end production confirmation requires a designated test order and authorized credentials.
