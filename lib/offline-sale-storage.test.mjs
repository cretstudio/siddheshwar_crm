import { test } from "node:test"
import assert from "node:assert/strict"

import {
  MAX_CACHED_OFFLINE_ORDERS,
  persistOfflineSale,
} from "./offline-sale-storage.ts"

const makeStorage = (initial = {}) => {
  const values = new Map(Object.entries(initial))
  return {
    getItem(key) {
      return values.get(key) ?? null
    },
    setItem(key, value) {
      values.set(key, value)
    },
    values,
  }
}

const makeOrder = (id, extra = {}) => ({
  id,
  orderNumber: `POS-${id}`,
  createdAt: "2026-11-15T12:00:00.000Z",
  customer: { name: "Test Customer", mobileNumber: "9999999999" },
  total: 100,
  backendOrder: { largeResponse: "not cached" },
  ...extra,
})

test("quota failures are contained and reported without throwing", () => {
  const storage = makeStorage()
  storage.setItem = () => {
    throw new DOMException("Setting the value exceeded the quota", "QuotaExceededError")
  }

  assert.doesNotThrow(() => persistOfflineSale(storage, makeOrder("new"), true))
  assert.equal(persistOfflineSale(storage, makeOrder("new"), true), false)
})

test("cached orders are compact and bounded", () => {
  const existingOrders = Array.from(
    { length: MAX_CACHED_OFFLINE_ORDERS },
    (_, index) => makeOrder(String(index)),
  )
  const storage = makeStorage({
    "ln-created-orders": JSON.stringify(existingOrders),
  })

  assert.equal(persistOfflineSale(storage, makeOrder("new"), true), true)

  const cachedOrders = JSON.parse(storage.values.get("ln-created-orders"))
  assert.equal(cachedOrders.length, MAX_CACHED_OFFLINE_ORDERS)
  assert.equal(cachedOrders[0].id, "new")
  assert.equal("backendOrder" in cachedOrders[0], false)
})

test("invalid existing cache data is replaced safely", () => {
  const storage = makeStorage({
    "ln-created-orders": "not-json",
    "ln-customer-history": "not-json",
  })

  assert.equal(persistOfflineSale(storage, makeOrder("new"), true), true)
  assert.equal(JSON.parse(storage.values.get("ln-created-orders")).length, 1)
  assert.equal(JSON.parse(storage.values.get("ln-customer-history")).length, 1)
})

test("new customers are cached without growing the list indefinitely", () => {
  const existingCustomers = Array.from({ length: 100 }, (_, index) => ({
    id: String(index),
    name: `Customer ${index}`,
  }))
  const storage = makeStorage({
    "ln-created-customers": JSON.stringify(existingCustomers),
  })

  assert.equal(persistOfflineSale(storage, makeOrder("new"), false), true)

  const cachedCustomers = JSON.parse(storage.values.get("ln-created-customers"))
  assert.equal(cachedCustomers.length, 100)
  assert.equal(cachedCustomers[0].name, "Test Customer")
})
