import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"

import {
  buildCancellationRequestsQuery,
  normalizeCancellationRequestsResponse,
} from "./order-cancellation-requests.ts"

test("builds the documented cancellation request query", () => {
  assert.equal(buildCancellationRequestsQuery({
    page: 2,
    itemPerPage: 20,
    fromDate: "2026-11-01",
    toDate: "2026-11-08",
    search: "  LN-100  ",
    order: "asc",
  }).toString(), "page=2&itemPerPage=20&fromDate=2026-11-01&toDate=2026-11-08&search=LN-100&order=asc")
})

test("applies defaults and omits empty optional parameters", () => {
  assert.equal(
    buildCancellationRequestsQuery({}).toString(),
    "page=1&itemPerPage=10&order=desc",
  )
})

test("validates pagination, paired dates, search length, and sort order", () => {
  assert.throws(() => buildCancellationRequestsQuery({ page: 0 }), /at least 1/)
  assert.throws(() => buildCancellationRequestsQuery({ itemPerPage: 101 }), /between 1 and 100/)
  assert.throws(() => buildCancellationRequestsQuery({ fromDate: "2026-11-01" }), /provided together/)
  assert.throws(() => buildCancellationRequestsQuery({ search: "x".repeat(201) }), /at most 200/)
  assert.throws(() => buildCancellationRequestsQuery({ order: "newest" }), /asc or desc/)
})

test("normalizes flat and nested response envelopes", () => {
  const request = { id: "order-1", orderNumber: "LN-1" }
  assert.deepEqual(normalizeCancellationRequestsResponse({
    data: [request], total: 1, pages: 1, currentPage: 1, itemPerPage: 20,
  }, 1, 20), { requests: [request], total: 1, pages: 1, currentPage: 1, itemPerPage: 20 })
  assert.deepEqual(normalizeCancellationRequestsResponse({
    data: { orders: [request], totalCount: 1, totalPages: 1, page: 1, limit: 10 },
  }, 1, 10), { requests: [request], total: 1, pages: 1, currentPage: 1, itemPerPage: 10 })
})

test("the cancellation queue uses the endpoint and links requests to order review", async () => {
  const source = await readFile(new URL("../app/(app)/orders/cancellation-requests/page.tsx", import.meta.url), "utf8")
  assert.match(source, /API_ROUTES\.orders\.cancellationRequests/)
  assert.match(source, /buildCancellationRequestsQuery/)
  assert.match(source, /DatePresetControl/)
  assert.match(source, /TablePagination/)
  assert.match(source, /`\/orders\/\$\{encodeURIComponent\(request\.id\)\}`/)
})

test("Sales navigation exposes the cancellation request queue", async () => {
  const source = await readFile(new URL("./navigation.ts", import.meta.url), "utf8")
  assert.match(source, /title: "Cancellation Requests"[\s\S]*url: "\/orders\/cancellation-requests"/)
})
