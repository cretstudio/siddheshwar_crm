import assert from "node:assert/strict"
import { test } from "node:test"
import { API_ROUTES } from "./api-routes.ts"

import {
  buildSelfDeliveryCompletionPayload,
  buildSelfDeliveryOrdersPath,
  isActiveSelfDelivery,
  requiresSelfDeliveryCollectionAccount,
} from "./self-delivery.ts"

test("mark-delivered uses the admin order URL", () => {
  assert.equal(API_ROUTES.orders.markDelivered("order/123"), "/v1/orders/admin/order%2F123/mark-delivered")
})

test("delivery completion sends only the required collection account for COD", () => {
  const cod = { payments: [{ paymentType: "WALLET", status: "paid" }, { paymentType: "COD", status: "pending" }] }
  assert.equal(buildSelfDeliveryCompletionPayload(cod, ""), null)
  assert.deepEqual(buildSelfDeliveryCompletionPayload(cod, " bank-1 "), {
    bankAccountId: "bank-1",
  })
  assert.deepEqual(buildSelfDeliveryCompletionPayload({ paymentType: "COD", paymentStatus: "paid" }, "bank-1"), {
    bankAccountId: "bank-1",
  })
  assert.equal(buildSelfDeliveryCompletionPayload({ payments: [{ paymentType: "COD", status: "paid" }] }, ""), null)
  assert.deepEqual(buildSelfDeliveryCompletionPayload({ paymentType: "RAZORPAY_ONLINE" }, "bank-1"), {})
})

test("the COD account picker also handles summary and payment-method indicators", () => {
  assert.equal(requiresSelfDeliveryCollectionAccount({
    paymentType: "COD",
    payments: [{ paymentType: "WALLET" }],
  }), true)
  assert.equal(requiresSelfDeliveryCollectionAccount({
    paymentType: "ONLINE",
    payments: [{ paymentType: "UNKNOWN", paymentMethod: " cod " }],
  }), true)
  assert.equal(requiresSelfDeliveryCollectionAccount({
    paymentType: "ONLINE",
    payments: [{ paymentType: "RAZORPAY_ONLINE", paymentMethod: "CARD" }],
  }), false)
})

test("self-delivery queue contains only started 2-hour orders", () => {
  assert.equal(
    isActiveSelfDelivery({
      is2HoursDelivery: true,
      orderStatus: "PROCESSING",
      deliveryStatus: "OUT_FOR_DELIVERY",
    }),
    true,
  )
  assert.equal(
    isActiveSelfDelivery({
      is2HoursDelivery: false,
      orderStatus: "PROCESSING",
      deliveryStatus: "OUT_FOR_DELIVERY",
    }),
    false,
  )
  assert.equal(
    isActiveSelfDelivery({
      is2HoursDelivery: true,
      orderStatus: "COMPLETED",
      deliveryStatus: "DELIVERED",
    }),
    false,
  )
})

test("self-delivery API query filters before pagination", () => {
  assert.equal(
    buildSelfDeliveryOrdersPath({ page: 2, itemPerPage: 20, search: " ORD-1 " }),
    "/v1/orders?page=2&itemPerPage=20&is2HoursDelivery=true&deliveryStatus=OUT_FOR_DELIVERY&search=ORD-1",
  )
})
