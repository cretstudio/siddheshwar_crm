import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const ordersPage = readFileSync(
  new URL("../app/(app)/orders/page.tsx", import.meta.url),
  "utf8",
)

test("archive is available only to super admins", () => {
  assert.match(ordersPage, /isSuperAdminUser\(authUser\)/)
  assert.match(ordersPage, /isSuperAdmin &&[\s\S]*Archive/)
})

test("archive navigation is a right-aligned secondary action in the filter bar", () => {
  const pageHeader = ordersPage.slice(
    ordersPage.indexOf("<header"),
    ordersPage.indexOf("</header>"),
  )
  const filterBar = ordersPage.slice(
    ordersPage.indexOf("{/* Filter Pills Bar */}"),
    ordersPage.indexOf("{archiveMode && !archiveKey ? ("),
  )

  assert.doesNotMatch(pageHeader, /Back to Active Orders|>Archive</)
  assert.match(filterBar, /variant="secondary"/)
  assert.match(filterBar, /className="[^"]*ml-auto[^"]*"/)
  assert.match(filterBar, /archiveMode \? "Back to Active Orders" : "Archive"/)
  assert.doesNotMatch(ordersPage, /role="tablist"|aria-label="Order sections"/)
})

test("archive requests use the protected endpoint and header", () => {
  assert.match(ordersPage, /API_ROUTES\.orders\.archive/)
  assert.match(ordersPage, /headers:\s*\{\s*"X-Archive-Key": archiveKey\s*\}/)
  assert.doesNotMatch(ordersPage, /params\.set\(["']X-Archive-Key["']/)
  assert.doesNotMatch(ordersPage, /localStorage\.(?:getItem|setItem)\(["'][^"']*archive/i)
})

test("archived orders are read-only and identify their deletion time", () => {
  assert.match(ordersPage, /archiveMode\s*\?\s*"Deleted"\s*:\s*"Staff Note"/)
  assert.match(ordersPage, /archived=\{archiveMode\}/)
  assert.match(ordersPage, /!archived && \([\s\S]*OrderActionsMenu/)
})

test("archive has its own page and passcode dialog", () => {
  const archive = readFileSync(new URL("../app/(app)/orders/archive/page.tsx", import.meta.url), "utf8")
  assert.match(archive, /<OrdersPage \/>/)
  assert.match(ordersPage, /ArchiveAccessDialog/)
  assert.match(ordersPage, /router.push\("\/orders\/archive"\)/)
})

test("archive unlock keeps significant spaces and checks the backend before navigation", () => {
  const access = readFileSync(new URL("../components/orders/archive-access.tsx", import.meta.url), "utf8")
  assert.match(access, /"X-Archive-Key": passcode/)
  assert.match(access, /cache: "no-store"/)
  assert.match(access, /if \(!response.ok\)/)
  assert.ok(access.indexOf("if (!response.ok)") < access.indexOf("unlock(passcode)"))
  assert.doesNotMatch(access, /(?:localStorage|sessionStorage)/)
  assert.match(access, /Retry-After/)
  assert.match(access, /access\?\.userId === user\?\.id/)
})
test("archive passcode settings preserve spaces and submit only the new passcode", () => {
  const settings = readFileSync(new URL("../components/settings/ArchivePasscodeSettings.tsx", import.meta.url), "utf8")
  assert.match(settings, /newPasscode: archivePasscode/)
  assert.match(settings, /!archivePasscode.trim\(\)/)
  assert.match(settings, /archivePasscode !== archivePasscodeConfirmation/)
  assert.doesNotMatch(settings, /oldPasscode:/)
})

test("desktop and mobile archived orders open read-only details from archive data", () => {
  assert.match(ordersPage, /setArchivedOrder\(order\)/)
  assert.equal((ordersPage.match(/View details/g) || []).length, 2)
  assert.match(ordersPage, /ArchivedOrderDetails/)
  const detail = ordersPage.slice(ordersPage.indexOf("function ArchivedOrderDetails"), ordersPage.indexOf("function SummaryCard"))
  assert.match(detail, /order.items.map/)
  assert.match(detail, /rawOrder\?\.payments/)
  assert.doesNotMatch(detail, /apiFetch|OrderActionsMenu|FulfillmentDialog/)
})

test("deletion requires a fresh passcode and sends it in the protected header", () => {
  const action = ordersPage.slice(ordersPage.indexOf("function OrderActionsMenu"), ordersPage.indexOf("type FulfillmentStep"))
  assert.match(action, /canDelete = isSuperAdminUser\(authUser\)/)
  assert.match(action, /"X-Archive-Key": deletePasscode/)
  assert.match(action, /type="password"/)
  assert.match(action, /deletePasscode.length < 8/)
  assert.match(action, /setDeletePasscode\(""\)/)
  assert.match(action, /Retry-After/)
  assert.doesNotMatch(action, /permanent and cannot/)
})

test("delete passcode is isolated from credential autofill and cannot implicitly submit", () => {
  const action = ordersPage.slice(ordersPage.indexOf("function OrderActionsMenu"), ordersPage.indexOf("type FulfillmentStep"))
  assert.match(action, /<form autoComplete="off" onSubmit=\{\(event\) => event.preventDefault\(\)\}/)
  assert.match(action, /name="order-deletion-passcode" autoComplete="new-password"/)
  assert.match(action, /AlertDialogAction\s+type="button"/)
  assert.match(ordersPage, /type="search"\s+name="order-search"/)
})
