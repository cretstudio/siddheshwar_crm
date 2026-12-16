import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import { formatAdminPhone } from "./admin-phone-display.ts"

test("admin phone display replaces only the backend placeholder", () => {
  assert.equal(formatAdminPhone("0000000000"), "-")
  assert.equal(formatAdminPhone(" 0000000000 "), "-")
  assert.equal(formatAdminPhone("+91 98765 43210"), "+91 98765 43210")
  assert.equal(formatAdminPhone("0000000001"), "0000000001")
  assert.equal(formatAdminPhone(null), "")
})

test("admin phone display supports caller-selected empty labels", () => {
  assert.equal(formatAdminPhone(undefined, "—"), "—")
  assert.equal(formatAdminPhone("", "No phone"), "No phone")
  assert.equal(formatAdminPhone("0000000000", "No phone"), "-")
})

test("admin phone surfaces use the shared placeholder formatter", () => {
  const files = [
    "../components/header-search.tsx",
    "../components/lead-management-page.tsx",
    "../components/receipt/ReceiptTemplate.tsx",
    "../app/(app)/contact-requests/page.tsx",
    "../app/(app)/customers/page.tsx",
    "../app/(app)/customers/[id]/page.tsx",
    "../app/(app)/customers/components/SendSmsDialog.tsx",
    "../app/(app)/dashboard/page.tsx",
    "../app/(app)/employees/page.tsx",
    "../app/(app)/media/page.tsx",
    "../app/(app)/notifications/send/send-notification-form.tsx",
    "../app/(app)/offlinesale/page.tsx",
    "../app/(app)/referrals/page.tsx",
    "../app/(app)/reviews/page.tsx",
    "../app/(app)/sales/page.tsx",
    "../app/(app)/shipping/page.tsx",
    "../app/(app)/suppliers/page.tsx",
    "../app/(app)/wallet/page.tsx",
  ]

  for (const file of files) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8")
    assert.match(source, /formatAdminPhone\(/, `${file} must format displayed phone numbers`)
  }
})
