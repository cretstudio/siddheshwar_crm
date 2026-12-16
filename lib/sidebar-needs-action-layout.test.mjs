import { readFileSync } from "node:fs"
import test from "node:test"
import assert from "node:assert/strict"

const sidebarSource = readFileSync(
  new URL("../components/app-sidebar.tsx", import.meta.url),
  "utf8",
)

test("single-link module badges reserve the group-chevron column", () => {
  assert.match(sidebarSource, /actionCount && "pr-14"/)
  assert.match(sidebarSource, /<NeedsActionBadge count=\{actionCount\} className="right-8"/)
})

test("client-side sidebar links display pending navigation in the icon slot", () => {
  assert.match(sidebarSource, /<Link href=\{item\.url\}[^>]*>\s*<SidebarLinkIcon icon=\{item\.icon\}/)
  assert.match(sidebarSource, /<Link href=\{singleDirectItem\.url\}[^>]*>\s*<SidebarLinkIcon icon=\{singleDirectItem\.icon\}/)
  assert.match(sidebarSource, /item\.reloadDocument \? <item\.icon[^>]*> : <SidebarLinkIcon icon=\{item\.icon\}/)
  assert.match(sidebarSource, /const \{ pending \} = useLinkStatus\(\)/)
  assert.match(sidebarSource, /pending \? <Loader2[^>]*motion-safe:animate-spin/)
})

test("sidebar navigation links close the mobile sidebar", () => {
  assert.match(sidebarSource, /const \{ isMobile, setOpenMobile \} = useSidebar\(\)/)
  assert.match(
    sidebarSource,
    /const handleNavigationClick = \(\) => \{\s+if \(isMobile\) setOpenMobile\(false\)\s+\}/,
  )

  const directCloseHandlers = sidebarSource.match(/onClick=\{handleNavigationClick\}/g) ?? []
  assert.equal(directCloseHandlers.length, 3)
  assert.match(
    sidebarSource,
    /onClick=\{item\.reloadDocument \? undefined : \(\) => \{\s+setOpenGroups\(\[group\.title\]\)\s+handleNavigationClick\(\)\s+\}\}/,
  )
})
