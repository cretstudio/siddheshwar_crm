# Lead-source workflow TDD evidence

## Catalog migration (2026-11-18)

The live API replaced employee attribution with an authoritative lead-source catalog. The frontend now loads `/v1/admin/lead-sources?view=dropdown`, submits one or more required `leadSourceIds`, manages custom sources on `/lead-sources`, and retains legacy order-display compatibility without exposing admin selection.

| Stage | Command | Result |
| --- | --- | --- |
| RED | `node --test lib/lead-source.test.mjs lib/order-edit-actions.test.mjs lib/lead-source-ui.test.mjs` | 8 intended failures covering the missing catalog normalizer, new create/update payloads, catalog page, and order response shape. |
| GREEN | Same targeted command | 20 passed, 0 failed. |
| Build | `npm.cmd run build` | Production build passed and generated `/lead-sources`, `/offlinesale`, and `/orders/[id]`. |

New guarantees:

1. New POS and in-store orders always send one or more unique catalog `leadSourceIds`.
2. Source selection is a searchable checkbox multi-select; no admin list is loaded or submitted.
3. Order edits use `UPDATE_LEAD_SOURCE` with `leadSourceIds`, while legacy single-source and allocation shapes remain displayable.
4. Admin and Super Admin users can create custom sources, list them, activate/deactivate them, and soft-delete them. SYSTEM sources are protected in the UI.
5. Selector requests use `view=dropdown&limit=100` and continue through every reported page; the management list uses `view=full` so inactive custom sources remain actionable.
6. Lead Sources is a dedicated navigation module; the list intentionally exposes only source name and actions, and its Create Source button opens an in-page dialog.

## Source and user journeys

No plan file was supplied. The journeys were derived from the requested workflow and the published POS OpenAPI contract:

1. A POS or in-store operator can select one or more active catalog sources; POS uses equal inline rows for Representative/Source and Name/Mobile, followed by full-width Email, while in-store retains the optional note.
2. An authorized admin can replace, clear, or update the note for a POS or in-store order's current lead-source attribution from order details.
3. An authenticated admin can review their own current attribution history using Asia/Kolkata dates, stable sorting, summary totals, and server pagination.

## RED / GREEN evidence

