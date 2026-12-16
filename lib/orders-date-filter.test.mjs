import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"

import { getOrderDateRange } from "./orders-date-filter.ts"

const ordersPage = readFileSync(
  new URL("../app/(app)/orders/page.tsx", import.meta.url),
  "utf8",
)

test("date presets resolve to inclusive API date ranges", () => {
  const today = new Date(2026, 9, 14, 12)

  assert.deepEqual(getOrderDateRange("today", today), {
    startDate: "2026-10-14",
    endDate: "2026-10-14",
  })
  assert.deepEqual(getOrderDateRange("yesterday", today), {
    startDate: "2026-10-13",
    endDate: "2026-10-13",
  })
  assert.deepEqual(getOrderDateRange("last7Days", today), {
    startDate: "2026-10-08",
    endDate: "2026-10-14",
  })
  assert.deepEqual(getOrderDateRange("last30Days", today), {
    startDate: "2026-09-15",
    endDate: "2026-10-14",
  })
  assert.equal(getOrderDateRange("customRange", today), null)
  assert.equal(getOrderDateRange("singleDay", today), null)
})

test("date selector is in the page header and exposes all backend presets", () => {
  const header = ordersPage.slice(
    ordersPage.indexOf("<header"),
    ordersPage.indexOf("</header>"),
  )
  const filterBar = ordersPage.slice(
    ordersPage.indexOf("{/* Filter Pills Bar */}"),
    ordersPage.indexOf("{loading ?"),
  )

  assert.match(header, /<DatePresetControl/)
  assert.match(header, /preset=\{datePreset\}/)
  assert.match(header, /startDate=\{startDate\}/)
  assert.match(header, /endDate=\{endDate\}/)
  assert.match(header, /onRangeChange=/)
  assert.doesNotMatch(filterBar, /DatePresetControl/)
})

