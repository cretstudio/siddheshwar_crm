import { test } from "node:test"
import assert from "node:assert/strict"
import {
  formatNeedsActionCount,
  needsActionCountForGroup,
  needsActionCountForUrl,
  normalizeNeedsActionCounts,
  shouldRequestNeedsActionCount,
} from "./needs-action-counts.ts"

const counts = normalizeNeedsActionCounts({
  total: 42,
  orders: 12,
  returns: 8,
  videoConsultations: 6,
  tryAtHome: 10,
  contactRequests: 6,
  twoHourDelivery: 4,
})

test("maps API counts only to their intended navigation destinations", () => {
  assert.equal(needsActionCountForUrl(counts, "/orders"), 12)
  assert.equal(needsActionCountForUrl(counts, "/orders/cancellation-requests"), 0)
  assert.equal(needsActionCountForUrl(counts, "/returns"), 8)
  assert.equal(needsActionCountForUrl(counts, "/video-consultations"), 6)
  assert.equal(needsActionCountForUrl(counts, "/try-at-home"), 10)
  assert.equal(needsActionCountForUrl(counts, "/contact-requests"), 6)
  assert.equal(needsActionCountForUrl(counts, "/self-delivery"), 4)
  assert.equal(needsActionCountForUrl(counts, "/products"), 0)
})

test("aggregates counts for collapsed navigation groups", () => {
  assert.equal(needsActionCountForGroup(counts, ["/orders", "/orders/cancellation-requests", "/returns"]), 20)
  assert.equal(needsActionCountForGroup(counts, ["/video-consultations", "/try-at-home", "/contact-requests"]), 22)
  assert.equal(needsActionCountForGroup(counts, ["/inventory"]), 0)
})

test("normalizes invalid values and caps large badge labels", () => {
  const normalized = normalizeNeedsActionCounts({
    orders: -2,
    returns: "4.9",
    tryAtHome: Number.NaN,
    twoHourDelivery: "7.8",
  })
  assert.equal(normalized.orders, 0)
  assert.equal(normalized.returns, 4)
  assert.equal(normalized.tryAtHome, 0)
  assert.equal(normalized.twoHourDelivery, 7)
  assert.equal(formatNeedsActionCount(100), "99+")
})

test("requests the count only once per eligible sidebar visit", () => {
  assert.equal(shouldRequestNeedsActionCount(false, false), false)
  assert.equal(shouldRequestNeedsActionCount(true, false), true)
  assert.equal(shouldRequestNeedsActionCount(true, true), false)
})
