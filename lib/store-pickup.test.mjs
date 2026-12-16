import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import {
  completeStorePickupFulfillment,
  isStorePickup,
} from "./store-pickup.ts"

const ordersPage = readFileSync(
  new URL("../app/(app)/orders/page.tsx", import.meta.url),
  "utf8",
)
const orderDetailPage = readFileSync(
  new URL("../app/(app)/orders/[id]/page.tsx", import.meta.url),
  "utf8",
)

test("recognizes the authoritative store-pickup fulfillment method", () => {
  assert.equal(isStorePickup({ fulfillmentMethod: "STORE_PICKUP" }), true)
  assert.equal(isStorePickup({ fulfillmentMethod: " store_pickup " }), true)
  assert.equal(isStorePickup({ fulfillmentMethod: "STANDARD_DELIVERY" }), false)
})

test("store-pickup fulfillment accepts COD before creating fulfillment", async () => {
  const calls = []
  const result = await completeStorePickupFulfillment({
    requiresAcceptance: true,
    acceptOrder: async () => calls.push("accept"),
    createFulfillment: async () => {
      calls.push("fulfillment")
      return "completed"
    },
  })

  assert.deepEqual(calls, ["accept", "fulfillment"])
  assert.equal(result, "completed")
})

test("confirmed store pickup skips acceptance and creates fulfillment", async () => {
  const calls = []
  await completeStorePickupFulfillment({
    requiresAcceptance: false,
    acceptOrder: async () => calls.push("accept"),
    createFulfillment: async () => calls.push("fulfillment"),
  })

  assert.deepEqual(calls, ["fulfillment"])
})

test("store-pickup delivery is not attempted when acceptance fails", async () => {
  const calls = []
  await assert.rejects(() => completeStorePickupFulfillment({
    requiresAcceptance: true,
    acceptOrder: async () => {
      calls.push("accept")
      throw new Error("accept failed")
    },
    createFulfillment: async () => calls.push("fulfillment"),
  }), /accept failed/)

  assert.deepEqual(calls, ["accept"])
})

test("orders list sends store pickup through the fulfillment endpoint", () => {
  assert.match(ordersPage, /fulfillmentMethod/)
  assert.match(ordersPage, /Store Pickup/)
  assert.match(ordersPage, /createFulfillment: async \(\) => \{[\s\S]*orders\.base}\/\$\{encodeURIComponent\(order\.id\)\}\/fulfillment/)
  assert.doesNotMatch(ordersPage, /\/mark-delivered/)
  assert.match(ordersPage, /completeStorePickupFulfillment/)
  assert.match(ordersPage, /bankAccountId/)
  assert.doesNotMatch(ordersPage, /function StorePickupDeliveryDialog/)
  assert.doesNotMatch(ordersPage, />\s*Mark as Delivered\s*</)
})

test("order detail sends store pickup through the fulfillment endpoint", () => {
  assert.match(orderDetailPage, /fulfillmentMethod/)
  assert.match(orderDetailPage, /Store Pickup/)
  assert.match(orderDetailPage, /createFulfillment: async \(\) => \{[\s\S]*orders\.base}\/\$\{encodeURIComponent\(order\.id\)\}\/fulfillment/)
  assert.doesNotMatch(orderDetailPage, /\/mark-delivered/)
  assert.match(orderDetailPage, /completeStorePickupFulfillment/)
  assert.match(orderDetailPage, /bankAccountId/)
  assert.doesNotMatch(orderDetailPage, />\s*Mark as Delivered\s*</)
})
