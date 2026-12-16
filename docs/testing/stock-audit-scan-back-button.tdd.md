# Stock audit scan back button — TDD evidence

## Journey

No plan file was supplied. An administrator working in the immersive stock-audit scan page can return to the stock-audits list without opening the hidden sidebar or completing/cancelling the audit.

## RED / GREEN

| Stage | Command | Result | Evidence |
|---|---|---|---|
| RED | `node --test lib/stock-audit-display.test.mjs` | Expected failure | 16 passed, 1 failed because the scan header had no back link. |
| GREEN | `node --test lib/stock-audit-display.test.mjs` | Passed | 17 passed, 0 failed after adding the subtle ghost-style back link. |
| Action-placement RED | `node --test lib/stock-audit-display.test.mjs` | Expected failure | 17 passed, 1 failed while the icon-based Back control remained beside the title. |
| Action-placement GREEN | `node --test lib/stock-audit-display.test.mjs` | Passed | 18 passed, 0 failed after moving and renaming the text-only control. |
| Visibility RED | `node --test lib/stock-audit-display.test.mjs` | Expected failure | 17 passed, 1 failed while Audit List retained ghost styling. |
| Visibility GREEN | `node --test lib/stock-audit-display.test.mjs` | Passed | 18 passed, 0 failed after switching Audit List to an outlined button. |
| Label-and-size RED | `node --test lib/stock-audit-display.test.mjs` | Expected failure | 17 passed, 1 failed while the action still read “Audit List” and used the small size. |
| Label-and-size GREEN | `node --test lib/stock-audit-display.test.mjs` | Passed | 18 passed, 0 failed after renaming the action and matching the adjacent buttons' default size. |
| Final placement RED | `node --test lib/stock-audit-display.test.mjs` | Expected failure | The focused contract failed while the sidebar trigger and separate Return to Audits action were still present. |
| Final placement GREEN | `node --test lib/stock-audit-display.test.mjs` | Passed | 18 passed, 0 failed after replacing both controls with an icon-led Go back action beside the title. |
| Subtitle removal RED | `node --test lib/stock-audit-display.test.mjs` | Expected failure | The clean-header contract failed while “Scan inventory and review audit progress.” remained visible. |
| Subtitle removal GREEN | `node --test lib/stock-audit-display.test.mjs` | Passed | 18 passed, 0 failed after removing the subtitle. |

## Guarantees

| # | Guarantee | Result |
|---|---|---|
| 1 | The immersive scan header links back to `/stock-audits`. | PASS |
| 2 | The visible outlined control reads “Go back” and includes a left-arrow icon. | PASS |
| 3 | The control replaces the sidebar trigger beside the title; no duplicate return action appears beside Cancel Audit. | PASS |
| 4 | The scan header does not display “Scan inventory and review audit progress.” | PASS |

## Coverage and gaps

The focused source-contract suite passed. Authenticated browser-level visual validation remains a follow-up gap. Checkpoint commits were not created because the touched files already contain unrelated uncommitted user work.
