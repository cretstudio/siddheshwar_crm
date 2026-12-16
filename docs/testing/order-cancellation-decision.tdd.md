# Admin order cancellation workflow

## Journey

As an admin, I can open a paginated, searchable cancellation-request queue, review an order, and approve or reject the request with an optional remark so the backend can apply the correct delivery-aware workflow.

## Evidence

| Stage | Command | Result |
|---|---|---|
| RED | `node --test lib\order-cancellation-decision.test.mjs` | Failed with `ERR_MODULE_NOT_FOUND` before the contract helper existed. |
| GREEN | `node --test lib\order-cancellation-decision.test.mjs` | 4 tests passed after adding the payload and endpoint builders. |
| Queue RED | `node --test lib\order-cancellation-requests.test.mjs lib\needs-action-counts.test.mjs` | Failed because the queue contract module/page did not exist and the badge still targeted general Orders. |
| Coverage/regression | `node --test --experimental-test-coverage lib\order-cancellation-requests.test.mjs lib\order-cancellation-decision.test.mjs lib\needs-action-counts.test.mjs lib\sidebar-needs-action-layout.test.mjs lib\order-detail-display.test.mjs lib\order-fulfillment.test.mjs lib\orders-filter-contract.test.mjs` | 57 tests passed; the new queue helper reached 100% lines/functions and 89.74% branches. |
| Build | `npm.cmd run build` | Production build completed successfully, including `/orders/cancellation-requests` and `/orders/[id]`. |

## Guarantees

| What is guaranteed | Test |
|---|---|
| Only `APPROVE` and `REJECT` decisions are accepted. | `lib/order-cancellation-decision.test.mjs` |
| Blank remarks are omitted, non-blank remarks are trimmed, and the 2,000-character maximum is enforced. | `lib/order-cancellation-decision.test.mjs` |
| Order IDs are URL encoded in `/v1/orders/admin/{orderId}/cancellation-decision`. | `lib/order-cancellation-decision.test.mjs` |
| The order detail UI sends a POST with only the constructed payload and exposes both decisions for `CANCELLATION_REQUESTED` orders. | `lib/order-cancellation-decision.test.mjs` source-contract test |
| The queue uses the documented defaults and validates page size, paired dates, search length, and sort direction. | `lib/order-cancellation-requests.test.mjs` |
| Flat and nested response envelopes are normalized without changing request records. | `lib/order-cancellation-requests.test.mjs` |
| The Sales navigation and needs-action badge lead to the cancellation queue, which links each request to order review. | `lib/order-cancellation-requests.test.mjs`, `lib/needs-action-counts.test.mjs` |

## Known repository validation gap

`npx.cmd tsc --noEmit` remains red on unrelated pre-existing errors in analytics, contact requests, POS, chart/resizable components, export utilities, and existing `.ts` import paths. The production build compiles successfully and the type-check reported no cancellation-decision or order-detail error after the new helper import was corrected.
