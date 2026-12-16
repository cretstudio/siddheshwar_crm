import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import { getTransactionBeforeStock } from "./inventory-stock-change.ts"

test("uses the recorded previous stock when the API provides it", () => {
  assert.equal(
    getTransactionBeforeStock({
      previousQuantity: 125,
      totalAvailableQuantity: 100,
      changedQuantity: -20,
    }),
    125,
  )
})

test("derives previous stock for a sale from final stock and signed change", () => {
  assert.equal(
    getTransactionBeforeStock({
      totalAvailableQuantity: 100,
      changedQuantity: -20,
    }),
    120,
  )
})

test("derives previous stock for stock-in values returned as strings", () => {
  assert.equal(
    getTransactionBeforeStock({
      afterStock: "120",
      changeQuantity: "20",
    }),
    100,
  )
})

test("returns undefined when either final stock or stock change is missing", () => {
  assert.equal(getTransactionBeforeStock({ changedQuantity: -20 }), undefined)
  assert.equal(getTransactionBeforeStock({ totalAvailableQuantity: 100 }), undefined)
})

test("stock change uses a styled arrow icon instead of text characters", () => {
  const pageSource = readFileSync(
    new URL("../app/(app)/inventory/[id]/page.tsx", import.meta.url),
    "utf8",
  )

  assert.match(pageSource, /<ArrowRight className="h-4 w-4" \/>/)
  assert.doesNotMatch(pageSource, /-&gt;/)
})
