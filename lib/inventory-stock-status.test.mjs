import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"

import { resolveInventoryStockStatus } from "./inventory-stock-status.ts"

test("uses the API status so a filtered out-of-stock row cannot render as low stock", () => {
  assert.deepEqual(resolveInventoryStockStatus({
    status: "OUT_OF_STOCK",
    currentStock: 1,
    lowStockVariantCount: 1,
    minStockLevel: 2,
  }), {
    label: "Out of Stock",
    value: "out-of-stock",
    variant: "destructive",
  })
})

test("maps every API stock status to its visible badge", () => {
  assert.equal(resolveInventoryStockStatus({ status: "IN_STOCK", currentStock: 0 }).value, "in-stock")
  assert.equal(resolveInventoryStockStatus({ status: "LOW_STOCK", currentStock: 0 }).value, "low-stock")
  assert.equal(resolveInventoryStockStatus({ status: "OUT_OF_STOCK", currentStock: 10 }).value, "out-of-stock")
})

test("falls back to quantity rules when older API responses omit status", () => {
  assert.equal(resolveInventoryStockStatus({ currentStock: 0 }).value, "out-of-stock")
  assert.equal(resolveInventoryStockStatus({ currentStock: 2, minStockLevel: 2 }).value, "low-stock")
  assert.equal(resolveInventoryStockStatus({ currentStock: 8, minStockLevel: 2 }).value, "in-stock")
})

test("inventory page maps and displays the API status", async () => {
  const source = await readFile(new URL("../app/(app)/inventory/page.tsx", import.meta.url), "utf8")
  assert.match(source, /status: item\.status/)
  assert.match(source, /resolveInventoryStockStatus\(item\)/)
})
