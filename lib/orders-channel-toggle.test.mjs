import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const ordersPage = readFileSync(
  new URL("../app/(app)/orders/page.tsx", import.meta.url),
  "utf8",
)

test("orders default to all sales channels", () => {
  assert.match(
    ordersPage,
    /useFilterPrefs\(route, "saleChannel", "ALL" as "ALL" \| "online" \| "offline"\)/,
  )
})

test("orders expose all, online and offline in the sales-channel dropdown", () => {
  assert.match(ordersPage, /label="Sales Channel"/)
  assert.match(ordersPage, /value: "ALL", label: "All Channels"/)
  assert.match(ordersPage, /SALE_CHANNEL_OPTIONS\.map/)
})
