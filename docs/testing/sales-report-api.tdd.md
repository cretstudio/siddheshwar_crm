# Sales report API alignment — TDD evidence

Source: requirements supplied in the conversation for `GET /v1/reports/sales`.

## User journey

As an admin, I can request preset or custom sales periods and see the API's current summary, trend, source, payment, product, and category data without the frontend changing its meaning.

## Evidence

| Guarantee | Test or command | Type | Result |
|---|---|---|---|
| “Today” uses the Asia/Kolkata calendar date | `node --test lib/sales-report-query.test.mjs` | Unit | PASS |
| “Yesterday” crosses month, year, and leap-day boundaries correctly | `node --test lib/sales-report-query.test.mjs` | Unit | PASS |
| Presets omit custom dates | `node --test lib/sales-report-query.test.mjs` | Unit | PASS |
| Custom ranges accept future dates and at most 366 inclusive days | `node --test lib/sales-report-query.test.mjs` | Unit | PASS |
| Missing, impossible, reversed, and pre-1970 dates are rejected | `node --test lib/sales-report-query.test.mjs` | Unit | PASS |
| The updated `/reports/sales` route compiles in production | `npm.cmd run build` | Integration/build | PASS |

RED was captured before implementation: the initial unit target failed because `lib/sales-report-query.ts` did not exist, and the later Yesterday test failed because `previousReportDate` was not yet exported. All five tests passed after implementation.

## Coverage and known gaps

The repository has no configured coverage command or component-test runner. The pure query helper is exercised across its success and validation branches. Browser QA was inconclusive because no browser automation provider was available. A standalone TypeScript check still reports pre-existing errors in unrelated analytics, contact request, POS, chart, resizable, and export files; it reports no error in the sales report files.
