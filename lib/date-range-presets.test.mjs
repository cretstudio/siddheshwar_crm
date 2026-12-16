import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

import {
  DATE_RANGE_PRESET_OPTIONS,
  resolveDateRangePreset,
  resolveSalesReportPreset,
} from "./date-range-presets.ts"

test("the shared preset list contains every required date choice in order", () => {
  assert.deepEqual(
    DATE_RANGE_PRESET_OPTIONS.map(({ value, label }) => ({ value, label })),
    [
      { value: "allTime", label: "All Time" },
      { value: "today", label: "Today" },
      { value: "yesterday", label: "Yesterday" },
      { value: "last7Days", label: "Last 7 Days" },
      { value: "last30Days", label: "Last 30 Days" },
      { value: "singleDay", label: "Single Day" },
      { value: "customRange", label: "Custom Range" },
    ],
  )
})

test("resolves fixed presets using inclusive calendar days", () => {
  const today = "2026-10-28"
  assert.equal(resolveDateRangePreset("allTime", today), null)
  assert.deepEqual(resolveDateRangePreset("today", today), { startDate: today, endDate: today })
  assert.deepEqual(resolveDateRangePreset("yesterday", today), { startDate: "2026-10-27", endDate: "2026-10-27" })
  assert.deepEqual(resolveDateRangePreset("last7Days", today), { startDate: "2026-10-22", endDate: today })
  assert.deepEqual(resolveDateRangePreset("last30Days", today), { startDate: "2026-09-29", endDate: today })
})

test("single-day and custom presets use only complete applied picker values", () => {
  assert.deepEqual(resolveDateRangePreset("singleDay", "2026-10-28", "2026-10-05", "2026-10-08"), { startDate: "2026-10-05", endDate: "2026-10-05" })
  assert.deepEqual(resolveDateRangePreset("customRange", "2026-10-28", "2026-10-05", "2026-10-08"), { startDate: "2026-10-05", endDate: "2026-10-08" })
  assert.equal(resolveDateRangePreset("customRange", "2026-10-28", "2026-10-05", ""), null)
})

test("sales report presets use the same resolved dates on every page", () => {
  const today = "2026-10-28"
  assert.deepEqual(resolveSalesReportPreset("allTime", today), { filter: "ALL", startDate: "", endDate: "" })
  assert.deepEqual(resolveSalesReportPreset("today", today), { filter: "TODAY", startDate: "", endDate: "" })
  assert.deepEqual(resolveSalesReportPreset("yesterday", today), { filter: "CUSTOM", startDate: "2026-10-27", endDate: "2026-10-27" })
  assert.deepEqual(resolveSalesReportPreset("last7Days", today), { filter: "CUSTOM", startDate: "2026-10-22", endDate: today })
  assert.deepEqual(resolveSalesReportPreset("customRange", today, "2026-10-01", "2026-10-08"), { filter: "CUSTOM", startDate: "2026-10-01", endDate: "2026-10-08" })
})

test("dashboard sales sections use one exact Asia/Kolkata date range", () => {
  const source = readFileSync(new URL("../app/(app)/dashboard/page.tsx", import.meta.url), "utf8")
  assert.match(source, /CompactPaymentBreakdown/)
  assert.match(source, /resolveDateRangePreset\(dateRange/)
  assert.match(source, /salesReportQuery\("CUSTOM", range\.startDate, range\.endDate\)/)
  assert.match(source, /Payment Breakdown/)
  assert.match(source, /API_ROUTES\.reports\.base/)
})

test("every page with a custom date preset uses the shared control", () => {
  const pages = [
    "../app/(app)/orders/page.tsx",
    "../app/(app)/orders/returns/page.tsx",
    "../app/(app)/dashboard/page.tsx",
    "../app/(app)/sales-performance/page.tsx",
    "../app/(app)/reports/sales/page.tsx",
    "../app/(app)/reports/inventory/page.tsx",
    "../app/(app)/reports/customers/page.tsx",
    "../app/(app)/sales/page.tsx",
  ]

  for (const page of pages) {
    const source = readFileSync(new URL(page, import.meta.url), "utf8")
    assert.match(source, /<DatePresetControl/, `${page} must use DatePresetControl`)
  }
})

test("orders custom range is one atomic range picker", () => {
  const source = readFileSync(new URL("../app/(app)/orders/page.tsx", import.meta.url), "utf8")
  assert.doesNotMatch(source, /orders-start-date|orders-end-date/)
  assert.match(source, /onRangeChange=\{\(from, to\)/)
})
