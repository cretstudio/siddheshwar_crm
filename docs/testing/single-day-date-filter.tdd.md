# Single-day date filter — TDD evidence

## User journey

An administrator can choose **Single day** from any date-range preset dropdown, pick one calendar date, and load data for that day without manually entering a start and end date.

## RED / GREEN evidence

| Guarantee | Test | Type | Result |
|---|---|---|---|
| The shared calendar returns one selected date as both boundaries | `lib/single-day-date-filter.test.mjs` | Source contract | PASS |
| Orders, Returns, Dashboard, and Sales expose Single day | `lib/single-day-date-filter.test.mjs` | Integration contract | PASS |
| Orders includes Single day alongside all existing presets | `lib/orders-date-filter.test.mjs` | Source contract | PASS |
| Single-day API requests reuse each screen's custom-range contract | `lib/single-day-date-filter.test.mjs` | Integration contract | PASS |

- RED: `node --test lib/orders-date-filter.test.mjs lib/single-day-date-filter.test.mjs` failed 5/5 before implementation.
- GREEN: the same command passed 5/5 after implementation.
- Production: `npm.cmd run build` completed successfully.

## Coverage and known gaps

The repository has no configured coverage command. The focused Node tests cover the shared selection contract and all four preset dropdown integrations. Repository-wide TypeScript checking continues to report only pre-existing errors outside the changed date-filter files.
