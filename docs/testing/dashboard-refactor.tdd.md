# Admin dashboard refactor — TDD evidence

## Journeys

- As an admin, changing the global date filter updates period sales metrics using one Asia/Kolkata range and compares supported sales KPIs with an equal-length previous period.
- As an admin, I can distinguish selected-period performance from product-level inventory, all-time order status totals, live review queues, and latest activity.
- As an admin, I can verify online and offline payment methods independently and reconcile both channels with total revenue.
- As an admin, I retain the exact six Quick Action cards and their established order, styling, and destinations.

## RED / GREEN

| Stage | Command | Result | Evidence |
|---|---|---|---|
| RED | `node --test lib/dashboard-period.test.mjs` | FAIL | `ERR_MODULE_NOT_FOUND` for the not-yet-created `lib/dashboard-period.ts`. |
| Top payment RED | `node --test lib/dashboard-period.test.mjs` | FAIL | The compact payment breakdown was absent between the KPI row and Quick Actions. |
| Channel contract RED | `node --test lib/dashboard-period.test.mjs` | FAIL | The shared helper did not yet export `normalizePaymentChannelBreakdown` for the new online/offline payload. |
| GREEN | `node --test lib/dashboard-period.test.mjs lib/date-range-presets.test.mjs lib/sales-report-query.test.mjs` | PASS | 20 tests passed, 0 failed. |
| Build | `npm run build` | PASS | Next.js compiled successfully and generated all 76 pages after the channel-payment update. |
| Type check | `npx tsc --noEmit --pretty false` | PARTIAL | The dashboard-specific error was fixed. Existing unrelated errors remain in analytics, contact requests, POS, shared chart/resizable components, and utility imports. |

## Guarantees

| What is guaranteed | Test type | Result |
|---|---|---|
| Previous ranges have the same inclusive number of calendar days, including month boundaries. | Unit | PASS |
| KPI comparisons handle positive, negative, neutral, and zero-baseline cases without fabricating a percentage. | Unit | PASS |
| Payment percentages are derived from displayed revenue rows and totals expose reconciliation state. | Unit | PASS |
| Online and offline methods reconcile independently, and both channel totals reconcile with report revenue. | Unit | PASS |
| Dashboard period requests use exact custom dates and the shared Asia/Kolkata report day. | Static integration | PASS |
| Revenue Trend, Sales by Channel, actionable request counts, latest activity label, and requested removals are present. | Static integration | PASS |
| All six Quick Action labels remain exactly once in their original order. | Static integration | PASS |
| A compact two-column Online/Offline payment breakdown appears between KPIs and Quick Actions without fixed minimum-height tiles. | Static integration | PASS |
| The responsive revenue chart has explicit minimum bounds to prevent negative-size blank space during measurement. | Static integration | PASS |
| Pending returns use the server-side filtered total; deferred items 3/4/5 are not presented as guaranteed. | Static integration | PASS |

## Coverage and visual QA

The project has no configured coverage script, so a numeric coverage percentage is unavailable. Browser automation could not attach to the available browser host, and access to the alternate dashboard review browser was not approved. Visual regression is therefore **inconclusive**; production compilation verifies renderability but not screenshot parity.

Backend contract gaps are documented in `docs/dashboard-api-requirements.md` rather than covered with mock or fallback values.
