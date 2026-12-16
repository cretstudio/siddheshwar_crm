# Dashboard payment breakdown — TDD evidence

## Journey

As an admin, I can see paid revenue grouped by payment method near the middle of the dashboard, and the section refreshes from the Sales Report API whenever I change the dashboard date range.

## RED / GREEN

| Stage | Command | Result | Evidence |
|---|---|---|---|
| RED | `node --test lib/date-range-presets.test.mjs lib/sales-report-query.test.mjs` | FAIL | The test imported the not-yet-created `resolveSalesReportPreset` export and failed with `SyntaxError: ... does not provide an export named 'resolveSalesReportPreset'`. |
| GREEN | `node --test lib/date-range-presets.test.mjs lib/sales-report-query.test.mjs` | PASS | 12 tests passed, 0 failed. |
| Type check | `npx tsc --noEmit --pretty false` | PARTIAL | No errors were reported in Dashboard, Sales Reports, or the shared date/query helpers. Existing unrelated repository errors remain. |

## Guarantees

| Guarantee | Test type | Result |
|---|---|---|
| All Time and Today use preset report filters; Yesterday, rolling periods, Single Day, and Custom Range use resolved custom dates. | Unit | PASS |
| Dashboard imports the shared resolver, requests `/v1/reports/sales`, and renders Payment Method Breakdown. | Static integration | PASS |
| The Sales Reports page uses the same shared preset resolution as Dashboard. | Unit/static integration | PASS |
| Existing sales-report date validation and India-date boundary tests remain green. | Unit | PASS |

## Visual QA and known gaps

The card follows the dashboard contract: thin border, compact 20px content padding, amber semantic bars, responsive one/two/three-column layout, and independent loading, empty, error, and retry states. Browser QA is **INCONCLUSIVE** because access to the open Chrome session was not approved; no visual baseline comparison or authenticated interaction test was completed.

The project has no configured coverage command, so no numeric coverage percentage is available. No checkpoint commits were created because the worktree contains unrelated user changes and the user did not request commits.
