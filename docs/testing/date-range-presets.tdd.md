# Date range presets — TDD evidence

## Source and journeys

No plan file was supplied. The journeys were derived from the request:

- An admin can select All Time, Today, Yesterday, Last 7 Days, Last 30 Days, Single Day, or Custom Range anywhere a preset date filter is offered.
- An admin applying a custom order range triggers one update with both boundaries, so one picker cannot overwrite or race the other.
- Fixed ranges use inclusive calendar-day boundaries, and incomplete user-entered ranges do not trigger a filtered request.

## RED / GREEN report

| Stage | Command | Result | Evidence |
|---|---|---|---|
| RED | `node --test lib/date-range-presets.test.mjs` | FAIL | `ERR_MODULE_NOT_FOUND` for the not-yet-created `lib/date-range-presets.ts` implementation. |
| GREEN | `node --test lib/date-range-presets.test.mjs lib/sales-report-query.test.mjs` | PASS | 10 tests passed, 0 failed. |
| Type check | `npx tsc --noEmit --pretty false` | PARTIAL | No errors in migrated date-filter files. The repository still has unrelated existing errors in analytics, contact requests, POS, chart/resizable UI, and utility files. |

## Test specification

| # | Guaranteed behavior | Test type | Result |
|---|---|---|---|
| 1 | The shared menu contains the seven required labels in the required order. | Unit | PASS |
| 2 | Today, Yesterday, Last 7 Days, and Last 30 Days resolve to inclusive date-only ranges. | Unit | PASS |
| 3 | Single Day uses one applied day and Custom Range requires both applied boundaries. | Unit | PASS |
| 4 | Every audited preset page uses the shared date preset control. | Static integration | PASS |
| 5 | Orders uses one atomic range callback and no longer renders separate start/end controls. | Regression/static integration | PASS |
| 6 | Existing sales-report date boundaries still handle India time, month/year rollover, leap day, and invalid custom ranges. | Unit | PASS |

## Coverage and known gaps

The repository has no configured `test` or coverage script, so a numeric coverage percentage was not available. The pure range resolver and the page adoption/regression contracts are covered. Browser E2E was not run because the task environment did not include a running authenticated application/API session.

No TDD checkpoint commits were created because the worktree already contained unrelated user changes and the user did not request commits. The RED and GREEN evidence is preserved here instead.
