import { test } from "node:test"
import assert from "node:assert/strict"
import { fetchAllPages } from "./fetch-all-pages.ts"

test("fetches every reported page and preserves page order", async () => {
  const requested = []
  const items = await fetchAllPages(async (page) => {
    requested.push(page)
    return { items: [`page-${page}`], pages: 3 }
  })

  assert.deepEqual(items, ["page-1", "page-2", "page-3"])
  assert.deepEqual(requested.sort(), [1, 2, 3])
})

test("does not request extra pages for a single-page result", async () => {
  let calls = 0
  const items = await fetchAllPages(async () => {
    calls += 1
    return { items: ["only"], pages: 1 }
  })

  assert.deepEqual(items, ["only"])
  assert.equal(calls, 1)
})
