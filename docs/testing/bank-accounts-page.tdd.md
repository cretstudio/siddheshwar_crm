# Bank Accounts Page TDD Evidence

## Source and journeys

The journeys were derived from the live bank-account OpenAPI contract and the request to create the first accounts page.

- An authorized administrator can list full bank-account records with status, sort, and pagination controls.
- Bank Accounts appears as its own permission-gated top-level sidebar parent immediately after Customers rather than as an Administration child.
- An administrator sees only actions granted by the corresponding bank-account permission.
- An authorized administrator can create an account without losing leading zeroes or accepting an invalid opening balance.
- An authorized administrator can update mutable account metadata without sending immutable balance fields.
- An authorized administrator can soft-delete an account after confirmation.
- An authorized administrator can transfer funds between active accounts with a stable idempotency key.
- Transfer starts from an individual account action menu and keeps that row preselected as the source.
- Transfer is also available from the page header, where both source and destination remain selectable.
- Account numbers are masked in the management table and deletion confirmation.
- The management table stays concise by omitting opening balance, credits, debits, and status columns.
- An authorized administrator can open a dedicated full-page account book from an account action and return to the list.
- Account row actions are grouped in operational order: Account Book, fund actions, then management actions, with permission-aware dividers.
- Ledger readers can filter and page through account transactions with balance and lifetime summary context.
- Ledger readers see transaction amounts separated into Credit and Debit columns with API-summary totals for faster reconciliation.
- Transaction creators can add funds from a focused CREDIT popup with every documented optional field and a retry-safe idempotency key.
- Transfer-authorized administrators can move funds from the current account through a focused popup with its source locked.
- Transaction creators have an Add Fund shortcut in every account action menu that opens a focused CREDIT popup without leaving the list.

## Test specification

| # | What is guaranteed | Test or command | Type | Result | Evidence |
|---|---|---|---|---|---|
| 1 | FULL list requests use the documented status, pagination, and sort query | `lib/bank-accounts.test.mjs` | Unit | PASS | Exact query-string assertion |
| 2 | Account numbers are masked and balances are formatted as INR | `lib/bank-accounts.test.mjs` | Unit | PASS | Empty, short, normal, zero, and invalid values covered |
| 3 | Opening and transfer amounts follow the backend decimal rules | `lib/bank-accounts.test.mjs` | Unit | PASS | Zero, positive, negative, and excess-decimal cases covered |
| 4 | Navigation, API routes, permissions, dropdown mode, and idempotency wiring remain present | `lib/bank-accounts.test.mjs` | Contract | PASS | Source contract assertions |
| 5 | The new route is included in the production Next.js build | `npm.cmd run build` | Integration | PASS | Build compiled and generated `/bank-accounts` |
| 6 | Transfer is available globally and inside every account action menu | `lib/bank-accounts.test.mjs` | Contract | PASS | Header action, row action, source preselection, and conditional source locking are asserted |
| 7 | The account table excludes opening, credit, debit, and status columns | `lib/bank-accounts.test.mjs` | Contract | PASS | Assertions are scoped to the table header so forms and filters retain needed fields |
| 8 | Account-book history queries preserve pagination, direction, sorting, and optional date filters | `lib/bank-accounts.test.mjs` | Unit | PASS | Exact query-string assertion |
| 9 | Manual CREDIT and DEBIT payloads trim supplied optional fields and omit blank ones | `lib/bank-accounts.test.mjs` | Unit | PASS | Full and minimal payload combinations asserted |
| 10 | The account action links to a dedicated full-page account book where history and popup fund actions are independently permission gated | `lib/bank-accounts.test.mjs` | Contract | PASS | Nested route, back navigation, permissions, summary, Credit/Debit ledger columns and totals, empty state, Add Fund popup, locked-source Transfer Fund popup, payload, and idempotency assertions |
| 11 | Add Fund is permission gated per account and opens an idempotent CREDIT popup | `lib/bank-accounts.test.mjs` | Contract | PASS | Row action, popup, forced CREDIT payload, idempotency header, and account-book URL isolation asserted |
| 12 | Bank Accounts is a direct top-level sidebar module immediately after Customers | `lib/bank-accounts.test.mjs` | Contract | PASS | Standalone group shape, route, permission, exact placement after Customers, and absence from Administration asserted |
| 13 | Row actions render Account Book first, then Add/Transfer Funds, then Edit/Delete with clean dividers | `lib/bank-accounts.test.mjs` | Contract | PASS | Exact action order and permission-aware separator conditions asserted |
| 14 | Account form shows people, bank details, balance, and an optional Note without amount helper copy | `lib/bank-accounts.test.mjs` | Contract | PASS | Exact labels and order, Note textarea binding, and both removed helper messages asserted |
| 15 | Accounts table shows Name first and omits Account holder | `lib/bank-accounts.test.mjs` | Contract | PASS | Exact Name-to-Account column order, single handler-name value, and absence of owner-name output asserted |
| 16 | Account Book supports preset ranges, Single Date, and Custom Range | `lib/bank-accounts.test.mjs` | Unit + contract | PASS | All requested labels, conditional inputs, inclusive ranges, and April–March financial years asserted |
| 17 | Account Book date controls fill the desktop filter row without empty reserved columns | `lib/bank-accounts.test.mjs` | Layout contract | PASS | Presets use 3 columns, Single Date 4, and Custom Range 5 |
| 18 | Account Book opens directly with its page title and no Finance subtitle row | `lib/bank-accounts.test.mjs` | Layout contract | PASS | The Finance label and Landmark subtitle markup are absent |

## RED and GREEN evidence

