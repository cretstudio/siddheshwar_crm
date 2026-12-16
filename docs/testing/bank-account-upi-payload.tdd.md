# Bank account UPI payload — TDD evidence

## Source and journey

No plan file was supplied. When an administrator adds or edits a bank account, the entered UPI ID must be serialized using the backend key `upi_Id`.

## RED / GREEN

| Stage | Command | Result | Evidence |
|---|---|---|---|
| RED | `node --test lib/bank-accounts.test.mjs` | Expected failure | The form contract failed because create requests still spread the internal `upiId` key into the POST body. |
| GREEN | `node --test lib/bank-accounts.test.mjs` | Passed | 20 passed, 0 failed after remapping the create payload to `upi_Id`. |
| Edit RED | `node --test lib/bank-accounts.test.mjs` | Expected failure | The form contract failed because changed UPI values still used `upiId` in PATCH bodies. |
| Edit GREEN | `node --test lib/bank-accounts.test.mjs` | Passed | 20 passed, 0 failed after remapping the edit payload to `upi_Id`. |

## Test specification

| # | What is guaranteed | Test | Type | Result |
|---|---|---|---|---|
| 1 | Create and edit bodies send `upi_Id`; neither directly sends a `body.upiId` property. | `account form presents people first, then bank details, balance, and note` | Source contract | PASS |

## Coverage and gaps

The bank-account test suite passed. No live API request was sent. Checkpoint commits were not created because the working tree contains unrelated user changes.
