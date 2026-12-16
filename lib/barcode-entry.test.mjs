import { readFileSync } from "node:fs"
import test from "node:test"
import assert from "node:assert/strict"

import {
  normalizeBarcodeSearchResponse,
  parseBarcodePrintQuantity,
} from "./barcode-entry.ts"

const pageSource = readFileSync(
  new URL("../app/(app)/barcodes/page.tsx", import.meta.url),
  "utf8",
)

test("normalizes the documented GET /v1/barcodes response", () => {
  assert.deepEqual(
    normalizeBarcodeSearchResponse({
      message: "Barcodes fetched successfully",
      barcodes: [{
        barcode: "875",
        type: "SHARED",
        status: "ACTIVE",
        productVariantId: "variant-1",
        productName: "weight aaa",
        variantName: "standard",
        variantDetails: {
          sku: "kuku123",
          value: "standard",
          barcodeMode: "SHARED",
        },
        variantSellingPrice: 654,
      }],
      total: 1,
      pages: 1,
    }),
    [{
      barcode: "875",
      type: "SHARED",
      status: "ACTIVE",
      productVariantId: "variant-1",
      productName: "weight aaa",
      variantName: "standard",
      variantDetails: {
        sku: "kuku123",
        value: "standard",
        barcodeMode: "SHARED",
      },
      variantSellingPrice: 654,
    }],
  )
})

test("accepts nested barcode lists and rejects unusable records", () => {
  assert.deepEqual(
    normalizeBarcodeSearchResponse({
      data: {
        barcodes: [
          { barcode: "ABC-123", type: "UNIQUE_UNIT", status: "ACTIVE", productVariantId: "v-1" },
          { barcode: "ABC-123", type: "UNIQUE_UNIT", status: "ACTIVE", productVariantId: "v-1" },
          { barcode: "", type: "SHARED", status: "ACTIVE", productVariantId: "v-2" },
          { barcode: "999", type: "SHARED", status: "INACTIVE", productVariantId: "v-3" },
        ],
      },
    }),
    [{
      barcode: "ABC-123",
      type: "UNIQUE_UNIT",
      status: "ACTIVE",
      productVariantId: "v-1",
      productName: "Unnamed product",
      variantName: "",
      variantDetails: { sku: "", value: "", barcodeMode: "UNIQUE" },
      variantSellingPrice: 0,
    }],
  )
  assert.deepEqual(normalizeBarcodeSearchResponse(null), [])
})

test("validates direct barcode quantities without inventing stock from the list response", () => {
  assert.deepEqual(parseBarcodePrintQuantity("3"), { quantity: 3, error: "" })
  assert.deepEqual(parseBarcodePrintQuantity("3", 8), { quantity: 3, error: "" })
  assert.equal(parseBarcodePrintQuantity("0", 8).error, "Quantity must be at least 1.")
  assert.equal(parseBarcodePrintQuantity("1.5", 8).error, "Quantity must be at least 1.")
  assert.equal(parseBarcodePrintQuantity("abc", 8).error, "Quantity must be at least 1.")
  assert.equal(
    parseBarcodePrintQuantity("9", 8).error,
    "Quantity cannot exceed available stock (8).",
  )
})

test("renders the unlabeled SKU or Barcode toggle inside the entry row", () => {
  const toggleIndex = pageSource.indexOf('aria-label="Select barcode entry mode"')
  const rowIndex = pageSource.indexOf('data-testid="barcode-entry-row"')

  assert.ok(rowIndex >= 0)
  assert.ok(toggleIndex > rowIndex)
  assert.match(pageSource, /<ToggleGroupItem[\s\S]*?value="SKU"/)
  assert.match(pageSource, /<ToggleGroupItem[\s\S]*?value="BARCODE"/)
  assert.doesNotMatch(pageSource, /<Label>Search by<\/Label>/)
  assert.doesNotMatch(pageSource, /<Label htmlFor="variant">SKU<\/Label>/)
})

test("styles the entry toggle as a clear, icon-led segmented control", () => {
  assert.match(pageSource, /PackageSearch/)
  assert.match(pageSource, /ScanBarcode/)
  assert.match(pageSource, /data-\[state=on\]:bg-slate-950/)
  assert.match(pageSource, /data-\[state=on\]:text-white/)
  assert.match(pageSource, /sm:w-\[220px\]/)
})

test("barcode mode uses only GET /v1/barcodes and keeps barcode and quantity in one row", () => {
  assert.match(pageSource, /API_ROUTES\.barcodes\.base}\?\$\{query\.toString\(\)}/)
  assert.match(pageSource, /search:\s*barcodeValue/)
  assert.match(pageSource, /status:\s*"ACTIVE"/)
  assert.doesNotMatch(pageSource, /products\.base}\/barcode/)
  assert.match(
    pageSource,
    /entryMode === "BARCODE"[\s\S]*directBarcodeInput[\s\S]*directBarcodeQuantity/,
  )
})

test("adding a direct barcode does not fetch product details", () => {
  const directAddSource = pageSource.slice(
    pageSource.indexOf("const handleDirectBarcodeAdd"),
    pageSource.indexOf("const handleAdd"),
  )

  assert.doesNotMatch(directAddSource, /API_ROUTES\.products/)
  assert.match(directAddSource, /lookup\.productVariantId/)
  assert.match(directAddSource, /productName:\s*lookup\.productName/)
  assert.match(directAddSource, /sku:\s*lookup\.variantDetails\.sku/)
  assert.match(directAddSource, /price:\s*lookup\.variantSellingPrice/)
})

test("requires the scanned barcode result to be selected before quantity or Add are enabled", () => {
  assert.match(pageSource, /selectedDirectBarcode/)
  assert.match(pageSource, /setSelectedDirectBarcode\(lookup\)/)
  assert.match(pageSource, /disabled=\{!selectedDirectBarcode\}/)
  assert.match(
    pageSource,
    /entryMode === "SKU" \? !selectedVariant : !selectedDirectBarcode/,
  )
})
