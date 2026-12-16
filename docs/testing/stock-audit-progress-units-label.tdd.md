# Stock audit progress units label — TDD evidence

## Source and journey

No plan file was supplied. An administrator viewing the stock-audits list should see the Progress values identified as units.

## RED / GREEN

| Stage | Command | Result | Evidence |
|---|---|---|---|
| RED | `node --test lib/stock-audit-display.test.mjs` | Expected failure | The updated label contract failed while the badge still rendered “In quantity.” |
| GREEN | `node --test lib/stock-audit-display.test.mjs` | Passed | 19 passed, 0 failed after changing the badge to “Units.” |

## Test specification

| # | What is guaranteed | Test | Type | Result |
|---|---|---|---|---|
| 1 | The Progress header badge reads “Units” and no longer reads “In quantity.” | `audit list labels progress values as units` | Source contract | PASS |

## Coverage and gaps

The focused stock-audit suite passed. Authenticated browser-level visual validation was not run. Checkpoint commits were not created because the working tree contains unrelated user changes.
