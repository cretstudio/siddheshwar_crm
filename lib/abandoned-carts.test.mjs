import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

import {
  buildAbandonedCartsQuery,
  formatAbandonedDateTime,
  formatCartMoney,
  formatCartQuantity,
  productDetailHref,
} from "./abandoned-carts.ts"

test("builds the documented abandoned-cart query and trims customer search", () => {
  const query = buildAbandonedCartsQuery({
    page: 3,
    itemPerPage: 20,
    search: "  priya@example.com  ",
    abandonedSinceFrom: "2026-10-01",
    abandonedSinceTo: "2026-10-31",
  })

  assert.equal(
    query.toString(),
    "page=3&itemPerPage=20&search=priya%40example.com&abandonedSinceFrom=2026-10-01&abandonedSinceTo=2026-10-31",
  )
})

test("omits empty optional filters from the abandoned-cart query", () => {
  const query = buildAbandonedCartsQuery({
    page: 1,
    itemPerPage: 10,
    search: "   ",
    abandonedSinceFrom: "",
    abandonedSinceTo: "",
  })

  assert.equal(query.toString(), "page=1&itemPerPage=10")
})

test("formats decimal quantities without discarding fractional units", () => {
  assert.equal(formatCartQuantity("2.50"), "2.5")
  assert.equal(formatCartQuantity("4.00"), "4")
  assert.equal(formatCartQuantity("unavailable"), "0")
})

test("formats cart totals using each row currency", () => {
  assert.equal(formatCartMoney("4999.00", "INR"), "₹4,999.00")
  assert.equal(formatCartMoney("12.50", "USD"), "$12.50")
  assert.equal(formatCartMoney("invalid", "not-a-currency"), "not-a-currency 0.00")
})

test("formats activity timestamps for the Indian admin locale", () => {
  assert.equal(formatAbandonedDateTime("2026-11-01T20:36:15.179Z"), "02/11/2026, 02:06")
  assert.equal(formatAbandonedDateTime("invalid"), "Unavailable")
})

test("builds safe product detail links for abandoned cart items", () => {
  assert.equal(productDetailHref("product-uuid"), "/products/product-uuid")
  assert.equal(productDetailHref("  pearl / necklace  "), "/products/pearl%20%2F%20necklace")
  assert.equal(productDetailHref("   "), null)
})

test("navigation and page source preserve the abandoned-cart product contract", () => {
  const navigation = readFileSync(new URL("./navigation.ts", import.meta.url), "utf8")
  const routes = readFileSync(new URL("./api-routes.ts", import.meta.url), "utf8")
  const page = readFileSync(new URL("../app/(app)/abandoned-carts/page.tsx", import.meta.url), "utf8")

  const operationsStart = navigation.indexOf('title: "Operations"')
  const notificationsStart = navigation.indexOf('title: "Notifications"')
  assert.ok(operationsStart >= 0 && notificationsStart > operationsStart)
  assert.match(
    navigation.slice(operationsStart, notificationsStart),
    /title: "Abandoned Carts"[\s\S]*url: "\/abandoned-carts"[\s\S]*accessElements: \["Operations", "abandoned-cart-view"\]/,
  )
  const salesStart = navigation.indexOf('title: "Sales"')
  const selfDeliveryStart = navigation.indexOf('title: "Self Delivery"')
  assert.doesNotMatch(navigation.slice(salesStart, selfDeliveryStart), /\/abandoned-carts/)
  assert.match(routes, /abandonedCarts: "\/v1\/admin\/abandoned-carts"/)
  assert.match(page, /<DatePresetControl/)
  assert.match(page, /View details/)
  assert.doesNotMatch(page, /<TableHead>Products<\/TableHead>/)
  assert.doesNotMatch(page, /Qty \{formatCartQuantity\(cart\.totalQuantity\)\}/)
  assert.match(page, /<SheetTitle>Cart details<\/SheetTitle>/)
  assert.match(page, />Customer details</)
  assert.match(page, />Cart details</)
  assert.match(
    page,
    /href=\{`\/customers\/\$\{encodeURIComponent\(cart\.customerId\)\}`\}/,
  )
  assert.match(page, /<CartProducts cart=\{cart\} \/>/)
  assert.match(page, /cart\.items \|\| \[\]/)
  for (const field of ["productName", "productVariantName", "sku", "imageUrl", "quantity", "unitPrice", "lineTotal"]) {
    assert.match(page, new RegExp(`item\\.${field}`), `product details must render ${field}`)
  }
  assert.match(page, /productDetailHref\(item\.productId\)/)
  assert.match(page, /No product details available/)
  assert.match(page, /Last Cart Update/)
  assert.doesNotMatch(page, /Last activity|Abandoned for|formatAbandonedDuration|\bIST\b/)
  assert.match(page, /No abandoned carts right now\./)
  assert.match(page, /No abandoned carts match these filters\./)
  assert.match(page, /You do not have permission to view abandoned carts\./)
})
