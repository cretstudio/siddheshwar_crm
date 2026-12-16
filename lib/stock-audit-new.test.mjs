import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const pageSource = readFileSync(new URL("../app/(app)/stock-audits/new/page.tsx", import.meta.url), "utf8")

test("all-scope category selector is labelled All categories", () => {
  assert.match(pageSource, /All categories/)
  assert.doesNotMatch(pageSource, /All subcategories/)
})
