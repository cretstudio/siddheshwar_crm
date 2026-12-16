import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import {
  getProductPotentialSalesValue,
  getVariantPotentialSalesValue,
} from "./inventory-value.ts"

test("prefers the renamed potential sales value fields", () => {
  const variant = { potentialSalesValue: 900, inventoryValue: 500, availableQuantity: 2, sellingPrice: 450 }
  assert.equal(getVariantPotentialSalesValue(variant), 900)
  assert.equal(getProductPotentialSalesValue({ totalPotentialSalesValue: 1800, totalInventoryValue: 1000 }, [variant]), 1800)
})

test("supports the old backend fields during migration", () => {
  const variant = { inventoryValue: 500 }
  assert.equal(getVariantPotentialSalesValue(variant), 500)
  assert.equal(getProductPotentialSalesValue({ totalInventoryValue: 1000 }, [variant]), 1000)
})

test("calculates fallback values from selling price, never cost price", () => {
  const variant = { availableQuantity: 3, sellingPrice: 250, costPrice: 100 }
  assert.equal(getVariantPotentialSalesValue(variant), 750)
  assert.equal(getProductPotentialSalesValue({}, [variant]), 750)
})

test("uses the product selling price when a variant price is unavailable", () => {
  const variant = { availableQuantity: "2", costPrice: 100 }
  assert.equal(getVariantPotentialSalesValue(variant, { sellingPrice: "400", costPrice: 50 }), 800)
})

test("inventory list shows a single variant as 1 instead of a dash", () => {
  const pageSource = readFileSync(new URL("../app/(app)/inventory/page.tsx", import.meta.url), "utf8")

  assert.doesNotMatch(pageSource, /item\.totalVariantCount === 1 \? "-" : item\.totalVariantCount/)
})
