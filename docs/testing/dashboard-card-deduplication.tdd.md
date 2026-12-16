# Dashboard card deduplication — TDD evidence

## User journey

As an administrator, I want each dashboard metric presented once so that the page is concise and does not repeat the same online/POS totals.

## RED and GREEN

- RED: `node --test lib/dashboard-period.test.mjs lib/date-range-presets.test.mjs`
  - Result: 14 passed, 2 failed because the page still rendered “Sales by Channel” and two payment breakdowns.
- GREEN: `node --test lib/dashboard-period.test.mjs lib/date-range-presets.test.mjs`
  - Result: 16 passed, 0 failed.
- Build: `npm run build`
  - Result: passed; 76 static pages generated.
- Quick-action placement RED: `node --test lib/dashboard-period.test.mjs`
  - Result: 11 passed, 1 failed because Payment Breakdown still appeared before Quick Actions.
- Quick-action placement GREEN: `node --test lib/dashboard-period.test.mjs lib/date-range-presets.test.mjs`
  - Result: 19 passed, 0 failed.
- Full suite: `node --test lib/*.test.mjs tests/*.test.mjs`
  - The dashboard deduplication tests pass. Five unrelated pre-existing assertions remain failing elsewhere in the repository.

## Guarantees

| # | Guarantee | Evidence | Result |
|---|---|---|---|
| 1 | The dashboard renders one compact Payment Breakdown | `dashboard presents payment and channel totals only once` | PASS |
| 2 | The redundant Sales by Channel card is absent | `dashboard keeps quick actions unchanged and follows the requested hierarchy` | PASS |
| 3 | The detailed duplicate payment card is absent | `dashboard presents payment and channel totals only once` | PASS |
| 4 | Revenue Trend and Sales Insights retain their content and use the reclaimed width | dashboard source regression tests and production build | PASS |
| 5 | Payment Breakdown omits the total sales, total orders, and reconciliation summary already represented by the KPI row | `payment breakdown omits totals already shown in the KPI row` | PASS |
| 6 | The sales-report link is visibly styled as a bordered secondary button | `payment report link is styled as a visible secondary button` | PASS |
| 7 | The payment card uses one concise Online/Offline row with inline methods and no repeated progress bars | `payment breakdown stays concise without repeated bars or method rows` | PASS |
| 8 | Quick Actions appear after the KPI row and immediately before Payment Breakdown | `quick actions sit above the concise payment breakdown` | PASS |

## Known gap

Automated browser visual inspection was unavailable because the browser access host could not be reached. Source-layout regression tests and the production build completed successfully.
