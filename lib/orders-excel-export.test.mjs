import assert from "node:assert/strict"
import { test } from "node:test"
import * as XLSX from "xlsx"
import { filterWorkbookRows } from "./filter-workbook-rows.ts"

test("filters matching order codes across Excel sheets and preserves cell formats", async () => {
  const workbook = XLSX.utils.book_new()
  const orders = XLSX.utils.aoa_to_sheet([
    ["Date (IST)", "Order Code", "Amount"],
    [46323.5, "LN-01", 100],
    [46324.5, "LN-02", 200],
    [46325.5, "LN-03", 300],
  ])
  orders.A3.z = "dd mmm yyyy h:mm AM/PM"
  XLSX.utils.book_append_sheet(workbook, orders, "Orders")
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ["Date (IST)", "Order Code", "Amount"],
    [46326.5, "LN-04", 400],
  ]), "Orders 2")
  const input = new Blob([XLSX.write(workbook, { bookType: "xlsx", type: "array" })])

  const filtered = await filterWorkbookRows(input, "Order Code", (code) => code === "LN-02" || code === "LN-04")
  const result = XLSX.read(await filtered.arrayBuffer(), { cellNF: true })
  assert.equal(result.Sheets.Orders["!ref"], "A1:C2")
  assert.equal(result.Sheets.Orders["!autofilter"].ref, "A1:C2")
  assert.equal(result.Sheets.Orders.A2.z, "dd mmm yyyy h:mm AM/PM")
  assert.equal(result.Sheets.Orders.B2.v, "LN-02")
  assert.equal(result.Sheets.Orders.C2.v, 200)
  assert.equal(result.Sheets["Orders 2"].B2.v, "LN-04")
  assert.equal(await filterWorkbookRows(input, "Order Code", (code) => code === "LN-05"), null)
})

test("filters a source summary by name and retains the server's ranks and revenue", async () => {
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ["Rank", "Source", "Orders", "Revenue"],
    [1, "Admin", 12, 3400.5],
    [2, "Instagram", 9, 1650],
    [3, "In-store referral", 4, 870.5],
  ]), "Lead Sources")
  const input = new Blob([XLSX.write(workbook, { bookType: "xlsx", type: "array" })])
  const filtered = await filterWorkbookRows(input, "Source", (name) => name.toLowerCase().includes("referral"))
  const result = XLSX.read(await filtered.arrayBuffer())
  assert.deepEqual(XLSX.utils.sheet_to_json(result.Sheets["Lead Sources"], { header: 1 }), [
    ["Rank", "Source", "Orders", "Revenue"],
    [3, "In-store referral", 4, 870.5],
  ])
  assert.equal(await filterWorkbookRows(input, "Source", () => true), input)
})
