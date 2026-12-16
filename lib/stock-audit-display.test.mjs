import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import { normalizeApiAudit } from "../app/(app)/stock-audits/audit-data.ts"
import { buildStockAuditScanPayload } from "./stock-audit-scan.ts"

const pageSource = readFileSync(new URL("../app/(app)/stock-audits/[id]/scan/page.tsx", import.meta.url), "utf8")
const listPageSource = readFileSync(new URL("../app/(app)/stock-audits/page.tsx", import.meta.url), "utf8")
const appLayoutSource = readFileSync(new URL("../app/(app)/layout.tsx", import.meta.url), "utf8")

test("stock-audit status filter excludes the Draft option", () => {
  assert.match(listPageSource, /<SelectItem value="ALL">All Status<\/SelectItem>/)
  assert.doesNotMatch(listPageSource, /<SelectItem value="DRAFT">Draft<\/SelectItem>/)
  assert.match(listPageSource, /<SelectItem value="IN_PROGRESS">In Progress<\/SelectItem>/)
})

test("audit items default to viewing 100 records", () => {
  assert.match(pageSource, /const defaultScanPageSize = 100/)
  assert.match(pageSource, /itemPerPage: String\(pageSize\)/)
})

test("barcode input regains focus after each scan finishes", () => {
  assert.match(pageSource, /useEffect\(\(\) => \{[\s\S]*?!isScanning && !isFinalizing[\s\S]*?scanInputRef\.current\?\.focus\(\)[\s\S]*?\}, \[isScanning, isFinalizing\]\)/)
})

