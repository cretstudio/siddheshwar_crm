import assert from "node:assert/strict"
import { registerHooks } from "node:module"
import test from "node:test"

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/store/auth-slice") {
      return nextResolve(new URL("./store/auth-slice.ts", import.meta.url).href, context)
    }
    return nextResolve(specifier, context)
  },
})
const { canAccessRouteByUser, filterNavigationByUser } = await import("./navigation.ts")
hooks.deregister()

const userWithAccess = (...elements) => ({
  id: "custom-admin",
  role: {
    name: "Custom role",
    permissions: elements.map((accessElement) => ({ accessElement })),
  },
})

test("parent permissions grant sidebar and direct access to child pages", () => {
  const childrenByModule = {
    Administration: ["/employees", "/roles-permissions", "/settings/store", "/gst", "/service-areas"],
    Sales: ["/orders", "/orders/cancellation-requests", "/sales-performance", "/lead-sources/performance"],
    "Bank Accounts": ["/bank-accounts"],
    Expenses: ["/expenses", "/expenses/categories"],
    Reports: ["/reports/sales", "/reports/customers"],
  }

  for (const [module, children] of Object.entries(childrenByModule)) {
    const user = userWithAccess(module)
    const links = filterNavigationByUser(user).groups.flatMap(({ items }) => items.map(({ url }) => url))
    for (const path of children) {
      assert.ok(links.includes(path), `${module} sidebar includes ${path}`)
      assert.ok(canAccessRouteByUser(user, path), `${module} grants access to ${path}`)
      assert.equal(canAccessRouteByUser(userWithAccess(), path), false, `${path} requires module access`)
    }
  }
})

test("a child-only permission grants access to its own routes", () => {
  const expensesReader = userWithAccess("expense-read")
  assert.ok(canAccessRouteByUser(expensesReader, "/expenses"))
  assert.equal(canAccessRouteByUser(expensesReader, "/expenses/categories"), false)

  const leadSourcesUser = userWithAccess("Lead Sources")
  assert.ok(canAccessRouteByUser(leadSourcesUser, "/lead-sources/performance"))
  assert.equal(canAccessRouteByUser(leadSourcesUser, "/sales-performance"), false)
})

test("the /reports alias uses Sales access and its sibling report routes use Reports access", () => {
  const salesUser = userWithAccess("Sales")
  const reportsUser = userWithAccess("Reports")
  assert.ok(canAccessRouteByUser(salesUser, "/reports"))
  assert.equal(canAccessRouteByUser(reportsUser, "/reports"), false)
  assert.ok(canAccessRouteByUser(reportsUser, "/reports/sales"))
  assert.equal(canAccessRouteByUser(salesUser, "/reports/sales"), false)
})
