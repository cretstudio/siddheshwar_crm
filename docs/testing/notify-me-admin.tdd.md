# Notify Me Admin TDD Evidence

## Source

Journeys were derived from the supplied `GET /v1/notify-me`, `GET /v1/notify-me/{productVariantId}`, and `PATCH /v1/notify-me/{notifyID}/mark-notified` contracts. No plan file was supplied.

## User journeys

- As an admin, I can see product variants with notify-me queries so I know which out-of-stock products have demand.
- As an admin, I can open a variant and see the customers who requested it.
- As an admin, I can see the latest request date for each visible product variant without opening its detail page.
- As an admin, I can mark an individual customer request as notified after contacting that customer.

## Task report

### API contract and response normalization

- RED: `node --test lib\notify-me.test.mjs` failed with `ERR_MODULE_NOT_FOUND` because `lib/notify-me.ts` did not exist.
- GREEN: `node --test lib\notify-me.test.mjs lib\notify-me-page.test.mjs` passed all 8 tests.
- Guarantee: supported query parameters and encoded variant IDs are used, while common nested API response shapes are normalized for the UI.

### Live list response contract

- RED: the supplied backend response rendered no rows because it stores variants under `data.product` and pagination under root `pagination`.
- GREEN: the exact supplied response fixture passed in the 8-test targeted suite and the production build completed successfully.
- Guarantee: `productVariantImageUrl` takes priority, `productImageUrl` is its fallback, `count` populates customer requests, and root pagination drives the table.

### Variant image and preview

- RED: the page contract test failed because the dedicated Image column and lightbox were absent.
- GREEN: the targeted suite passed all 8 tests and `npm.cmd run build` completed successfully.
- Guarantee: variant imagery takes precedence over product imagery, product imagery is used as fallback, and an available thumbnail opens an accessible image preview.

### Variant list sorting

- RED: the page contract test failed because the expanded sort control was absent.
- GREEN: the targeted suite passed all 8 tests and `npm.cmd run build` completed successfully.
- Guarantee: the variant list sends `a_to_z`, `z_to_a`, `new_to_old`, `old_to_new`, `highest_to_lowest`, or `lowest_to_highest` and resets pagination when the selection changes.

### Admin pages and navigation

- RED: `node --test lib\notify-me-page.test.mjs` failed because the navigation entry and both pages did not exist.
- GREEN: `node --test lib\notify-me.test.mjs lib\notify-me-page.test.mjs` passed all 8 tests.
- Build: `npm.cmd run build` completed successfully and emitted `/notify-me` and `/notify-me/[productVariantId]`.
- Guarantee: Operations navigation exposes Restock Requests; the summary page links variants to customer queries; the detail page invokes the mark-notified endpoint with the selected request's `notifyID`.

### Request-scoped mark notified

- RED: the contract tests showed that `notifyID` was not normalized and the page sent `productVariantId` to the PATCH endpoint.
- GREEN: the targeted suite passed all 8 tests and `npm.cmd run build` completed successfully.
- Guarantee: each pending row owns its Mark as Notified action and calls `/v1/notify-me/{notifyID}/mark-notified` for that request only.

### Latest request date on the variant list

- RED: the targeted suite failed because the latest-date helper and **Latest Request** table column did not exist.
- GREEN: `node --test lib\notify-me.test.mjs lib\notify-me-page.test.mjs` passed all 9 tests and `npm.cmd run build` completed successfully.
- Guarantee: each visible variant requests only the first newest-first detail record (`itemPerPage=1`) and displays that record's requested date on the main Notify Me Requests page.

## Test specification

| # | What is guaranteed | Test file or command | Type | Result |
|---|---|---|---|---|
| 1 | List, detail, and mark-notified URLs use the documented parameters and URL encoding | `lib/notify-me.test.mjs` | Unit | PASS |
| 2 | Variant summaries expose product, variant, SKU, image, and request count | `lib/notify-me.test.mjs` | Unit | PASS |
| 3 | Detail responses expose customer contact and notified state | `lib/notify-me.test.mjs` | Unit | PASS |
| 4 | Restock Requests appears under Operations | `lib/notify-me-page.test.mjs` | Contract | PASS |
| 5 | Summary and detail pages contain the required API flows and pagination | `lib/notify-me-page.test.mjs` | Contract | PASS |
| 6 | Both pages compile into the production application | `npm.cmd run build` | Build | PASS |
| 7 | Variant images take priority, product images provide fallback, and the table exposes an image lightbox | `lib/notify-me.test.mjs`, `lib/notify-me-page.test.mjs` | Unit/contract | PASS |
| 8 | The live `data.product` response and root pagination render correctly | `lib/notify-me.test.mjs` | Unit/contract | PASS |
| 9 | All six backend list-sort values are available from the variant table | `lib/notify-me.test.mjs`, `lib/notify-me-page.test.mjs` | Unit/contract | PASS |
| 10 | Mark as Notified uses the selected request's `notifyID`, not the product variant ID | `lib/notify-me.test.mjs`, `lib/notify-me-page.test.mjs` | Unit/contract | PASS |
| 11 | The main table displays the first newest-first detail record as the variant's Latest Request | `lib/notify-me.test.mjs`, `lib/notify-me-page.test.mjs` | Unit/contract | PASS |

## Coverage and known gaps

- This repository has no configured coverage script or UI test runner, so an instrumented coverage percentage is unavailable.
- Repository-wide `npx.cmd tsc --noEmit --pretty false` remains red on pre-existing errors in analytics, contact requests, POS, chart/resizable components, and utility files. It reported no error in the new notify-me files.
- Automated browser QA was attempted against the local app but the browser-access host was unavailable. Visual QA is therefore inconclusive rather than passed.

## Merge evidence

- RED contract checkpoint: `37083f5`
- GREEN contract helper: `7a3526e`
- RED page checkpoint: `c9eec74`
- GREEN admin pages: `8cecd98`
