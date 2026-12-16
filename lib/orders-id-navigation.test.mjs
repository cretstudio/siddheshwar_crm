import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

const ordersPage = readFileSync(
  new URL("../app/(app)/orders/page.tsx", import.meta.url),
  "utf8",
)

test("desktop and mobile order IDs open the order view", () => {
  const orderIdActions = ordersPage.match(/aria-label=\{`View order \$\{order\.orderNumber\}`\}/g) || []

  assert.equal(orderIdActions.length, 2)
  assert.match(ordersPage, /onClick=\{onView\}/)
})
