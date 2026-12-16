import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import {
  formatCustomerDateTime,
  formatCustomerPhone,
} from "./customer-detail-display.ts"

test("formats the country code with the primary phone", () => {
  assert.equal(formatCustomerPhone("+91", "9603139421", "9000000000"), "+91 9603139421")
  assert.equal(formatCustomerPhone("+91", "0000000000", undefined), "-")
})

test("uses mobileNumber when phone is missing and avoids repeating an existing code", () => {
  assert.equal(formatCustomerPhone("+91", undefined, "9603139421"), "+91 9603139421")
  assert.equal(formatCustomerPhone("+91", "+91 9603139421", undefined), "+91 9603139421")
})

test("returns a clear fallback when no phone is available", () => {
  assert.equal(formatCustomerPhone("+91", undefined, undefined), "No phone")
})

test("formats full timestamps and rejects invalid dates", () => {
  const formatted = formatCustomerDateTime("2026-09-13T17:10:40.213Z")
  assert.match(formatted, /2026/)
  assert.match(formatted, /\d{1,2}:\d{2}/)
  assert.equal(formatCustomerDateTime("invalid"), "-")
  assert.equal(formatCustomerDateTime(undefined), "-")
})

test("does not render fields excluded from the customer profile", () => {
  const pageSource = readFileSync(new URL("../app/(app)/customers/[id]/page.tsx", import.meta.url), "utf8")

  assert.doesNotMatch(pageSource, /label="Referred Customer"/)
  assert.doesNotMatch(pageSource, /label="Role"/)
  assert.doesNotMatch(pageSource, /Role Description/)
  assert.doesNotMatch(pageSource, /label="Last Updated"/)
})

test("links customer order numbers to their order detail pages", () => {
  const pageSource = readFileSync(new URL("../app/(app)/customers/[id]/page.tsx", import.meta.url), "utf8")

  assert.match(pageSource, /href=\{`\/orders\/\$\{encodeURIComponent\(order\.id\)\}`\}/)
})
