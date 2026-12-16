import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import { formatOrderPhone } from "./order-phone-display.ts"

test("shows the backend placeholder phone number as a dash", () => {
  assert.equal(formatOrderPhone("0000000000"), "-")
  assert.equal(formatOrderPhone(" 0000000000 "), "-")
})

test("preserves real phone numbers and empty values", () => {
  assert.equal(formatOrderPhone("+91 98765 43210"), "+91 98765 43210")
  assert.equal(formatOrderPhone("0000000001"), "0000000001")
  assert.equal(formatOrderPhone(null), "")
  assert.equal(formatOrderPhone(undefined), "")
})

test("all order pages normalize backend customer phone displays", () => {
  const ordersPage = readFileSync(
    new URL("../app/(app)/orders/page.tsx", import.meta.url),
    "utf8",
  )
  const detailPage = readFileSync(
    new URL("../app/(app)/orders/[id]/page.tsx", import.meta.url),
    "utf8",
  )
  const returnsPage = readFileSync(
    new URL("../app/(app)/orders/returns/page.tsx", import.meta.url),
    "utf8",
  )

  assert.match(ordersPage, /formatOrderPhone\(rawMobileNumber\)/)
  assert.match(detailPage, /formatOrderPhone\(address\?\.phone\)/)
  assert.match(detailPage, /formatOrderPhone\(customer\.phone\)/)
  assert.match(detailPage, /formatOrderPhone\(billing\.contactPhone\)/)
  assert.match(returnsPage, /formatOrderPhone\(customer\?\.phone\)/)
})
