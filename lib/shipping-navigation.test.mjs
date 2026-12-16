import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import {
  buildShippingSearchHref,
  getShippingSearchFromParams,
} from "./shipping-navigation.ts"

test("builds a shipping URL with the order number safely encoded", () => {
  assert.equal(
    buildShippingSearchHref("ORD-261010-0003"),
    "/shipping?search=ORD-261010-0003",
  )
  assert.equal(
    buildShippingSearchHref("  ORD / 42  "),
    "/shipping?search=ORD%20%2F%2042",
  )
})

test("reads and trims the shipping search query", () => {
  assert.equal(
    getShippingSearchFromParams(new URLSearchParams("search=%20ORD-42%20")),
    "ORD-42",
  )
  assert.equal(getShippingSearchFromParams(new URLSearchParams()), "")
})

test("orders action and shipping page use the shared navigation contract", () => {
  const ordersPage = readFileSync(
    new URL("../app/(app)/orders/page.tsx", import.meta.url),
    "utf8",
  )
  const shippingPage = readFileSync(
    new URL("../app/(app)/shipping/page.tsx", import.meta.url),
    "utf8",
  )

  assert.match(ordersPage, /Shipping Details/)
  assert.match(ordersPage, /buildShippingSearchHref\(order\.orderNumber\)/)
  assert.match(shippingPage, /useSearchParams\(\)/)
  assert.match(shippingPage, /getShippingSearchFromParams\(searchParams\)/)
})
