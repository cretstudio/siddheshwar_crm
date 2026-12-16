# Abandoned Carts Admin Page — TDD Evidence

## Source

The user journeys and acceptance criteria were agreed in chat before implementation.

## User journeys

- As an admin with `abandoned-cart-view`, I can find current abandoned website carts by customer and abandonment date.
- As an admin, I can review cart value, quantities, and the last cart update without misleading page-level aggregates.
- As an admin, I can open the corresponding customer record from desktop or mobile layouts.
- As an unauthorized regular admin, I cannot see or directly open the abandoned-cart module.

## RED/GREEN evidence

| Stage | Command | Result | Evidence |
| --- | --- | --- | --- |
| RED | `node --test lib\abandoned-carts.test.mjs` | Expected failure | `ERR_MODULE_NOT_FOUND` for the not-yet-created `lib/abandoned-carts.ts`. |
| GREEN | `node --test lib\abandoned-carts.test.mjs` | PASS | 6 tests passed after adding the helper, API route, navigation entry, and page. |
| Coverage | `node --test --experimental-test-coverage lib\abandoned-carts.test.mjs` | PASS | 7 tests passed; helper coverage reached 100% lines/functions and 83.33% branches. |
| Navigation regression | `node --test lib\self-delivery-navigation.test.mjs lib\abandoned-carts.test.mjs` | PASS | 9 tests passed; Sales placement did not disturb the standalone Self Delivery module. |
| Production build | `npm.cmd run build` | PASS | Next.js compiled and generated the `/abandoned-carts` route. |

## Test specification

| # | Guaranteed behavior | Evidence | Type | Result |
| --- | --- | --- | --- | --- |
| 1 | Pagination, trimmed search, and abandonment dates use the documented query names. | `lib/abandoned-carts.test.mjs` | Unit | PASS |
| 2 | Empty optional filters are omitted from requests. | `lib/abandoned-carts.test.mjs` | Unit | PASS |
| 3 | Fractional quantities and row-specific currencies remain accurate. | `lib/abandoned-carts.test.mjs` | Unit | PASS |
| 4 | Activity timestamps render in Asia/Kolkata without an extra timezone suffix. | `lib/abandoned-carts.test.mjs` | Unit | PASS |
| 5 | The Operations navigation item and direct route accept either `Operations` or the legacy `abandoned-cart-view` permission. | `lib/abandoned-carts.test.mjs` | Source contract | PASS |
| 6 | The page includes shared date controls, customer navigation, and distinct empty/filtered/403 states. | `lib/abandoned-carts.test.mjs` | Source contract | PASS |

## Coverage and known gaps

- Focused helper coverage: 100% lines, 83.33% branches, 100% functions.
- The production build passes. The standalone repository-wide TypeScript check still reports pre-existing errors in unrelated analytics, contact requests, POS, chart, resizable, and utility files; none reference this feature.
- Authenticated browser E2E was not run because the repository has no test-login fixture or mocked abandoned-cart endpoint. Responsive desktop/mobile behavior remains a manual QA follow-up against an environment with suitable credentials and data.

## Merge evidence

- RED checkpoint: `e07370a test: add abandoned carts page contract`
- GREEN checkpoint: `8499ced feat: add abandoned carts admin page`

## Presentation revision

- Requested behavior: move the module from Sales to Operations, remove the elapsed-abandonment field and visible timezone suffix, and rename the timestamp to “Last Cart Update” on desktop and mobile.
- RED: `node --test lib\abandoned-carts.test.mjs` failed because Operations did not contain the module (`7e41c7c`).
- GREEN and coverage: `node --test --experimental-test-coverage lib\abandoned-carts.test.mjs` passed 6/6 with 100% line/function and 88.24% branch coverage (`c7fc5bc`).
- Navigation regression: `node --test lib\self-delivery-navigation.test.mjs lib\abandoned-carts.test.mjs` passed 8/8.
- Production build: `npm.cmd run build` passed and retained the `/abandoned-carts` route.

## Product-detail payload revision

- Requested behavior: consume the backend `items` array and display product image, name, variant, SKU, quantity, unit price, and line total on desktop and mobile.
- RED: `node --test lib\abandoned-carts.test.mjs` failed because `productDetailHref` did not exist (`e4bfb25`).
- GREEN and coverage: `node --test --experimental-test-coverage lib\abandoned-carts.test.mjs` passed 7/7 with 100% line/function and 90% branch coverage (`c80099e`).
- Compatibility: carts without an `items` array render “No product details available”; missing/broken images render a product placeholder.
- Product navigation: non-empty product IDs link to safely encoded `/products/{productId}` routes.
- Production build: `npm.cmd run build` passed and retained the `/abandoned-carts` route.

## Operations access revision

- User journey: an employee with the `Operations` module permission can see and open Abandoned Carts without requiring a separately assignable permission.
- RED: `node --test lib\abandoned-carts.test.mjs` failed because the navigation item accepted only `abandoned-cart-view` (`8017129`).
- GREEN: `node --test lib\abandoned-carts.test.mjs lib\self-delivery-navigation.test.mjs` passed 9/9 after accepting either `Operations` or `abandoned-cart-view`.
- Coverage: `node --test --experimental-test-coverage lib\abandoned-carts.test.mjs lib\self-delivery-navigation.test.mjs` passed 9/9; helper coverage reached 100% lines/functions and 90% branches.
- Production build: `npm.cmd run build` passed and retained the `/abandoned-carts` route.
- Known gap: this repository contains the frontend proxy but not the external API authorization implementation; `/v1/admin/abandoned-carts` must also accept `Operations` or it can still return HTTP 403.
