# Orders lifecycle and summary — TDD evidence

## Source and user journeys

The acceptance rules were supplied directly for `/orders` and checked against the live backend Swagger contract.

- A COD order in `PLACED` opens an accept/reject review; accepting continues to the shipping-details form.
- An order in `CONFIRMED` opens the shipping-details form directly.
- Creating fulfillment calls `POST /v1/orders/{orderId}/fulfillment` with required `width` and `height`, plus optional `weight`.
- A `PROCESSING` order, or an order with shipment data, no longer shows Create Fulfillment and exposes Shipping Label in the three-dot menu.
- The page shows exactly three KPI cards (all, online, and offline orders), each with an order count and amount.
- The selected date range is sent to both the order-list API and the order-stats API; the list uses the backend's `customRange` filter.
- The date selector sits beside the Orders heading and offers Today, Yesterday, Last 7 days, Last 30 days, and Custom dates; custom date inputs appear only for the custom option.
- The Source badge reads the API's two `salesChannels` values directly: `online` and `offline`.

## RED / GREEN report

| Stage | Command | Result | Evidence |
|---|---|---|---|
| RED | `node --test lib/order-fulfillment.test.mjs lib/orders-summary.test.mjs` | Expected failures | 9 tests ran: 3 passed and 6 failed before the lifecycle and summary changes. |
| GREEN | `node --test --experimental-test-coverage lib/order-sales-channel.test.mjs lib/orders-date-filter.test.mjs lib/orders-summary.test.mjs lib/order-fulfillment.test.mjs` | PASS | 15 tests passed; sales-channel, fulfillment, and date helpers had 100% line, branch, and function coverage. |
| Build | `npm run build` | PASS | Next.js production build compiled and generated all 71 static pages, including `/orders`. |
| Diff hygiene | `git diff --check` | PASS | No whitespace errors. |

## Test specification

| # | What is guaranteed | Test target | Type | Result |
|---|---|---|---|---|
| 1 | COD is detected from either the order payment type or payment rows. | `detects COD from the order and payment rows` | Unit | PASS |
| 2 | COD `PLACED` orders require the accept/reject review. | `placed COD orders require an accept or reject decision` | Unit | PASS |
| 3 | `CONFIRMED` orders can create fulfillment without another decision. | `confirmed orders can create fulfillment without another decision` | Unit | PASS |
| 4 | `PROCESSING` or shipment data removes Create Fulfillment and exposes Shipping Label. | `processing or shipment data removes create and exposes the shipping label` | Unit | PASS |
| 5 | Terminal orders cannot restart fulfillment. | `terminal orders cannot restart fulfillment` | Unit | PASS |
| 6 | The popup uses the real accept, reject, and fulfillment endpoints and the Swagger request shape. | `the popup follows the backend confirmation and fulfillment contracts` | Contract | PASS |
| 7 | Shipping Label appears only in the three-dot menu. | `shipping label is offered only in the three-dot actions menu` | Contract | PASS |
| 8 | There are exactly three KPI cards and each has count plus amount; Total Revenue is removed. | `renders exactly three count-and-amount KPI cards` | Contract | PASS |
| 9 | Start/end dates reach both list and stats requests. | `sends the selected date range to list and stats APIs` | Contract | PASS |
| 10 | A single dialog owns both steps; no separate Accept action can run before it, and step two calls fulfillment instead of Accept again. | `one dialog presents review and shipping as two steps` | Contract | PASS |
| 11 | Today, yesterday, seven-day, and thirty-day presets resolve to inclusive local calendar dates. | `date presets resolve to inclusive API date ranges` | Unit | PASS |
| 12 | The selector and conditional custom inputs render in the page header, not the table filter bar. | `date selector is in the page header and exposes all backend presets` | Contract | PASS |
| 13 | Only the backend response values `online` and `offline` are accepted as sales channels. | `salesChannels accepts only online and offline` | Unit | PASS |
| 14 | The Source badge renders from `salesChannels` without using the derived order-details source. | `source badge renders directly from salesChannels` | Contract | PASS |
| 15 | The two UI sales-channel values map to the API's documented aliases: `online` to `website` and `offline` to `pos`. | `sales channel filter maps the two UI values to backend filter aliases` | Contract | PASS |

## Coverage and known gaps

- `lib/order-fulfillment.ts`: 100% line, branch, and function coverage.
- The full `node --test lib/*.test.mjs` run passed 60 of 62 tests. The two failures are the pre-existing, untracked `orders-channel-toggle.test.mjs` expectations for a default Website toggle and `aria-label="Order channel"`; the current `/orders` page uses a Sales Channel filter pill with an All default and maps its two values to the API's `website`/`pos` filter aliases.
- Repository-wide `npx tsc --noEmit` remains blocked by unrelated existing errors in analytics, contact requests, POS, chart/resizable components, and PDF export. No type error was reported for the changed order fulfillment files, and the production build passed.
- No TDD checkpoint commits were created because the worktree already contained overlapping uncommitted changes in `app/(app)/orders/page.tsx`; committing them would have bundled work outside this task.
# Order-detail parity update

The order detail page now uses the same fulfillment state rules as the order
list. Placed COD orders receive Accept/Reject first, confirmed standard orders
collect package dimensions, and confirmed 2-hour orders start manual
fulfillment with an empty body. Store pickup continues to use its dedicated
Mark as Delivered action.

The order item image resolver now prefers the backend-resolved `variantImage`
and `productImage` URLs before legacy snapshot and nested product-media fields.

Focused verification after this update: 39 tests passed, 0 failed, and the
optimized Next.js production build completed successfully.

## Needs Fulfillment filter update

- Added a persisted `Needs Fulfillment` checkbox to the active Orders filters.
- The filter uses the same `canCreateFulfillment` lifecycle rule as the row action, so the list and available action cannot disagree.
- Filtering runs against all matching API pages before local pagination; CSV export applies the same filter.
- RED: the new helper test failed before `needsOrderFulfillment` was exported.
- GREEN: 40 related fulfillment, sales-channel, CSV, date, and filter-contract tests passed.
- `git diff --check` passed. Repository-wide TypeScript remains blocked by pre-existing errors outside the changed files, and ESLint 10 cannot find a flat `eslint.config.*` in this repository.

