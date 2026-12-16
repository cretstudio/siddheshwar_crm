# Expenses Module TDD Evidence

## Source and user journeys

No plan file was supplied. The journeys were derived from the requested two-child Expenses module, the existing bank-account implementation, the supplied manual bank-transaction contract, the Counterparties contract, and the Transaction Categories contract.

1. An administrator with `expense-create` or `bank-account-transaction-create` can create a DEBIT expense against a selected bank account with an optional saved or custom receiver.
2. The optional transaction category, reference number, and description are omitted when blank.
3. Transaction creation sends one stable idempotency key so duplicate submissions cannot create duplicate ledger entries.
4. An authorized administrator can list, create, rename, activate/deactivate, and soft-delete EXPENSE records through the Transaction Categories API.
5. Expenses appears as a parent navigation module with Expenses and Expense Categories child pages.

## RED and GREEN evidence

- RED: `node --test lib/expenses.test.mjs` executed and failed with `ERR_MODULE_NOT_FOUND` for the intentionally missing `lib/expenses.ts` implementation.
- GREEN: the same focused command passed all 6 tests after the expense helpers, routes, navigation, and two pages were implemented.
- Inline-payee RED: the focused suite failed when the expense dialog could only select an existing or one-time payee and did not expose the Counterparties create operation.
- Inline-payee GREEN: all 6 tests passed after adding a nested Create Payee dialog that posts the documented optional bank fields, selects the created counterparty, and returns to the expense form.
- Counterparties endpoint RED: the focused suite failed while category requests still targeted the unsupported `/v1/admin/expense-categories` route and sent undocumented `view` and `status` query parameters.
- Counterparties endpoint GREEN: all 6 tests passed after the category page moved to `/v1/admin/counterparties`, used only `page`, `limit`, `keyword`, and `sort`, and the expense form consolidated its category/payee options into one Counterparties GET.
- Transaction Categories RED: the focused suite failed because the new `buildTransactionCategoriesQuery` export and `/v1/admin/transaction-categories` route were not implemented.
- Transaction Categories GREEN: all 6 tests passed after category CRUD moved to the dedicated endpoint, creates sent `type: "EXPENSE"`, selectors loaded all full-mode pages and filtered active EXPENSE rows, and Counterparties returned to payee-only use.
- Bank-debit expense RED: the focused suite failed while the payload still carried unsupported expense fields and the page still referenced invented `/v1/admin/expenses` summary/create/reversal routes.
- Bank-debit expense GREEN: all 4 focused tests passed after create moved to the selected account's transaction endpoint with forced DEBIT, category ID, exclusive counterparty selection, and idempotency; unsupported global and reversal calls were removed.
- Add Transaction RED: 2 of 4 focused tests failed while direction was still forced to DEBIT, category was required, and lookup requests did not use the documented dropdown modes.
- Add Transaction GREEN: all 4 focused tests passed after adding CREDIT/DEBIT selection, optional category handling, saved/custom counterparty exclusivity, documented dropdown requests, duplicate-submit protection, and a post-save account-history refresh.
- Counterparty dropdown RED: the focused suite failed at import because the supported-query builder and response mapper did not exist; the page was still sending rejected `mode=DROPDOWN` to Counterparties.
- Counterparty dropdown GREEN: all 5 focused tests passed after switching Counterparties to `page`, `limit`, and `sort`, mapping active API `{ id, name }` records, following `hasNextPage`, retaining Custom, and adding independent loading/error/empty states. Bank Accounts and Transaction Categories retain their documented modes.
- Debit-only dialog RED: 2 of 5 focused tests failed while the direction selector was visible, Receiver was mandatory and labelled Counterparty, and Category displayed an optional suffix.
- Debit-only dialog GREEN: all 5 focused tests passed after enforcing DEBIT in the payload builder, hiding direction, making Receiver optional except for an explicitly selected Custom receiver, and simplifying the labels.
- All-banks history RED: the focused suite failed because the cross-account merge helper and default All banks/date-range wiring did not exist.
- All-banks history GREEN: all 6 focused tests passed after making All banks the default, reusing Account Book date presets, sending `fromDate`/`toDate` to every account history request, following each account's pagination, and merging labelled transactions newest-first.
- Table-pagination RED: the focused suite failed because no pagination helper or visible record/page controls existed for the merged results.
- Table-pagination GREEN: all 7 focused tests passed after adding clamped client-side pagination, record ranges, 10/20/50/100 page sizes, previous/next controls, and filter-driven page resets.
- Coverage: `node --test --experimental-test-coverage lib/expenses.test.mjs` passed with 100% line coverage, 81.25% branch coverage, and 100% function coverage for `lib/expenses.ts`.

## Test specification

| # | What is guaranteed | Test or command | Type | Result | Evidence |
|---|---|---|---|---|---|
| 1 | Category management uses the documented Transaction Categories list parameters | `lib/expenses.test.mjs` | Unit | PASS | Exact `mode`, `page`, `limit`, `search`, and `sort` query asserted |
| 2 | Expense payloads always send DEBIT, trim values, omit blank optional fields, and allow no receiver, a saved receiver ID, or a custom receiver name | `lib/expenses.test.mjs` | Unit | PASS | All receiver shapes and optional category behavior asserted |
| 3 | Expense amounts are positive with at most two decimal places and render as INR | `lib/expenses.test.mjs` | Unit | PASS | Boundary and formatting assertions |
| 4 | Navigation, routes, permissions, idempotency, account-scoped transaction creation, and category actions remain wired without invented expense endpoints | `lib/expenses.test.mjs` | Contract | PASS | Source-level integration assertions |
| 5 | Both application routes compile into the production application | `npm.cmd run build` | Integration | PASS | Build generated `/expenses` and `/expenses/categories` among 81 routes |
| 6 | Counterparties never receive `mode`, all pages are followed, invalid/inactive rows are excluded, and Custom remains available | `lib/expenses.test.mjs` | Unit/contract | PASS | Exact query, response mapping, pagination loop, and UI states asserted |
| 7 | All banks is the default history scope; account results are labelled, fully paginated, date-filtered, and sorted newest-first | `lib/expenses.test.mjs` | Unit/contract | PASS | Merge order, account attribution, default filter, date presets, and query construction asserted |
| 8 | Merged transaction results expose bounded table pages, record ranges, page-size selection, and previous/next navigation | `lib/expenses.test.mjs` | Unit/contract | PASS | Middle, out-of-range, and empty pagination states asserted |

## Verification and known gaps

- `npm.cmd run build` passed.
- `git diff --check` passed; line-ending warnings are limited to pre-existing modified lead-source/order files.
- `npx.cmd tsc --noEmit --pretty false` reports existing errors in analytics, contact requests, dashboard, POS, shared chart/resizable components, export utilities, and legacy `.ts` imports. It reports no error in the expense implementation.
- Browser QA was attempted against the local dashboard, but the browser automation host was unavailable. Visual validation is therefore inconclusive.
- Category management uses full Transaction Category records; the Add Transaction form uses the documented dropdown mode and API-provided IDs.
- No global summary/history API was supplied. The All banks view therefore aggregates the existing per-account history endpoints in the frontend. The default Last 7 Days range bounds this fan-out, and duplicate/stale request guards prevent repeated identical loads or old responses replacing newer filters.
- The supplied PATCH description is partial but does not explicitly enumerate `isActive`; the existing status switch sends `{ isActive }` to the documented PATCH-by-ID endpoint.
- TDD checkpoint commits were not created because the working tree already contained unrelated uncommitted lead-source/order work; the RED/GREEN evidence is preserved here instead.
