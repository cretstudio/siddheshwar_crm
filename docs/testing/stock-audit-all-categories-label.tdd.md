# Stock audit “All categories” label — TDD evidence

## Source and journey

No plan file was supplied. An administrator creating a stock audit should see “All categories” for the all-scope selector action and selected state.

## RED / GREEN

| Stage | Command | Result | Evidence |
|---|---|---|---|
| RED | `node --test lib/stock-audit-new.test.mjs` | Expected failure | The label contract failed while both visible states still used “All subcategories.” |
| GREEN | `node --test lib/stock-audit-new.test.mjs` | Passed | 1 passed, 0 failed after renaming both states to “All categories.” |

## Test specification

| # | What is guaranteed | Test | Type | Result |
|---|---|---|---|---|
| 1 | The New Stock Audit source contains “All categories” and no longer contains “All subcategories.” | `all-scope category selector is labelled All categories` | Source contract | PASS |

## Coverage and gaps

The focused source-contract test passed. The selector behavior was not changed. Authenticated browser-level visual validation was not run. Checkpoint commits were not created because the working tree contains unrelated user changes.
