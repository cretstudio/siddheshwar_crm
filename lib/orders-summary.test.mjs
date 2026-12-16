import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const ordersPage = readFileSync(
  new URL("../app/(app)/orders/page.tsx", import.meta.url),
  "utf8",
)

test("orders renders exactly three count and amount KPI cards", () => {
  assert.match(ordersPage, /label: "Total Orders"[\s\S]*amount: stats \? currency\.format\(stats\.totalRevenue\)/)
  assert.match(ordersPage, /label: "Online Orders"[\s\S]*amount: stats \? currency\.format\(stats\.onlineRevenue\)/)
  assert.match(ordersPage, /label: "Offline Orders"[\s\S]*amount: stats \? currency\.format\(stats\.offlineRevenue\)/)
  assert.doesNotMatch(ordersPage, /label: "Total Revenue"/)
})

test("date range is sent to both orders and stats APIs", () => {
  assert.match(ordersPage, /ordersQueryParams\(\{[\s\S]*?datePreset,\s*startDate,\s*endDate,/)
  assert.match(ordersPage, /statsParams\.set\("startDate", effectiveStartDate\)/)
  assert.match(ordersPage, /statsParams\.set\("endDate", effectiveEndDate\)/)
})
