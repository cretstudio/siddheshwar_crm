import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"

import {
  ORDER_PAYMENT_FILTER_OPTIONS,
  ORDER_STATUS_FILTER_OPTIONS,
  deliveryTypeValue,
  normalizePaymentFilter,
  normalizeOrderPaymentStatus,
} from "./orders-filter-contract.ts"
import { toOrdersApiDate } from "./orders-csv-export.ts"

test("payment dropdown exposes every exact backend payment status", () => {
  assert.deepEqual(ORDER_PAYMENT_FILTER_OPTIONS.map((option) => option.value), [
    "pending",
    "paymentInitialized",
    "paymentAuthorized",
    "paymentCaptured",
    "paid",
    "failed",
    "refundInitiated",
    "partiallyRefunded",
    "refunded",
    "refundFailed",
  ])
})

test("order dropdown contains only backend order statuses", () => {
  assert.deepEqual(ORDER_STATUS_FILTER_OPTIONS.map((option) => option.value), [
    "PENDING",
    "PLACED",
    "CONFIRMED",
    "COMPLETED",
    "CANCELLATION_REQUESTED",
    "PROCESSING",
    "CANCELLED",
    "RETURN_REQUESTED",
    "RETURNED",
    "PARTIALLY_RETURNED",
    "REFUNDED",
    "EXCHANGED",
  ])
})

test("delivery type can send true, false, or no filter", () => {
  assert.equal(deliveryTypeValue("2HOURS"), true)
  assert.equal(deliveryTypeValue("STANDARD"), false)
  assert.equal(deliveryTypeValue("ALL"), undefined)
})

test("migrates payment filters saved by the previous dropdown", () => {
  assert.equal(normalizePaymentFilter("PAID"), "paid")
  assert.equal(normalizePaymentFilter("PENDING"), "pending")
  assert.equal(normalizePaymentFilter("refundInitiated"), "refundInitiated")
  assert.equal(normalizePaymentFilter("unknown"), "ALL")
})

test("every backend payment status keeps an accurate row label", () => {
  const expected = {
    pending: "PENDING",
    paymentInitialized: "PAYMENT_INITIALIZED",
    paymentAuthorized: "PAYMENT_AUTHORIZED",
    paymentCaptured: "PAYMENT_CAPTURED",
    paid: "PAID",
    failed: "FAILED",
    refundInitiated: "REFUND_INITIATED",
    partiallyRefunded: "PARTIALLY_REFUNDED",
    refunded: "REFUNDED",
    refundFailed: "REFUND_FAILED",
  }
  for (const [input, output] of Object.entries(expected)) {
    assert.equal(normalizeOrderPaymentStatus(input), output)
  }
})

test("custom order dates use the backend documented DD-MM-YYYY format", () => {
  assert.equal(toOrdersApiDate("2026-10-28"), "28-10-2026")
  assert.equal(toOrdersApiDate(""), "")
  assert.equal(toOrdersApiDate("not-a-date"), "")
})

test("Orders page uses contract options and Reset all includes the date", async () => {
  const source = await readFile(new URL("../app/(app)/orders/page.tsx", import.meta.url), "utf8")
  assert.match(source, /ORDER_PAYMENT_FILTER_OPTIONS/)
  assert.match(source, /ORDER_STATUS_FILTER_OPTIONS/)
  assert.match(source, /value: "STANDARD", label: "Standard Delivery"/)
  assert.match(source, /setDatePreset\(defaultDatePreset\)/)
  assert.doesNotMatch(source, /\.\.\.Object\.keys\(orderStyles\)/)
})

test("Inventory stock changes reset page synchronously and stale options are handled", async () => {
  const source = await readFile(new URL("../app/(app)/inventory/page.tsx", import.meta.url), "utf8")
  assert.match(source, /onValueChange=\{\(value\) => \{\s*setStockStatusFilter\(value\)\s*setPage\(1\)/)
  assert.match(source, /categoryOptionsStatus === "loaded"/)
  assert.match(source, /Unable to load categories and subcategories/)
})
