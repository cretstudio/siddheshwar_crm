import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

const detailPage = readFileSync(
  new URL("../app/(app)/orders/[id]/page.tsx", import.meta.url),
  "utf8",
)
const invoicePdf = readFileSync(new URL("./invoice-pdf.ts", import.meta.url), "utf8")

test("order details expose print as the primary split-button action", () => {
  assert.match(detailPage, /<DropdownMenu>/)
  assert.match(detailPage, /handleInvoiceAction\("print"\)/)
  assert.match(detailPage, /Print Invoice/)
  assert.match(detailPage, /aria-label="More invoice actions"/)
  assert.doesNotMatch(detailPage, /window\.open\(order\.invoiceUrl/)
  assert.doesNotMatch(detailPage, /window\.open\("", "_blank"\)/)
  assert.match(detailPage, /printInvoiceHtml\(html\)/)
  assert.match(invoicePdf, /export const printInvoiceHtml/)
})

test("print supports URL-only invoices without opening a visible viewer", () => {
  assert.match(detailPage, /printInvoiceUrl\(order\.invoiceUrl\)/)
  assert.match(invoicePdf, /export const printInvoiceUrl = async \(url: string\)/)
  assert.match(invoicePdf, /frameWindow\.print\(\)/)
  assert.match(invoicePdf, /left: "-10000px"/)
})

test("split-button menu exposes direct invoice download", () => {
  assert.match(detailPage, /<DropdownMenuItem[^>]*onSelect=\{\(\) => void handleInvoiceAction\("download"\)\}/)
  assert.match(detailPage, /Download Invoice/)
  assert.match(detailPage, /initialAction === "download"/)
  assert.match(detailPage, /downloadInvoiceHtml\(html\)/)
  assert.match(detailPage, /downloadInvoiceUrl\(order\.invoiceUrl, order\.orderNumber \|\| order\.id\)/)
  assert.match(invoicePdf, /export const downloadInvoiceHtml/)
  assert.match(invoicePdf, /export const downloadInvoiceUrl/)
  assert.match(invoicePdf, /document\.createElement\("iframe"\)/)
  assert.match(invoicePdf, /type InvoiceInitialAction = "print" \| "download"/)
  assert.match(invoicePdf, /invoice-\$\{initialAction\}/)
})

test("invoice download captures the visible sheet in normal document flow", () => {
  assert.match(invoicePdf, /var source = document\.querySelector\("\.sheet"\);/)
  assert.doesNotMatch(invoicePdf, /source\.style\.position = "absolute"/)
  assert.doesNotMatch(invoicePdf, /source\.style\.visibility = "hidden"/)
})
