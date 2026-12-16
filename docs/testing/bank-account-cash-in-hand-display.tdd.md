# Cash in Hand account display — TDD evidence

## Source and journey

No plan file was supplied. An administrator viewing Bank Accounts should not see bank-specific details for a Cash in Hand entry; its Account cell should display `-`.

## RED / GREEN

| Stage | Command | Result | Evidence |
|---|---|---|---|
| RED | `node --test lib/bank-accounts.test.mjs` | Expected failure | The suite failed at module loading because the new Cash in Hand classifier had not been implemented. |
| GREEN | `node --test lib/bank-accounts.test.mjs` | Passed | 22 passed, 0 failed after adding the classifier and conditional Account-cell display. |

## Test specification

| # | What is guaranteed | Test | Type | Result |
|---|---|---|---|---|
| 1 | Exact Cash in Hand labels are detected case-insensitively across the account's name fields without matching ordinary accounts. | `identifies Cash in Hand accounts without matching ordinary bank accounts` | Unit | PASS |
| 2 | Cash in Hand renders `-` in the Account cell while ordinary accounts retain masked account details. | `account table replaces Cash in Hand bank details with a dash` | Source contract | PASS |

## Coverage and gaps

The bank-account suite passed. Authenticated browser-level visual validation was not run. Balance, status, and account actions were intentionally unchanged. Checkpoint commits were not created because the working tree contains unrelated user changes.
