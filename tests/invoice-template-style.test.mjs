import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { renderInvoiceHtml } from "../lib/invoice-pdf.ts"

const template = readFileSync(new URL("../public/templates/orderInvoice.template.hbs", import.meta.url), "utf8")

test("invoice view uses a flat outer container", () => {
  const invoiceRule = template.match(/\.invoice\s*\{(?<styles>[\s\S]*?)\}/)?.groups?.styles

  assert.ok(invoiceRule, "Expected the invoice template to define the outer .invoice container")
  assert.match(invoiceRule, /border-radius:\s*0\s*;/)
  assert.match(invoiceRule, /box-shadow:\s*none\s*;/)
})

test("invoice item tax columns show each applicable amount and rate", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response(template))
  const rows = [
    { cgstAmount: "1,234.56", cgstPercentage: 1.5, sgstAmount: 0.44, sgstPercentage: 1.5 },
    { cgstAmount: 0, cgstPercentage: 0, sgstAmount: "0.00", sgstPercentage: 0 },
  ]
  const render = (taxFields, itemRows) => renderInvoiceHtml({
    qrCode: "https://example.com/invoice/123",
    templateData: { ...taxFields, itemRows },
  })

  const split = await render({ showItemTax: true, showCgstSgst: true }, rows)
  assert.match(split, /<th class="item-tax">CGST<\/th>\s*<th class="item-tax">SGST<\/th>/)
  const taxCells = [...split.matchAll(/<td class="money item-tax">\s*<svg[^>]*><path[^>]*\/><\/svg>([^\s<]+)\s*<span class="tax-rate">([^<]+)<\/span>\s*<\/td>/g)]
  assert.deepEqual(taxCells.map(([, amount, rate]) => [amount, rate]), [
    ["1,234.56", "1.5%"], ["0.44", "1.5%"], ["0", "0%"], ["0.00", "0%"],
  ])

  for (const [isIgst, label, row] of [
    [true, "IGST", { igstPercentage: 3, igstAmount: "7.50" }],
    [false, "GST", { gstPercentage: 3, gstAmount: "7.50" }],
  ]) {
    const single = await render({ showItemTax: true, showIgst: isIgst }, [row])
    assert.ok(single.includes(`<th class="item-tax">${label}</th>`))
    assert.equal([...single.matchAll(/<td class="money item-tax">/g)].length, 1)
    assert.match(single, /<\/svg>7\.50\s*<span class="tax-rate">3%<\/span>/)
  }

  const taxExempt = await render({}, [{ itemDescription: "Pearl necklace", quantity: 17, unit: "PCS" }])
  assert.match(taxExempt, /<th[^>]*>Rate<\/th>/)
  assert.match(taxExempt, /<th[^>]*>Taxable<\/th>/)
  assert.match(taxExempt, /<td>17<\/td>\s*<td>PCS<\/td>/)
  assert.doesNotMatch(taxExempt, /Quantity:\s*17/)
  assert.doesNotMatch(taxExempt, /<th[^>]*>Discount<\/th>|<td class="money item-tax">/)
})