| Stage | Commit | Command | Result |
| --- | --- | --- | --- |
| RED | `14cf3fb` | `node --test lib/lead-source.test.mjs lib/lead-source-ui.test.mjs lib/order-edit-actions.test.mjs` | 9 intended failures: missing helper/page/navigation/POS payload and missing `UPDATE_LEAD_SOURCE` support. |
| GREEN | `2ea88a0` | Same targeted command | 21 passed, 0 failed. |
| Regression | `2ea88a0` | `node --test lib/lead-source.test.mjs lib/lead-source-ui.test.mjs lib/order-edit-actions.test.mjs lib/offline-sale-storage.test.mjs lib/upi-payment.test.mjs lib/order-detail-routing.test.mjs` | 39 passed, 0 failed. |
| Build | `2ea88a0` | `npm.cmd run build` | Production build passed; `/lead-sources`, `/offlinesale`, and `/orders/[id]` were generated. |
| Route smoke | `2ea88a0` | `curl.exe -I http://localhost:3001/lead-sources` and `/offlinesale` | Both returned HTTP 200 from the local Next.js server. |
| In-store RED | `85f818e` | `node --test --test-reporter=dot lib/lead-source-ui.test.mjs` | 1 intended failure: in-store order details did not use the POS attribution action contract. |
| In-store GREEN | `deb8f3c` | `node --test --test-reporter=dot lib/lead-source.test.mjs lib/lead-source-ui.test.mjs lib/order-edit-actions.test.mjs` | 21 passed, 0 failed. |
| Final build | `deb8f3c` | `npm.cmd run build` | Production build passed after allowing access to the configured Google font. |
| POS removal RED | `f5496c6` | `node --test --test-reporter=dot lib/lead-source-ui.test.mjs` | 1 intended failure: POS still rendered and submitted lead-source attribution. |
| POS removal GREEN | `694985e` | `node --test --test-reporter=dot lib/lead-source-ui.test.mjs lib/lead-source.test.mjs lib/order-edit-actions.test.mjs lib/offline-sale-storage.test.mjs lib/upi-payment.test.mjs` | 38 passed, 0 failed; production build also passed. |
| POS restore RED | `1e607a7` | `node --test --test-reporter=dot lib/lead-source-ui.test.mjs` | 1 intended failure: corrected requirement expected the POS input and its "Source" label. |
| POS restore GREEN | `859790f` | `node --test --test-reporter=dot lib/lead-source-ui.test.mjs lib/lead-source.test.mjs lib/order-edit-actions.test.mjs lib/offline-sale-storage.test.mjs lib/upi-payment.test.mjs` | 38 passed, 0 failed; production build also passed. |
| POS note RED | `f2e8b62` | `node --test --test-reporter=dot lib/lead-source-ui.test.mjs` | 1 intended failure: POS still exposed and submitted the optional attribution note. |
| POS note GREEN | `f6b400d` | `node --test --test-reporter=dot lib/lead-source-ui.test.mjs lib/lead-source.test.mjs lib/order-edit-actions.test.mjs lib/offline-sale-storage.test.mjs lib/upi-payment.test.mjs` | 38 passed, 0 failed; production build also passed. |
| POS layout RED/GREEN | `86b217d` / `d2fe7c6` | Same targeted regression command | RED reproduced the full-width Source field; GREEN passed 38 tests and the production build with equal half-width POS fields. |
| POS customer layout RED/GREEN | `953a6a9` / `76f0f1a` | Same targeted regression command | RED reproduced the mixed-width contact layout; GREEN passed 38 tests and the production build with Name, Mobile, and Email ordered as full-width rows. |
| POS contact row RED/GREEN | `8ecde83` / `a262946` | Same targeted regression command | RED reproduced full-width Name/Mobile rows; GREEN passed 38 tests and the production build with Name and Mobile at equal half widths and Email full width. |
| POS label RED/GREEN | `0d9e691` / `5f082b2` | Same targeted regression command | RED reproduced the oversized Source label; GREEN passed 38 tests and the production build with compact label styling scoped to POS. |
| POS top alignment RED/GREEN | `c738c55` / `dc10c99` | Same targeted regression command | RED reproduced the sticky top offset; GREEN passed 38 tests and the production build with Checkout pinned to the top of its column. |

## Test specification

| # | Guarantee | Test | Type | Result |
| --- | --- | --- | --- | --- |
| 1 | POS and in-store creation preserve ordered unique source IDs; POS uses equal-width Representative/Source and Name/Mobile rows followed by full-width Email, and omits the note while in-store retains it. | `lib/lead-source.test.mjs`, `lib/lead-source-ui.test.mjs` | Unit/source integration | PASS |
| 2 | Persisted lead-source allocations normalize object and legacy string shapes. | `lib/lead-source.test.mjs` | Unit | PASS |
| 3 | History requests use `limit`, inclusive dates, encoded admin IDs, bounded pagination, and documented sorting. | `lib/lead-source.test.mjs` | Unit | PASS |
| 4 | Order edits send one `UPDATE_LEAD_SOURCE` action with preserve/reset semantics and a 5,000-character note limit. | `lib/order-edit-actions.test.mjs` | Unit | PASS |
| 5 | Successful lead-source mutations update the partial-failure retry baseline. | `lib/order-edit-actions.test.mjs` | Unit | PASS |
| 6 | Sales navigation, current-admin history, POS/in-store checkout, and POS/in-store order detail are wired to the lead-source workflow. | `lib/lead-source-ui.test.mjs` | Source integration | PASS |
| 7 | Existing POS storage, payment, and order-detail routing behavior remains intact. | Relevant regression command above | Regression | PASS |

## Coverage and known gaps

`node --test --experimental-test-coverage lib/lead-source.test.mjs lib/order-edit-actions.test.mjs` reported:

