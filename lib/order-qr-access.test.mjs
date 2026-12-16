import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

const orderPage = readFileSync(new URL("../app/(app)/orders/[id]/page.tsx", import.meta.url), "utf8")
const appLayout = readFileSync(new URL("../app/(app)/layout.tsx", import.meta.url), "utf8")
const loginPage = readFileSync(new URL("../app/admin/login/page.tsx", import.meta.url), "utf8")
const authHook = readFileSync(new URL("../hooks/use-auth.tsx", import.meta.url), "utf8")

test("order access errors distinguish an expired session from a forbidden account", () => {
  assert.match(orderPage, /status === 401/)
  assert.match(orderPage, /Your session has expired or you are not logged in\. Please log in again to view this invoice\./)
  assert.match(orderPage, /status === 403/)
  assert.match(orderPage, /This order belongs to a different account or your account does not have permission to view it\./)
})

test("unauthenticated QR visits explain why login is required", () => {
  assert.match(appLayout, /reason=login-required/)
  assert.match(appLayout, /callbackUrl=/)
  assert.match(authHook, /reason=session-expired/)
  assert.match(loginPage, /new URLSearchParams\(window\.location\.search\)/)
  assert.match(loginPage, /Your session has expired or you are not logged in\. Please log in again to continue\./)
})
