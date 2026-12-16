import { test } from "node:test"
import assert from "node:assert/strict"

import {
  formatProductTags,
  formatVariantDimensions,
  formatVariantUnit,
  formatVariantWeight,
} from "./product-detail-display.ts"

test("formats and deduplicates product tag names", () => {
  assert.deepEqual(
    formatProductTags([
      { name: "White" },
      { name: "Pearl" },
      { name: "White" },
      { name: "" },
    ]),
    ["White", "Pearl"]
  )
})

test("formats a variant inventory unit with its unit type", () => {
  assert.equal(formatVariantUnit({ unit: "PAIR", unitType: "COUNT" }), "PAIR (COUNT)")
  assert.equal(formatVariantUnit({ unit: "PAIR" }), "PAIR")
  assert.equal(formatVariantUnit({ unitType: "COUNT" }), "COUNT")
  assert.equal(formatVariantUnit({}), "N/A")
})

test("formats complete and partial variant dimensions", () => {
  assert.equal(formatVariantDimensions({ length: "12", width: "7", height: "2" }), "L 12 × W 7 × H 2")
  assert.equal(formatVariantDimensions({ length: "12", height: "2" }), "L 12 × H 2")
  assert.equal(formatVariantDimensions({}), "N/A")
})

test("formats variant weight without hiding a zero value", () => {
  assert.equal(formatVariantWeight("500"), "500")
  assert.equal(formatVariantWeight(0), "0")
  assert.equal(formatVariantWeight(), "N/A")
})
