# Bank account opening balance default — TDD evidence

## Source and journey

No plan file was supplied. When an administrator opens or resets the Add Bank Account form, Opening balance should start at `0`.

## RED / GREEN

| Stage | Command | Result | Evidence |
|---|---|---|---|
| RED | `node --test lib/bank-accounts.test.mjs` | Expected failure | The form contract failed while `emptyAccountForm.openingAmount` remained empty. |
| GREEN | `node --test lib/bank-accounts.test.mjs` | Passed | 20 passed, 0 failed after setting the default to `0`. |

## Test specification

| # | What is guaranteed | Test | Type | Result |
|---|---|---|---|---|
| 1 | New and reset bank-account forms initialize Opening balance to `0`. | `account form presents people first, then bank details, balance, and note` | Source contract | PASS |

## Coverage and gaps

The bank-account test suite passed. Authenticated browser-level visual validation was not run. Checkpoint commits were not created because the working tree contains unrelated user changes.
