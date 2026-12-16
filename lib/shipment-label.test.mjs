import assert from "node:assert/strict"
import { test } from "node:test"

import {
  getShipmentLabelFilename,
  getShipmentLabelHref,
} from "./shipment-label-utils.ts"

test("shipment label filename uses the response header when available", () => {
  assert.equal(
    getShipmentLabelFilename(
      'attachment; filename="delhivery-label.pdf"',
      "ORD-1001",
    ),
    "delhivery-label.pdf",
  )
  assert.equal(getShipmentLabelFilename(null, "ORD-1001"), "ORD-1001-shipment-label.pdf")
})

test("shipment label JSON supports URL and base64 provider payloads", () => {
  assert.equal(
    getShipmentLabelHref({ data: { packages: [{ pdf_download_link: "https://track.delhivery.com/label-a4.pdf" }] } }),
    "https://track.delhivery.com/label-a4.pdf",
  )
  assert.equal(
    getShipmentLabelHref({ data: { labelUrl: "https://cdn.example/label.pdf" } }),
    "https://cdn.example/label.pdf",
  )
  assert.equal(
    getShipmentLabelHref({ label: "data:application/pdf;base64,JVBERi0=" }),
    "data:application/pdf;base64,JVBERi0=",
  )
  assert.equal(
    getShipmentLabelHref({ data: { pdf: "JVBERi0xLjQ=" } }),
    "data:application/pdf;base64,JVBERi0xLjQ=",
  )
})

test("shipment label parsing handles arrays, nested containers and invalid values", () => {
  assert.equal(
    getShipmentLabelHref([{ message: "not a label" }, { result: { url: "https://cdn.example/nested.pdf" } }]),
    "https://cdn.example/nested.pdf",
  )
  assert.equal(getShipmentLabelHref(null), null)
  assert.equal(getShipmentLabelHref(42), null)
  assert.equal(getShipmentLabelHref("not-a-url"), null)
  assert.equal(getShipmentLabelHref({ data: { message: "missing" } }), null)
})
