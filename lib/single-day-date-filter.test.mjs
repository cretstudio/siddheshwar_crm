import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8")

const calendar = read("../components/date-range-filter.tsx")
const orders = read("../app/(app)/orders/page.tsx")
const returns = read("../app/(app)/orders/returns/page.tsx")
const dashboard = read("../app/(app)/dashboard/page.tsx")
const sales = read("../app/(app)/sales/page.tsx")

test("shared calendar exposes explicit single-day selection", () => {
  assert.match(calendar, /selectionMode\?: "range" \| "single"/)
  assert.match(calendar, /selectionMode === "single"/)
  assert.match(calendar, /mode="single"/)
  assert.match(calendar, /setDraftFrom\(value\)[\s\S]*setDraftTo\(value\)/)
})

test("single-day selection completes on the first click, including the already selected day", () => {
  assert.match(calendar, /mode="single"[\s\S]*required/)
  assert.match(
    calendar,
    /handleSingleSelect = \(date: Date \| undefined, triggerDate: Date\)[\s\S]*date \?\? triggerDate/,
  )
})

test("single-day selection auto-applies and closes without an Apply footer", () => {
  assert.match(
    calendar,
    /handleSingleSelect = \(date: Date \| undefined, triggerDate: Date\)[\s\S]*onChange\(value, value\)[\s\S]*setOpen\(false\)/,
  )
  assert.match(calendar, /selectionMode === "range" \? \([\s\S]*<RangeStatus/)
})

test("every date-range dropdown includes Single day and opens the single calendar", () => {
  for (const [name, source] of Object.entries({ orders, returns, dashboard, sales })) {
    assert.match(source, /Single day/, `${name} is missing the Single day option`)
    assert.match(source, /selectionMode=(?:"single"|\{[^}]*"single"[^}]*\})/, `${name} is missing the single-date calendar`)
  }
})

test("single-day requests use the existing custom range contract", () => {
  assert.match(orders, /datePreset === "singleDay"[\s\S]*"customRange"/)
  assert.match(dashboard, /single: "CUSTOM"/)
  assert.match(sales, /statsPeriod === "single" \? "custom"/)
})
