import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import {
  buildOrdersCsv,
  fetchAllMatchingOrders,
  ordersQueryParams,
} from "./orders-csv-export.ts"

test("orders query keeps every active filter and replaces only pagination", () => {
  const params = ordersQueryParams({
    page: 4,
    itemPerPage: 100,
    search: "LN-42",
    paymentStatus: "paid",
    orderStatus: "COMPLETED",
    deliveryStatus: "DELIVERED",
    is2HoursDelivery: true,
    salesChannel: "online",
    datePreset: "customRange",
    startDate: "2026-10-01",
    endDate: "2026-10-28",
  })

  assert.equal(params.get("page"), "4")
  assert.equal(params.get("itemPerPage"), "100")
  assert.equal(params.get("search"), "LN-42")
  assert.equal(params.get("paymentStatus"), "paid")
  assert.equal(params.get("orderStatus"), "COMPLETED")
  assert.equal(params.get("deliveryStatus"), "DELIVERED")
  assert.equal(params.get("is2HoursDelivery"), "true")
  assert.equal(params.has("salesChannels"), false)
  assert.equal(params.get("salesChannel"), "online")
  assert.equal(params.get("filter"), "customRange")
  assert.equal(params.get("startDate"), "01-10-2026")
  assert.equal(params.get("endDate"), "28-10-2026")
})

test("Excel export serializes the active filters without pagination", () => {
  const params = ordersQueryParams({
    search: " LN-42 ",
    salesChannel: "offline",
    is2HoursDelivery: false,
    datePreset: "singleDay",
    startDate: "2026-10-01",
    endDate: "2026-10-01",
  })

  assert.deepEqual(Object.fromEntries(params), {
    search: "LN-42",
    salesChannel: "offline",
    is2HoursDelivery: "false",
    filter: "customRange",
    startDate: "01-10-2026",
    endDate: "01-10-2026",
  })
})

test("standard delivery sends an explicit false value", () => {
  const params = ordersQueryParams({ page: 1, itemPerPage: 10, is2HoursDelivery: false })
  assert.equal(params.get("is2HoursDelivery"), "false")
})

test("fetches every page when the API reports only a total", async () => {
  const requested = []
  const orders = await fetchAllMatchingOrders(async (page, pageSize) => {
    requested.push([page, pageSize])
    return {
      items: page === 3 ? [{ id: 3 }] : [{ id: page }],
      total: 201,
    }
  }, 100)

  assert.deepEqual(requested, [[1, 100], [2, 100], [3, 100]])
  assert.deepEqual(orders.map((order) => order.id), [1, 2, 3])
})

test("keeps requesting full pages when pagination metadata is absent", async () => {
  const requested = []
  const orders = await fetchAllMatchingOrders(async (page) => {
    requested.push(page)
    return { items: page < 3 ? [{ id: page }, { id: `${page}b` }] : [] }
  }, 2)

  assert.deepEqual(requested, [1, 2, 3])
  assert.equal(orders.length, 4)
})

test("CSV is one sheet with one row per item and repeats order fields", () => {
  const csv = buildOrdersCsv([{
    orderNumber: "LN-42",
    createdAt: "2026-10-28T10:30:00.000Z",
    salesChannels: "online",
    customer: { fullName: "Asha, Stores", phone: "9999999999", email: "asha@example.com" },
    shippingAddress: { addressLine1: "1 Main Road", city: "Pune", state: "MH", postalCode: "411001" },
    items: [
      { quantity: 2, price: 125, productSnapshot: { productName: "Lamp", productVariantName: "Blue", productVariantSKU: "LP-B" } },
      { quantity: 1, price: 50, productVariant: { sku: "OIL-1", product: { name: "Oil" } } },
    ],
    payments: [
      { paymentMethod: "CASH", amount: 100 },
      { paymentMethod: "UPI", amount: 200, transactionId: "upi-1" },
    ],
    paymentStatus: "paid",
    orderStatus: "COMPLETED",
    subTotal: 300,
    grandTotal: 300,
  }])

  const lines = csv.split("\n")
  assert.equal(lines.length, 3)
  assert.match(lines[0], /Order Number,Order Date,Order Time/)
  assert.match(lines[1], /^LN-42,/)
  assert.match(lines[2], /^LN-42,/)
  assert.match(lines[1], /"Asha, Stores"/)
  assert.match(lines[1], /CASH: 100 \| UPI: 200/)
  assert.match(lines[1], /Lamp,Blue,LP-B,2,125,250/)
  assert.match(lines[2], /Oil,,OIL-1,1,50,50/)
})

test("an order without items is still exported", () => {
  const csv = buildOrdersCsv([{ orderNumber: "EMPTY-1", createdAt: "2026-10-28T00:00:00Z" }])
  assert.equal(csv.split("\n").length, 2)
  assert.match(csv, /EMPTY-1/)
})

test("neutralizes spreadsheet formula injection from API text", () => {
  const csv = buildOrdersCsv([{
    orderNumber: "=HYPERLINK(\"https://example.invalid\")",
    createdAt: "2026-10-28T00:00:00Z",
  }])
  assert.match(csv, /^Order Number/)
  assert.match(csv.split("\n")[1], /^"'=HYPERLINK/)
})

test("Orders page exposes the filtered Excel download and retains archive CSV", async () => {
  const source = await readFile(new URL("../app/(app)/orders/page.tsx", import.meta.url), "utf8")
  assert.match(source, /"Export CSV"/)
  assert.match(source, /"Export Excel"/)
  assert.match(source, /buildOrderParams\(\)\.toString\(\)/)
  assert.match(source, /API_ROUTES\.orders\.export/)
  assert.match(source, /response\.blob\(\)/)
  assert.match(source, /filterWorkbookRows\(file, "Order Code"/)
  assert.match(source, /<DatePresetControl/)
})