test("barcode undo uses the active scan id from the existing barcode response", () => {
  assert.match(pageSource, /scanId\?: string \| null/)
  assert.match(pageSource, /scans\//)
  assert.match(pageSource, /encodeURIComponent\(item\.scanId\)/)
  assert.match(pageSource, /unscanBarcode\(item\)/)
})

test("scan quantity summaries appear above the audit items table", () => {
  const summaries = pageSource.indexOf('>Scanned Qty</p>')
  const auditItems = pageSource.indexOf('>Audit Items</CardTitle>')

  assert.ok(summaries >= 0 && auditItems > summaries)
})

test("scan page uses a clean header above the scanner rail and audit table", () => {
  assert.match(pageSource, /<header className="flex flex-wrap items-start justify-between gap-4">[\s\S]*?Continue Stock Audit[\s\S]*?Cancel Audit[\s\S]*?Complete Audit[\s\S]*?<\/header>/)
  assert.doesNotMatch(pageSource, /Scan inventory and review audit progress\./)
  assert.match(pageSource, /<div className="grid gap-6 lg:min-h-0 lg:flex-1 lg:grid-cols-\[360px_minmax\(0,1fr\)\]">/)
  assert.match(pageSource, /<aside className="space-y-4 lg:self-start">[\s\S]*?Barcode scan[\s\S]*?Scanned Qty[\s\S]*?Remaining Qty[\s\S]*?<\/aside>[\s\S]*?<section className="min-w-0 lg:h-full lg:min-h-0" aria-labelledby="audit-items-title">/)
  assert.match(pageSource, /<CardTitle id="audit-items-title">Audit Items<\/CardTitle>/)
})

test("immersive scan header replaces the sidebar toggle with an icon-led Go back action", () => {
  assert.match(pageSource, /import Link from "next\/link"/)
  assert.match(
    pageSource,
    /<div className="flex min-w-0 items-start gap-3">[\s\S]*?<Button variant="outline" asChild>[\s\S]*?<Link href="\/stock-audits">[\s\S]*?<ArrowLeft className="h-4 w-4" \/>[\s\S]*?Go back[\s\S]*?<\/Link>[\s\S]*?Continue Stock Audit/,
  )
  assert.doesNotMatch(pageSource, /SidebarTrigger/)
  assert.doesNotMatch(pageSource, /Return to Audits/)
  assert.match(pageSource, /<div className="flex items-center gap-2">[\s\S]*?Cancel Audit[\s\S]*?Complete Audit/)
})

test("cancel audit opens a prominent irreversible-action warning", () => {
  assert.match(pageSource, /onClick=\{\(\) => setCancelOpen\(true\)\}[\s\S]*?Cancel Audit/)
  assert.match(pageSource, /<AlertDialog open=\{cancelOpen\} onOpenChange=\{setCancelOpen\}>/)
  assert.match(pageSource, /<AlertDialogTitle className="flex items-center gap-2 text-destructive">[\s\S]*?<AlertTriangle className="h-5 w-5" \/>[\s\S]*?Cancel stock audit\?/)
  assert.match(pageSource, /This action cannot be undone\. Inventory will not be changed, and no more items can be scanned for this audit\./)
  assert.match(pageSource, /className="bg-destructive text-destructive-foreground hover:bg-destructive\/90"[\s\S]*?Cancel Audit/)
})

test("scan workspace fits the viewport and scrolls audit rows internally", () => {
  assert.match(pageSource, /<div className="flex h-dvh flex-col gap-6 overflow-hidden p-4 md:p-6">/)
  assert.match(pageSource, /<div className="grid gap-6 lg:min-h-0 lg:flex-1 lg:grid-cols-\[360px_minmax\(0,1fr\)\]">/)
  assert.match(pageSource, /<section className="min-w-0 lg:h-full lg:min-h-0" aria-labelledby="audit-items-title">/)
  assert.match(pageSource, /<Card className="overflow-hidden rounded-xl border-slate-200 shadow-sm lg:flex lg:h-full lg:min-h-0 lg:flex-col">/)
  assert.match(pageSource, /<div className="min-h-0 flex-1 overflow-hidden \[&>div\]:h-full \[&>div\]:overflow-auto"><Table><TableHeader className="sticky top-0 z-10">/)
})

test("scan route uses immersive chrome with on-demand navigation", () => {
  assert.match(appLayoutSource, /const isImmersiveStockAudit = \/\^\\\/stock-audits\\\/\[\^\/\]\+\\\/scan\$\//)
  assert.match(appLayoutSource, /<SidebarProvider key=\{isImmersiveStockAudit \? "immersive" : "standard"\} defaultOpen=\{!isImmersiveStockAudit\}>/)
  assert.match(appLayoutSource, /<AppSidebar collapsible=\{isImmersiveStockAudit \? "offcanvas" : "icon"\} \/>/)
  assert.match(appLayoutSource, /\{!isImmersiveStockAudit && <Header \/>\}/)
  assert.match(appLayoutSource, /isImmersiveStockAudit \? "flex-1 overflow-hidden bg-white p-0"/)
  assert.doesNotMatch(pageSource, /SidebarTrigger/)
})

test("scan is the primary CTA while table search stays secondary", () => {
  assert.match(pageSource, /<Button type="submit" className="w-28 bg-emerald-600 text-white hover:bg-emerald-700" disabled=\{isScanning \|\| isFinalizing \|\| !scanValue\.trim\(\)\}>/)
  assert.match(pageSource, /<Button type="submit" variant="outline">Search<\/Button>/)
})

test("unique barcode scans omit quantity", () => {
  assert.deepEqual(buildStockAuditScanPayload("007", 1, "UNIQUE", 0), { barcode: "007" })
  assert.deepEqual(buildStockAuditScanPayload("007", 4, "UNIQUE", 0), { barcode: "007" })
})

test("shared barcode scans add entered quantity to the current scanned total", () => {
  assert.deepEqual(buildStockAuditScanPayload("879", 17, "SHARED", 16), { barcode: "879", quantity: 33 })
  assert.deepEqual(buildStockAuditScanPayload("879", 1, "SHARED", 0), { barcode: "879", quantity: 1 })
})

test("unscan sends the scan record id instead of the barcode value", () => {
  assert.match(pageSource, /const unscanBarcode = async \(item: AuditProductBarcode\) =>/)
  assert.match(pageSource, /stockAudits\.base}\/scans\/\$\{encodeURIComponent\(item\.scanId\)\}\/undo/)
  assert.match(pageSource, /onClick=\{\(\) => void unscanBarcode\(item\)\}/)
})

test("scan page resolves barcode mode and current quantity before building the payload", () => {
  assert.match(pageSource, /const \[quantityValue, setQuantityValue\] = useState\("1"\)/)
  assert.match(pageSource, /const quantity = Number\(quantityValue\.trim\(\) \|\| "1"\)/)
  assert.match(pageSource, /if \(!Number\.isFinite\(quantity\) \|\| quantity < 1\)/)
  assert.match(pageSource, /const barcodeVariant = findAuditBarcodeVariant\(auditSummaryResponse, barcode\)/)
  assert.match(pageSource, /buildStockAuditScanPayload\(barcode, quantity, barcodeVariant\?\.barcodeModeSnapshot, barcodeVariant\?\.totalScannedQuantity\)/)
  assert.match(pageSource, /setQuantityValue\("1"\)/)
  assert.match(pageSource, /min="1"/)
})

test("scan quantity summaries use audit-wide totals instead of paginated rows", () => {
  assert.match(pageSource, /useApi<AuditSummaryResponse>\(auditEndpoint\)/)
  assert.match(pageSource, /totalScannedQuantity = Number\(auditSummaryResponse\?\.data\?\.totalScannedQuantity \?\? 0\)/)
  assert.match(pageSource, /overallRemainingTotalQuantity\?: number/)
  assert.match(pageSource, /totalRemainingQuantity = Number\(scanHistoryResponse\?\.overallRemainingTotalQuantity \?\? 0\)/)
  assert.doesNotMatch(pageSource, /scanRows\.reduce\(\(sum, row\) => sum \+ Number\(row\.(?:remaining|totalProductScannedQuantity)/)
})

test("audit date uses the API createdAt field", () => {
  const audit = normalizeApiAudit({ id: "audit-1", createdAt: "2026-09-05T10:30:00.000Z" })
  assert.equal(audit.auditDate, "2026-09-05T10:30:00.000Z")
  assert.equal(audit.createdAt, "2026-09-05T10:30:00.000Z")
})

test("audit list renders the normalized createdAt value", () => {
  assert.match(listPageSource, /formatDate\(audit\.createdAt\)/)
})

test("audit list labels progress values as units", () => {
  assert.match(listPageSource, /<TableHead><div className="flex items-center gap-2"><span>Progress<\/span><span[^>]*>Units<\/span><\/div><\/TableHead>/)
  assert.doesNotMatch(listPageSource, />In quantity<\/span>/)
})

test("audit date falls back to the date embedded in the audit code", () => {
  const audit = normalizeApiAudit({ id: "audit-2", auditCode: "AUD-20260905-A1B2C3D4" })
  assert.equal(audit.auditDate, "2026-09-05")
  assert.equal(audit.createdAt, "2026-09-05")
})
