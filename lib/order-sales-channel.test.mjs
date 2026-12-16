import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import {
  filterOrdersBySalesChannel,
  normalizeOrderSalesChannel,
  paginateOrdersBySalesChannel,
} from "./order-sales-channel.ts"

const ordersPage = readFileSync(
  new URL("../app/(app)/orders/page.tsx", import.meta.url),
  "utf8",
)

test("salesChannels accepts only online and offline", () => {
  assert.equal(normalizeOrderSalesChannel("online"), "online")
  assert.equal(normalizeOrderSalesChannel("OFFLINE"), "offline")
  assert.equal(normalizeOrderSalesChannel(" website "), null)
  assert.equal(normalizeOrderSalesChannel("POS"), null)
  assert.equal(normalizeOrderSalesChannel(undefined), null)
})

test("source badge renders directly from salesChannels", () => {
  const sourceBadge = ordersPage.slice(
    ordersPage.indexOf("function SourceBadge"),
    ordersPage.indexOf("function PaymentBadge"),
  )

  assert.match(sourceBadge, /normalizeOrderSalesChannel\(salesChannels\)/)
  assert.match(sourceBadge, /channel === "offline" \? "Offline" : "Online"/)
  assert.doesNotMatch(sourceBadge, /source:\s*OrderSource/)
  assert.doesNotMatch(ordersPage, /<SourceBadge source=\{order\.details\.source\}/)
})

test("sales channel filter reads only the salesChannels response field", () => {
  const orders = [
    { id: "online", salesChannels: "online", paymentType: "POS" },
    { id: "offline", salesChannels: "OFFLINE", paymentType: "WEBSITE" },
    { id: "missing", paymentType: "POS" },
  ]

  assert.deepEqual(filterOrdersBySalesChannel(orders, "online"), [orders[0]])
  assert.deepEqual(filterOrdersBySalesChannel(orders, "offline"), [orders[1]])
  assert.deepEqual(filterOrdersBySalesChannel(orders, "ALL"), orders)
})

test("sales channel filtering paginates the complete filtered result", () => {
  const orders = [
    { id: "online-1", salesChannels: "online" },
    { id: "offline-1", salesChannels: "offline" },
    { id: "offline-2", salesChannels: "OFFLINE" },
    { id: "online-2", salesChannels: "online" },
  ]

  assert.deepEqual(paginateOrdersBySalesChannel(orders, "offline", 1, 1), {
    items: [orders[1]],
    total: 2,
    pages: 2,
  })
  assert.deepEqual(paginateOrdersBySalesChannel(orders, "offline", 2, 1), {
    items: [orders[2]],
    total: 2,
    pages: 2,
  })
})

test("sales channel dropdown sends the active filter to the server and filters the archive locally", () => {
  assert.match(ordersPage, /value: "online", label: "Online"/)
  assert.match(ordersPage, /value: "offline", label: "Offline"/)
  assert.match(ordersPage, /salesChannel: !archiveMode && saleChannel !== "ALL" \? saleChannel : undefined/)
  assert.match(ordersPage, /localSaleChannel = archiveMode \? saleChannel : "ALL"/)
  assert.doesNotMatch(ordersPage, /value: "WEBSITE"|value: "POS"/)
})
