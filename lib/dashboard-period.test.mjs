import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

import {
  calculatePercentageChange,
  getPreviousEquivalentRange,
  normalizePaymentChannelBreakdown,
  reconcilePaymentBreakdown,
} from "./dashboard-period.ts"

test("previous comparison range has the same inclusive duration", () => {
  assert.deepEqual(
    getPreviousEquivalentRange({ startDate: "2026-11-06", endDate: "2026-11-12" }),
    { startDate: "2026-10-30", endDate: "2026-11-05" },
  )
  assert.deepEqual(
    getPreviousEquivalentRange({ startDate: "2026-03-01", endDate: "2026-03-01" }),
    { startDate: "2026-02-28", endDate: "2026-02-28" },
  )
})

test("percentage change handles growth, decline, equality, and a zero baseline", () => {
  assert.equal(calculatePercentageChange(150, 100), 50)
  assert.equal(calculatePercentageChange(75, 100), -25)
  assert.equal(calculatePercentageChange(100, 100), 0)
  assert.equal(calculatePercentageChange(25, 0), null)
})

test("payment reconciliation uses revenue as the source of truth", () => {
  const result = reconcilePaymentBreakdown([
    { method: "UPI", revenue: 600, percentage: 1, orders: 3 },
    { method: "CARD", revenue: 400, percentage: 1, orders: 2 },
  ], 1000)

  assert.deepEqual(result.rows.map((row) => row.percentage), [60, 40])
  assert.equal(result.reconciles, true)
  assert.equal(result.revenue, 1000)
  assert.equal(result.orders, 5)
})

test("channel payment breakdown reconciles online and offline independently", () => {
  const result = normalizePaymentChannelBreakdown({
    online: {
      revenue: 100000,
      orders: 50,
      methods: [
        { method: "RAZORPAY", revenue: 40000 },
        { method: "COD", revenue: 20000 },
        { method: "WALLET", revenue: 10000 },
        { method: "OTHER", revenue: 30000 },
      ],
    },
    offline: {
      revenue: 50000,
      orders: 30,
      methods: [
        { method: "CASH", revenue: 25000 },
        { method: "UPI", revenue: 15000 },
        { method: "CARD", revenue: 8000 },
        { method: "WALLET", revenue: 2000 },
      ],
    },
  }, 150000)

  assert.equal(result.online.reconciles, true)
  assert.equal(result.offline.reconciles, true)
  assert.equal(result.reconciles, true)
  assert.deepEqual(result.online.methods.map((row) => row.percentage), [40, 20, 10, 30])
  assert.deepEqual(result.offline.methods.map((row) => row.percentage), [50, 30, 16, 4])
})

test("dashboard keeps quick actions unchanged and follows the requested hierarchy", () => {
  const source = readFileSync(new URL("../app/(app)/dashboard/page.tsx", import.meta.url), "utf8")
  const quickActions = ["Add Product", "Create Category", "Adjust Inventory", "Create Shipment", "Send Notification", "Open POS"]
  for (const label of quickActions) assert.equal(source.match(new RegExp(`title=\\"${label}\\"`, "g"))?.length, 1)

  assert.match(source, /Revenue Trend/)
  assert.doesNotMatch(source, /Sales by Channel/)
  assert.match(source, /Pending Cancellation Requests/)
  assert.match(source, /Pending Return Requests/)
  assert.match(source, /Latest activity across all dates/)
  assert.doesNotMatch(source, /Recent Customers/)
  assert.doesNotMatch(source, /Wallet Credits Issued/)
  assert.doesNotMatch(source, /Today Sales/)
  assert.doesNotMatch(source, /Month Sales/)
})

test("quick actions sit above the concise payment breakdown", () => {
  const source = readFileSync(new URL("../app/(app)/dashboard/page.tsx", import.meta.url), "utf8")
  const kpis = source.indexOf('aria-label="Sales KPIs"')
  const payments = source.indexOf("<CompactPaymentBreakdown")
  const quickActions = source.indexOf('<QuickActionCard title="Add Product"')

  assert.ok(kpis >= 0 && quickActions > kpis && payments > quickActions)
  assert.match(source, /function CompactPaymentBreakdown/)
  assert.match(source, /grid overflow-hidden rounded-xl border lg:grid-cols-2/)
  assert.doesNotMatch(source, /CompactPaymentBreakdown[\s\S]{0,2500}min-h-/)
})

test("dashboard presents payment and channel totals only once", () => {
  const source = readFileSync(new URL("../app/(app)/dashboard/page.tsx", import.meta.url), "utf8")

  assert.equal(source.match(/>Payment Breakdown</g)?.length, 1)
  assert.equal(source.match(/<CompactPaymentBreakdown/g)?.length, 1)
  assert.doesNotMatch(source, /Sales by Channel/)
  assert.doesNotMatch(source, /PaymentMethodBreakdown/)
})

test("payment breakdown omits totals already shown in the KPI row", () => {
  const source = readFileSync(new URL("../app/(app)/dashboard/page.tsx", import.meta.url), "utf8")

  assert.doesNotMatch(source, /Total collected/)
  assert.doesNotMatch(source, /Total orders/)
  assert.doesNotMatch(source, /Reconciled|Review totals/)
  assert.match(source, /Payment data is temporarily unavailable/)
})

test("payment report link is styled as a visible secondary button", () => {
  const source = readFileSync(new URL("../app/(app)/dashboard/page.tsx", import.meta.url), "utf8")

  assert.match(
    source,
    /<Button asChild variant="outline" size="sm" className="h-9 border-slate-300 bg-white px-3 text-xs font-medium hover:bg-slate-50">/,
  )
})

test("payment breakdown stays concise without repeated bars or method rows", () => {
  const source = readFileSync(new URL("../app/(app)/dashboard/page.tsx", import.meta.url), "utf8")

  assert.match(source, /title="Online Payments"/)
  assert.match(source, /title="Offline \/ POS Payments"/)
  assert.match(source, /function PaymentChannelSummary/)
  assert.doesNotMatch(source, /role="progressbar"/)
  assert.doesNotMatch(source, /function PaymentChannelPanel/)
})

test("revenue chart gives its responsive container explicit minimum bounds", () => {
  const source = readFileSync(new URL("../app/(app)/dashboard/page.tsx", import.meta.url), "utf8")
  assert.match(source, /className="h-64 min-w-0"/)
  assert.match(source, /<ResponsiveContainer width="100%" height="100%" minWidth=\{0\} minHeight=\{256\} initialDimension=\{\{ width: 800, height: 256 \}\}>/)
})

test("dashboard consumes the implemented API contract and avoids deferred guarantees", () => {
  const dashboard = readFileSync(new URL("../app/(app)/dashboard/page.tsx", import.meta.url), "utf8")
  const salesReport = readFileSync(new URL("../app/(app)/reports/sales/page.tsx", import.meta.url), "utf8")

  assert.match(dashboard, /status=PENDING&itemPerPage=1/)
  assert.match(dashboard, /Online Payments/)
  assert.match(dashboard, /Offline \/ POS Payments/)
  assert.doesNotMatch(dashboard, /variant-aware/)
  assert.doesNotMatch(dashboard, /Current actionable queues/)
  assert.doesNotMatch(dashboard, /previousNewCustomers/)
  assert.match(salesReport, /Online Payments/)
  assert.match(salesReport, /Offline \/ POS Payments/)
  assert.doesNotMatch(salesReport, /paymentRows/)
})