- RED: `node --test lib/bank-accounts.test.mjs` failed with `ERR_MODULE_NOT_FOUND` for the intentionally missing `lib/bank-accounts.ts` implementation.
- GREEN: the same command passed all 5 tests after implementation.
- Row-transfer RED: the focused test failed while transfer still lived in the page header and `openTransfer` accepted no account.
- Row-transfer GREEN: the focused suite passed all 6 tests after moving transfer into the row action menu and preselecting its source.
- Global-transfer RED: the focused test failed while only the row action existed and `openTransfer` required an account.
- Global-transfer GREEN: the focused suite passed after restoring the header action and making source locking conditional.
- Table-simplification RED: the focused test found all four unwanted columns in the table header.
- Table-simplification GREEN: the focused suite passed all 7 tests after removing those headers, cells, and obsolete status badge import.
- Account-book RED: `node --test lib/bank-accounts.test.mjs` failed because the new transaction query and payload helpers did not yet exist.
- Account-book GREEN: the focused suite passed all 10 tests after adding ledger history, permission-gated manual entries, filters, pagination, summaries, and retry-safe submission.
- Full-page RED: the focused suite failed because `app/(app)/bank-accounts/[id]/account-book/page.tsx` did not exist.
- Full-page GREEN: the same suite passed after moving the ledger and manual-entry form to the nested route, linking the row action to it, and removing the dialog implementation.
- Add-Fund RED: the focused suite failed because the account action did not expose an Add Fund shortcut or credit-entry query mode.
- Add-Fund GREEN: the same suite passed all 11 tests after adding the permission-gated action and focused CREDIT entry state.
- Add-Fund-popup RED: the focused suite failed while Add Fund still navigated to Account Book and no popup submit flow existed.
- Add-Fund-popup GREEN: the same suite passed after moving Add Fund into a list-page dialog with a stable idempotency key, CREDIT-only payload, and post-success balance refresh.
- Account-book-actions RED: the focused suite failed while the account book still contained the embedded manual-entry card and had no transfer permission or popup actions.
- Account-book-actions GREEN: the same suite passed all 11 tests after removing the embedded card and adding permission-gated Add Fund and Transfer Fund buttons with focused dialogs.
- Ledger-columns RED: the focused suite failed while the transaction table still rendered one combined Amount column.
- Ledger-columns GREEN: the same suite passed all 11 tests after separating Credit and Debit values and updating loading, error, and empty rows to span six columns.
- Ledger-totals RED: the focused suite failed while the split Credit and Debit columns had no aligned total row.
- Ledger-totals GREEN: the same suite passed all 11 tests after adding a table footer backed by the API summary's total credit and debit values.
- Sidebar-parent RED: the focused suite failed while Bank Accounts remained nested after Administration began.
- Sidebar-parent GREEN: the focused suite passed all 12 tests after promoting Bank Accounts to a standalone permission-gated group before Administration.
- Sidebar-order RED: the focused suite failed while Marketing was still the next navigation group after Customers.
- Sidebar-order GREEN: the focused suite passed after moving the intact Bank Accounts group directly after Customers.
- Action-grouping RED: the focused suite failed while Add Fund appeared before Account Book and no separators existed.
- Action-grouping GREEN: the focused suite passed all 13 bank-account tests after ordering book, funds, and management groups with conditional dividers.
- Account-form RED: the focused suite failed while the dialog still used Handler name and placed bank details before the people fields.
- Account-form GREEN: the focused suite passed all 14 bank-account tests after relabeling and reordering the fields and removing the leading-zero helper.
- Account-note RED: the focused suite failed while Note was absent and the opening-balance amount guidance remained visible.
- Account-note GREEN: the focused suite passed all 14 bank-account tests after adding the final Note textarea and removing the amount guidance.
- Account-table-name RED: the focused suite failed while Account preceded Name and Account holder was still rendered in the list.
- Account-table-name GREEN: the focused suite passed all 15 bank-account tests after moving Name to the first column and removing Account holder from list rows.
- Account-book-date RED: the focused suite failed because no preset range utility or date selector existed.
- Account-book-date GREEN: the focused suite passed all 17 bank-account tests after adding the requested presets, Single Date, Custom Range, and financial-year calculations.
- Date-filter-layout RED: the focused suite failed while every mode reserved five desktop columns, leaving a visible gap in Single Date mode.
- Date-filter-layout GREEN: the focused suite passed all 18 bank-account tests after making the desktop column count match the visible controls.
- Finance-subtitle RED: the focused account-book contract test failed while the Landmark and Finance subtitle row was still rendered above the page title.
- Finance-subtitle GREEN: the same focused test passed after removing that row and its unused icon import.
- Payment-source-label RED: the focused Add Fund contract test failed while both dialogs still labeled `counterpartyName` as Counterparty.
- Payment-source-label GREEN: all 18 bank-account tests passed after both Add Fund dialogs displayed Payment source while preserving the API field name.
- Coverage: `node --test --experimental-test-coverage lib/bank-accounts.test.mjs` passed with 100% line, branch, and function coverage for `lib/bank-accounts.ts`.

## Additional verification and known gaps

- `git diff --check` passes.
- `npm.cmd run build` passes and includes `/bank-accounts` after the account-book addition.
- The repository has no ESLint flat configuration, so direct ESLint validation exits before linting source files.
- The full `node --test` suite continues to have three unrelated pre-existing source-contract failures in admin-phone and date-range tests; all new bank-account tests pass within that run.
- `npx.cmd tsc --noEmit` reports existing errors in analytics, contact requests, dashboard, POS, shared chart/resizable components, export utilities, and `.ts` extension imports. It reports no bank-account errors.
- Browser QA was attempted against the working local route, but the browser automation host was unavailable. Visual regression status is therefore inconclusive.
- No TDD checkpoint commits were created because `.git` is read-only in the current workspace permission profile.
