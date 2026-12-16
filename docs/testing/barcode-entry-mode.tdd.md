# Barcode entry mode — TDD evidence

## Source and user journey

The journey was derived from the requested barcode-printing update: an admin can choose SKU or Barcode inline before adding labels. SKU keeps its existing flow; Barcode searches and selects active records using only `GET /v1/barcodes`, then uses the returned product, variant, SKU, and selling-price metadata to build the print label.

## RED and GREEN evidence

- RED: the original cycle failed because `normalizeBarcodeSearchResponse` was not exported. After the API response was enriched, the updated test failed because the normalizer discarded `productName`, `variantName`, `variantDetails`, and `variantSellingPrice` and the queue wrote blank metadata.
- GREEN: `node --test --experimental-test-coverage lib/barcode-entry.test.mjs` passed all eight tests.
- Integration: `npm.cmd run build` completed successfully and generated all 73 static pages.
- Typecheck: `npx.cmd tsc --noEmit --pretty false` reported only existing errors outside the changed barcode files.

## Test specification

| # | What is guaranteed | Test type | Result |
|---|---|---|---|
| 1 | The updated `GET /v1/barcodes` response retains product name, variant, SKU, barcode mode, and selling price | Unit | PASS |
| 2 | Nested responses are supported while duplicate, inactive, and incomplete records are rejected; absent optional metadata receives safe defaults | Unit | PASS |
| 3 | Quantity is a positive whole number; stock is enforced only when the API actually supplies it | Unit | PASS |
| 4 | The unlabeled SKU/Barcode toggle renders inside the entry row | Source integration | PASS |
| 5 | Barcode mode searches only `/v1/barcodes` with `status=ACTIVE` and places barcode and quantity in the same row | Source integration | PASS |
| 6 | The segmented control has equal-width icon options and an explicit high-contrast selected state | Source integration | PASS |
| 7 | Adding a direct barcode builds the printable queue row from `/v1/barcodes` metadata without calling a product-detail endpoint | Source integration | PASS |
| 8 | Scanned text performs lookup, but Quantity and Add remain disabled until a returned barcode record is selected | Source integration | PASS |

## Coverage and known gaps

`lib/barcode-entry.ts` has 98.02% line coverage, 90.7% branch coverage, and 100% function coverage. The repository does not have a component DOM test runner; JSX integration is covered by source assertions and the production build. A live authenticated API lookup was not executed. The endpoint still does not return available stock, so Barcode-mode quantity validation checks only for a positive whole number rather than inventing a stock limit.
