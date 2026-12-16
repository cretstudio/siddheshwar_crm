import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

import { appendCartItemIds, orderCartItemsByIds } from "./pos-cart-order.ts"

test("cart items render in the order they were first added", () => {
  const serverItems = [
    { id: "third", name: "Third" },
    { id: "second", name: "Second" },
    { id: "first", name: "First" },
  ]

  assert.deepEqual(
    orderCartItemsByIds(serverItems, ["first", "second", "third"]).map((item) => item.id),
    ["first", "second", "third"],
  )
})

test("adding or updating an existing line never moves earlier cart items", () => {
  assert.deepEqual(appendCartItemIds(["first", "second"], ["second"]), ["first", "second"])
  assert.deepEqual(appendCartItemIds(["first", "second"], ["third"]), ["first", "second", "third"])
})

test("missing server lines are removed without disturbing remaining order", () => {
  const serverItems = [{ id: "third" }, { id: "first" }]
  assert.deepEqual(orderCartItemsByIds(serverItems, ["first", "second", "third"]), [serverItems[1], serverItems[0]])
})

test("the add-product refresh receives the newly appended item order", () => {
  const source = readFileSync(new URL("../app/(app)/offlinesale/page.tsx", import.meta.url), "utf8")
  assert.match(source, /const nextItemIds = applyAddedProductCart/)
  assert.match(source, /await refreshCart\(nextItemIds\)/)
})

test("barcode scanning is locked while a cart mutation is running", () => {
  const source = readFileSync(new URL("../app/(app)/offlinesale/page.tsx", import.meta.url), "utf8")
  assert.equal((source.match(/<BarcodeScanField[^>]*disabled=\{cartBusy\}/g) || []).length, 2)
  const scanField = source.slice(source.indexOf("function BarcodeScanField"), source.indexOf("function CartLineQuantityEditor"))
  assert.equal((scanField.match(/disabled=\{disabled\}/g) || []).length, 2)
})
