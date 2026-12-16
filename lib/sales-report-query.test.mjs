import { test } from "node:test"
import assert from "node:assert/strict"
import { indiaReportDate, previousReportDate, salesReportQuery } from "./sales-report-query.ts"

test("report day follows India rather than the browser timezone", () => {
  assert.equal(indiaReportDate(new Date("2026-10-25T19:00:00Z")), "2026-10-26")
})
test("yesterday crosses month, year, and leap-day boundaries", () => {
  assert.equal(previousReportDate("2026-01-01"), "2025-12-31")
  assert.equal(previousReportDate("2028-03-01"), "2028-02-29")
})
test("presets send only the filter", () => {
  assert.equal(salesReportQuery("THIS_MONTH", "2026-01-01", "2026-01-02").query, "filter=THIS_MONTH")
  assert.equal(salesReportQuery("ALL").query, "filter=ALL")
})
test("custom includes future dates and up to 366 inclusive days", () => {
  assert.equal(salesReportQuery("CUSTOM", "2028-01-01", "2028-12-31").error, null)
  assert.equal(salesReportQuery("CUSTOM", "2028-01-01", "2029-01-01").query, null)
  assert.equal(salesReportQuery("CUSTOM", "2030-01-01", "2030-01-01").error, null)
})
test("invalid, reversed and pre-epoch dates are rejected", () => {
  for (const [start, end] of [["", "2026-01-01"], ["2026-02-30", "2026-03-01"], ["2026-02-02", "2026-02-01"], ["1969-12-31", "1970-01-01"]]) assert.ok(salesReportQuery("CUSTOM", start, end).error)
})
