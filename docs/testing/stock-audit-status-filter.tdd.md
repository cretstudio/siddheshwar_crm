# Stock audit status filter — TDD evidence

## Source and journey

No plan file was supplied. An administrator filtering the stock-audits list should not see Draft as a standalone status choice.

## RED / GREEN

| Stage | Command | Result | Evidence |
|---|---|---|---|
| RED | `node --test lib/stock-audit-display.test.mjs` | Expected failure | The new source-contract test failed because the status dropdown still rendered the Draft option. |
| GREEN | `node --test lib/stock-audit-display.test.mjs` | Passed | 19 passed, 0 failed after removing Draft from the dropdown. |

## Test specification

| # | What is guaranteed | Test | Type | Result |
|---|---|---|---|---|
| 1 | All Status remains available, Draft is absent, and In Progress remains available. | `stock-audit status filter excludes the Draft option` | Source contract | PASS |

## Coverage and gaps

The focused stock-audit suite passed. Authenticated browser-level visual validation was not run. Draft audit data and row actions remain supported; only the filter option changed. Checkpoint commits were not created because the working tree contains unrelated user changes.
