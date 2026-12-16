import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

test("referral program summary omits the qualification rule", () => {
  const source = readFileSync(
    new URL("../app/(app)/referrals/page.tsx", import.meta.url),
    "utf8",
  )

  assert.doesNotMatch(source, /Qualification Rule/)
  assert.doesNotMatch(source, /First 5 Successful Purchases/)
})
