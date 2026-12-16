import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import test from "node:test"

const appRoot = new URL("../app/(app)/", import.meta.url)

test("order detail routes are not shadowed by a root catch-all page", () => {
  assert.equal(existsSync(new URL("orders/[id]/page.tsx", appRoot)), true)
  assert.equal(existsSync(new URL("[...comingSoon]/page.tsx", appRoot)), false)
})