- Lines: 92.59%
- Branches: 81.90%
- Functions: 94.74%

The repository-wide `node --test` baseline is not green because existing source-contract tests fail in unrelated dashboard, phone-formatting, and older POS account-selector expectations. The full TypeScript check also reports existing errors outside the changed lead-source files; targeted diagnostics reported no errors in the changed files.

Automated visual QA is inconclusive because the connected browser host was unavailable. No mutating live checkout or order-edit request was sent.

## Lead source performance page (2026-11-18)

The backend now owns performance aggregation. The main report makes one deduplicated request to `GET /v1/admin/lead-sources/summary`; a source-scoped history request is made only after an admin selects View. Lifetime totals include active, inactive, and deleted sources as defined by the API.

| Stage | Command | Result |
| --- | --- | --- |
| Initial RED | `node --test lib/lead-source-ui.test.mjs` | 2 intended failures: the performance navigation item and route did not exist. |
| Summary migration RED | `node --test lib/lead-source-ui.test.mjs` | 1 intended failure: the page still depended on paginated `/v1/orders` aggregation instead of the new summary/history APIs. |
| Summary migration GREEN | `node --test lib/lead-source-ui.test.mjs lib/lead-source.test.mjs lib/order-edit-actions.test.mjs` | 21 passed, 0 failed. |
| Summary migration build | `npm.cmd run build` | Passed; 79 routes generated, including `/lead-sources/performance`. |
| Source multi-select RED | `node --test lib/lead-source.test.mjs lib/order-edit-actions.test.mjs lib/lead-source-ui.test.mjs` | 7 intended failures covering multi-source create/edit payloads, checkbox selection, and removal of admin-specific UI/data loading. |
| Source multi-select GREEN | Same targeted command | 20 passed, 0 failed. |
| Inline selected chips RED/GREEN | `node --test lib/lead-source-ui.test.mjs` | RED reproduced selected sources below the control; GREEN verifies removable source chips render inside the dropdown trigger. Final lead-source suite: 20 passed, 0 failed; production build passed. |
| Admin source removal RED/GREEN | `node --test lib/lead-source.test.mjs lib/lead-source-ui.test.mjs lib/order-edit-actions.test.mjs` | RED reproduced `admin` in checkout, catalog, and performance; GREEN passed 22 tests and verifies exact name/slug filtering while preserving similarly named sources. Production build passed. |
| Performance module rename RED/GREEN | Same targeted command | RED found the previous navigation and page-heading label; GREEN passed 22 tests with “Source Performance” while preserving `/lead-sources/performance`. |
| Collapsible customer email RED/GREEN | `node --test lib/lead-source-ui.test.mjs` | RED reproduced the always-visible email field; GREEN verifies Email is collapsed by default and toggled from the Mobile Number label row. |
| Compact source selection RED/GREEN | `node --test lib/lead-source.test.mjs lib/lead-source-ui.test.mjs lib/order-edit-actions.test.mjs` | RED reproduced unlimited trigger chips and catalog-only option order; GREEN verifies a two-chip preview plus `...` and stable checked-first dropdown ordering. |
| Source label de-duplication RED/GREEN | `node --test lib/lead-source-ui.test.mjs` | RED reproduced the visible name plus slug; GREEN verifies each option displays only its name while the slug remains searchable. |

New guarantees:

1. Lead Sources contains a separate `/lead-sources/performance` page alongside catalog management.
2. The main page uses the server's lifetime `totalOrders`, `totalAttributedRevenue`, and per-source totals without loading order pages.
3. Sources are ranked by revenue and show orders, revenue, average order value, and revenue share.
4. View opens source-scoped history with API pagination, newest/oldest sorting, and inclusive `YYYY-MM-DD` date filters.
5. The history table links to the related order and displays the API's `orderAmount`, `leadValue`, `adminId`, and `createdAt` fields.
6. Source selection is an explicit checkbox multi-select that submits `leadSourceIds`; admin-specific controls and payload fields are absent.
