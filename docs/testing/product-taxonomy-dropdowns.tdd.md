# Product taxonomy dropdowns — TDD evidence

## Source and user journey

No source plan was provided. The journey was derived from the request: as an administrator editing products or page-builder content, I can open any tag or collection dropdown and see every available option without using a load-more control.

## Task report

- Added a regression test that initially failed because the product form retained tag/collection pagination state and Page Builder requested only the first collection page.
- Updated all tag and collection option loaders to request every page through the shared `fetchAllPages` helper, using 100-item API pages and de-duplicating results by id.
- Removed the tag and collection load-more controls from the product form while retaining the scrollable option lists.

## Test specification

| # | Guarantee | Test or command | Type | Result |
|---|---|---|---|---|
| 1 | Product tag and collection pickers request every reported API page | `node --test lib/product-taxonomy-dropdowns.test.mjs` | Regression | PASS |
| 2 | Product tag and collection pickers contain no load-more pagination state | `node --test lib/product-taxonomy-dropdowns.test.mjs` | Regression | PASS |
| 3 | Both Page Builder collection pickers request every reported API page | `node --test lib/product-taxonomy-dropdowns.test.mjs` | Regression | PASS |
| 4 | The shared all-pages helper preserves order and avoids extra requests for a single page | `node --test lib/fetch-all-pages.test.mjs` | Unit | PASS |

## RED/GREEN evidence

- RED: `node --test lib/product-taxonomy-dropdowns.test.mjs` — 2 tests failed before the product-form change; the Page Builder coverage then failed until both remaining collection pickers used `fetchAllPages`.
- GREEN: `node --test lib/product-taxonomy-dropdowns.test.mjs lib/fetch-all-pages.test.mjs` — 5 tests passed, 0 failed.

## Coverage and known gaps

The repository has no configured coverage script or ESLint configuration. Repository-wide TypeScript validation remains blocked by unrelated existing errors in analytics, contact requests, POS, shared chart/resizable components, and utility imports; none of the errors reference the changed files. The full Node test suite passed 162 of 165 tests, with three unrelated existing failures in order-channel and shipping-navigation source-contract tests.
