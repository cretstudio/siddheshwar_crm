# Product variant image deletion — TDD evidence

## Source and user journey

No source plan was provided. The journey was derived from the request: as an administrator editing an existing product, I can remove one or more persisted images from a variant and save the product so those media records are deleted through the variant-images API.

## Task report

- Added removal detection that compares each existing variant's original media IDs with its current media IDs.
- Added the documented `DELETE /v1/products/{productId}/variants/{variantId}/images` request with a `{ "mediaIds": [...] }` JSON body.
- Kept removed-variant handling separate so deleting a complete variant does not send redundant image-deletion requests.
- Preserved local-only removal for unsaved media because it is absent from the original persisted snapshot.

## Test specification

| # | Guarantee | Test or command | Type | Result |
|---|---|---|---|---|
| 1 | Product and variant identifiers are safely encoded in the endpoint | `node --test lib/product-variant-images.test.mjs` | Unit | PASS |
| 2 | Removed media IDs are grouped by their existing variant | `node --test lib/product-variant-images.test.mjs` | Unit | PASS |
| 3 | A variant being deleted does not trigger a redundant image request | `node --test lib/product-variant-images.test.mjs` | Unit | PASS |
| 4 | Each affected variant receives the documented DELETE method and body | `node --test lib/product-variant-images.test.mjs` | Contract | PASS |
| 5 | The product edit-save flow invokes the deletion dispatcher | `node --test lib/product-variant-images.test.mjs` | Regression | PASS |

## RED/GREEN evidence

- RED: the first run failed with `ERR_MODULE_NOT_FOUND` before the variant-image helper existed; the dispatcher test then failed because `deleteVariantImages` was not exported.
- GREEN: `node --test lib/product-variant-images.test.mjs` passed all tests after implementing and wiring the API contract.

## Coverage and known gaps

The repository has no configured coverage script or ESLint configuration. Repository-wide TypeScript validation remains blocked by unrelated existing errors in analytics, contact requests, POS, shared chart/resizable components, and utility imports; none reference the changed variant-image files.
