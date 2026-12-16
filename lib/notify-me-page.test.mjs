import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"

test("navigation exposes Restock Requests in Operations", async () => {
  const source = await readFile(new URL("./navigation.ts", import.meta.url), "utf8")
  assert.match(source, /title: "Restock Requests"/)
  assert.match(source, /url: "\/notify-me"/)
})

test("variant summary page presents notify-me product variants", async () => {
  const source = await readFile(new URL("../app/(app)/notify-me/page.tsx", import.meta.url), "utf8")
  assert.match(source, /Notify Me Requests/)
  assert.match(source, /buildNotifyMeListUrl/)
  assert.match(source, /View Requests/)
  assert.match(source, /TablePagination/)
  assert.match(source, /<TableHead>Image<\/TableHead>/)
  assert.match(source, /ImageLightbox/)
  assert.match(source, /Open image preview/)
  assert.match(source, /Sort product variants/)
  assert.match(source, /A to Z/)
  assert.match(source, /Z to A/)
  assert.match(source, /Newest to Oldest/)
  assert.match(source, /Oldest to Newest/)
  assert.match(source, /Highest Requests/)
  assert.match(source, /Lowest Requests/)
  assert.match(source, /<TableHead>Latest Request<\/TableHead>/)
  assert.match(source, /buildNotifyMeDetailUrl\(variant\.id, \{ page: 1, itemPerPage: 1, sortBy: "new_to_old" \}\)/)
  assert.match(source, /getLatestNotifyMeRequestDate/)
  assert.match(source, /useFilterPrefs\(route, "sortBy", "new_to_old" as NotifyMeListSort\)/)
  assert.doesNotMatch(source, /Requests on This Page/)
  assert.doesNotMatch(source, /Requested Variants/)
})

test("variant detail page lists customer queries and marks the variant notified", async () => {
  const source = await readFile(new URL("../app/(app)/notify-me/[productVariantId]/page.tsx", import.meta.url), "utf8")
  assert.match(source, /Customer Requests/)
  assert.match(source, /buildNotifyMeDetailUrl/)
  assert.match(source, /getNotifyMeMarkNotifiedUrl/)
  assert.match(source, /Mark as Notified/)
  assert.match(source, /apiCall/)
  assert.match(source, /getNotifyMeMarkNotifiedUrl\(pendingNotification\.id\)/)
  assert.match(source, /setPendingNotification\(request\)/)
  assert.doesNotMatch(source, /getNotifyMeMarkNotifiedUrl\(productVariantId\)/)
  assert.doesNotMatch(source, /<TableHead>Customer<\/TableHead>/)
  assert.doesNotMatch(source, /request\.customerName/)
})
