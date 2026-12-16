# Product detail fields — TDD evidence

## Source and journey

No plan file was provided. The journey was derived from the request: as an administrator viewing a product, I can see its slug and tags plus each variant's unit, weight, dimensions, cost price, and compare-at price.

## RED / GREEN evidence

| Stage | Command | Result | Evidence |
|---|---|---|---|
| RED | `node --test lib/product-detail-display.test.mjs` | FAIL | `ERR_MODULE_NOT_FOUND` for the not-yet-created `product-detail-display.ts` implementation. |
| GREEN | `node --test lib/product-detail-display.test.mjs` | PASS | 4 tests passed. |
| Coverage | `node --test --experimental-test-coverage lib/product-detail-display.test.mjs` | PASS | 100% lines, 95% branches, 100% functions for `product-detail-display.ts`. |
| Integration | `npm run build` | PASS | Next.js production build compiled and generated all 71 static pages. |

## Test specification

| # | What is guaranteed | Test | Type | Result |
|---|---|---|---|---|
| 1 | Product tag names are displayed once and blank tag names are ignored. | `formats and deduplicates product tag names` | Unit | PASS |
| 2 | Unit and unit type are combined when both exist and degrade safely when one or both are absent. | `formats a variant inventory unit with its unit type` | Unit | PASS |
| 3 | Complete and partial dimensions remain labelled and readable. | `formats complete and partial variant dimensions` | Unit | PASS |
| 4 | Weight displays zero correctly and falls back to `N/A` only when absent. | `formats variant weight without hiding a zero value` | Unit | PASS |
| 5 | The product detail route compiles with the new overview cards and variant columns. | `npm run build` | Integration | PASS |

## Known repository checks

`npx tsc --noEmit` still fails on existing errors outside this change in analytics, contact requests, POS, chart/resizable UI components, and export utilities. It reported no errors in the changed product-detail page or new display helper.

## Merge evidence

- RED checkpoint: `32562e9` (`test: add product detail display contract`)
- GREEN: focused tests and production build passed before the implementation checkpoint.
