# Store pickup fulfillment — TDD evidence

## Contract

- `fulfillmentMethod: STORE_PICKUP` is the authoritative pickup signal.
- Store pickup exposes one Create Fulfillment action in the order list and order detail page; there is no separate Mark as Delivered action.
- Accepting a placed COD pickup first calls the admin accept endpoint and then calls `POST /v1/orders/admin/{id}/mark-delivered` with no body.
- An already-confirmed pickup skips the accept request and directly calls the mark-delivered endpoint.
- If acceptance fails, mark-delivered is not attempted.
- Store pickup never opens Delhivery fulfillment or package dimensions.
- Pickup identity remains visible as an icon in the order list and a Store Pickup badge in order details.

## RED

Command:

```powershell
node --test lib/store-pickup.test.mjs lib/order-fulfillment.test.mjs
```

The run failed because store pickup was blocked from Create Fulfillment and there was no shared accept-then-deliver orchestration.

## GREEN

The same command completed with 20 passed and 0 failed. It verifies pickup normalization, sequential API orchestration, failure short-circuiting, action eligibility, list/detail wiring, and the Delhivery exclusion.

Production verification:

```powershell
npm.cmd run build
```

The optimized Next.js build completed successfully.

## Known gap

The authenticated backend mutation was not executed from this local test environment. Runtime errors returned by either endpoint are surfaced in a destructive toast. If acceptance succeeds but delivery fails, the refreshed confirmed order remains eligible to retry Create Fulfillment without repeating the accept request.
