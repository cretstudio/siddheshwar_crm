import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const navigation = readFileSync(new URL("./navigation.ts", import.meta.url), "utf8")

test("self-delivery is a standalone module immediately below Sales", () => {
  const salesStart = navigation.indexOf('title: "Sales"')
  const selfDeliveryStart = navigation.indexOf('title: "Self Delivery"')
  const inventoryStart = navigation.indexOf('title: "Inventory"')

  assert.ok(salesStart >= 0)
  assert.ok(selfDeliveryStart > salesStart)
  assert.ok(selfDeliveryStart < inventoryStart)
  assert.match(
    navigation.slice(selfDeliveryStart, inventoryStart),
    /title: "Self Delivery"[\s\S]*items: \[[\s\S]*title: "Self Delivery"[\s\S]*url: "\/self-delivery"/,
  )
})

test("shipping no longer nests the self-delivery queue", () => {
  const shippingStart = navigation.indexOf('title: "Shipping"')
  const reportsStart = navigation.indexOf('title: "Reports"')

  assert.ok(shippingStart >= 0)
  assert.ok(reportsStart > shippingStart)
  assert.doesNotMatch(navigation.slice(shippingStart, reportsStart), /\/self-delivery/)
})
