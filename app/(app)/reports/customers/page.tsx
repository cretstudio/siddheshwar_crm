"use client"

import { useEffect, useState, type ReactNode } from "react"
import { IndianRupee, Repeat2, UserPlus, Wallet, Percent } from "lucide-react"
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DatePresetControl } from "@/components/date-preset-control"
import { useToast } from "@/hooks/use-toast"
import { apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { resolveDateRangePreset, type DateRangePreset } from "@/lib/date-range-presets"
import { dateKey } from "./report-data"
import { formatDisplayDate } from "@/lib/date"

const money = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value)
const count = (value: number) => value.toLocaleString("en-IN")
const formatDate = (value: string) => formatDisplayDate(value)

type Report = {
  from: string; to: string; validRange: boolean; monthly: boolean
  newCustomers: number; repeatCustomers: number; revenue: number; repeatRate: number
  newRevenue: number; repeatRevenue: number
  topCustomers: { id: string; name: string; orders: number; spend: number }[]
  behavior: { oneTime: number; repeat: number; averageOrders: number; averageSpend: number }
  wallet: { credits: number; redeemed: number; refunds: number; net: number }
  trend: { date: string; newCustomers: number; returningCustomers: number }[]
}
type CustomerReportApi = {
  success: boolean
  message: string
  data: {
    filter?: { filter: string; startDate: string; endDate: string; timezone: string; interval: string }
    currency?: string
    summary: { newCustomers: number; repeatCustomers: number; successfulReferrals: number; customerRevenue: number; repeatPurchaseRate: number; walletUsed: number }
    customerGrowthTrend: { date: string; newCustomers: number; returningCustomers: number }[]
    newVsRepeatCustomerRevenue: { newCustomerRevenue: number; newCustomerPercentage: number; repeatCustomerRevenue: number; repeatCustomerPercentage: number }
    topCustomers: { id: string; name: string; rank: number; orders: number; totalSpend: number }[]
    customerPurchaseBehavior: { purchasingCustomers: number; oneTimeCustomers: number; repeatCustomers: number; averageOrdersPerCustomer: number; averageCustomerSpend: number; repeatPurchaseRate: number }
    walletSummary: { walletCredits: number; walletRedeemed: number; refundCredits: number; otherDebits: number; netChange: number }
    referralSummary: { referralsCreated: number; successfulReferrals: number; convertedReferralsCreatedInPeriod: number; rewardsIssued: number; conversionRate: number }
  }
}
const periodFilter: Record<DateRangePreset, string> = {
  allTime: "CUSTOM",
  today: "TODAY",
  yesterday: "CUSTOM",
  last7Days: "CUSTOM",
  last30Days: "CUSTOM",
  singleDay: "CUSTOM",
  customRange: "CUSTOM",
}
const periodRange = (period: DateRangePreset, today: string, customFrom: string, customTo: string): { from: string; to: string } =>
  (() => {
    const range = resolveDateRangePreset(period, today, customFrom, customTo)
    return range ? { from: range.startDate, to: range.endDate } : { from: "1970-01-01", to: today }
  })()
const makeEmptyReport = (date: string): Report => ({ from: date, to: date, validRange: false, monthly: false, newCustomers: 0, repeatCustomers: 0, revenue: 0, repeatRate: 0, newRevenue: 0, repeatRevenue: 0, topCustomers: [], behavior: { oneTime: 0, repeat: 0, averageOrders: 0, averageSpend: 0 }, wallet: { credits: 0, redeemed: 0, refunds: 0, net: 0 }, trend: [] })
const mapCustomerReport = (api: CustomerReportApi["data"], fallback: { from: string; to: string }): Report => ({
  from: api.filter?.startDate || fallback.from, to: api.filter?.endDate || fallback.to, validRange: true, monthly: false,
  newCustomers: api.summary.newCustomers, repeatCustomers: api.summary.repeatCustomers, revenue: api.summary.customerRevenue, repeatRate: api.summary.repeatPurchaseRate,
  newRevenue: api.newVsRepeatCustomerRevenue.newCustomerRevenue, repeatRevenue: api.newVsRepeatCustomerRevenue.repeatCustomerRevenue,
  topCustomers: api.topCustomers.map((row) => ({ id: row.id, name: row.name, orders: row.orders, spend: row.totalSpend })),
  behavior: { oneTime: api.customerPurchaseBehavior.oneTimeCustomers, repeat: api.customerPurchaseBehavior.repeatCustomers, averageOrders: api.customerPurchaseBehavior.averageOrdersPerCustomer, averageSpend: api.customerPurchaseBehavior.averageCustomerSpend },
  wallet: { credits: api.walletSummary.walletCredits, redeemed: api.walletSummary.walletRedeemed, refunds: api.walletSummary.refundCredits, net: api.walletSummary.netChange },
  trend: api.customerGrowthTrend.map((row) => ({ date: row.date, newCustomers: row.newCustomers, returningCustomers: row.returningCustomers })),
})

export default function CustomerReportsPage() {
  const { toast } = useToast()
  const [REPORT_DATE] = useState(() => dateKey(new Date()))
  const [period, setPeriod] = useState<DateRangePreset>("last30Days")
  const [customFrom, setCustomFrom] = useState(REPORT_DATE)
  const [customTo, setCustomTo] = useState(REPORT_DATE)
  const [loading, setLoading] = useState(false)
  const [report, setReport] = useState<Report>(() => makeEmptyReport(REPORT_DATE))
  const { from, to, validRange, wallet, behavior } = report

  useEffect(() => {
    let cancelled = false
    const selectedRange = resolveDateRangePreset(period, REPORT_DATE, customFrom, customTo)
      ?? (period === "allTime" ? { startDate: "1970-01-01", endDate: REPORT_DATE } : null)
    if ((period === "customRange" || period === "singleDay") && (!selectedRange || selectedRange.endDate > REPORT_DATE)) {
      setReport(makeEmptyReport(REPORT_DATE))
      return () => { cancelled = true }
    }
    setLoading(true)
    const params = new URLSearchParams({ filter: periodFilter[period] })
    if (periodFilter[period] === "CUSTOM" && selectedRange) {
      params.set("startDate", selectedRange.startDate)
      params.set("endDate", selectedRange.endDate)
    }
    apiFetchDeduped(`${API_ROUTES.reports.base}/customers?${params.toString()}`)
      .then(async (response) => {
        const body = (await response.json().catch(() => ({}))) as CustomerReportApi
        if (!response.ok) throw new Error(body.message || "Unable to load customer report")
        if (!cancelled) setReport(mapCustomerReport(body.data, periodRange(period, REPORT_DATE, customFrom, customTo)))
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setReport(makeEmptyReport(REPORT_DATE))
        toast({ title: "Unable to load customer report", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" })
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [REPORT_DATE, customFrom, customTo, period, toast])

  // `validRange` is false until the first response lands, so "choose a valid range"
  // is only meaningful while the custom picker is the active period.
  const subtitle =
    !validRange && loading
      ? "Loading report..."
      : validRange || (period !== "customRange" && period !== "singleDay")
        ? `From ${formatDate(from)} to ${formatDate(to)}`
        : "Choose a valid date range"
  const kpis = [
    { label: "New Customers", value: count(report.newCustomers), detail: "Acquired in selected period", icon: UserPlus, tone: "bg-cyan-50 text-cyan-700" },
    { label: "Repeat Customers", value: count(report.repeatCustomers), detail: "Made another purchase in period", icon: Repeat2, tone: "bg-violet-50 text-violet-700" },
    { label: "Customer Revenue", value: money(report.revenue), detail: "Registered customer purchases", icon: IndianRupee, tone: "bg-emerald-50 text-emerald-700" },
    { label: "Repeat Purchase Rate", value: `${report.repeatRate.toFixed(1)}%`, detail: "Repeat / purchasing customers", icon: Percent, tone: "bg-blue-50 text-blue-700" },
    { label: "Wallet Used", value: money(wallet.redeemed), detail: "Wallet amount redeemed", icon: Wallet, tone: "bg-amber-50 text-amber-700" },
  ]
  const revenueBreakdown = [{ label: "New Customer Revenue", amount: report.newRevenue }, { label: "Repeat Customer Revenue", amount: report.repeatRevenue }]
  const behaviorMetrics = [{ label: "One-time Customers", value: count(behavior.oneTime) }, { label: "Repeat Customers", value: count(behavior.repeat) }, { label: "Average Orders per Customer", value: behavior.averageOrders.toFixed(1) }, { label: "Average Customer Spend", value: money(behavior.averageSpend) }]
  const walletMetrics = [{ label: "Wallet Credits", value: money(wallet.credits) }, { label: "Wallet Redeemed", value: money(wallet.redeemed) }, { label: "Refund Credits", value: money(wallet.refunds) }, { label: "Net Change", value: `${wallet.net > 0 ? "+" : ""}${money(wallet.net)}` }]
  return <div className="mx-auto w-full max-w-[1600px] space-y-6 pb-10 text-slate-950">
      <header className="border-b border-slate-200 pb-6">
        <div><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Customer Reports</h1><p className="mt-1.5 text-sm text-slate-500">Monitor customer growth, purchasing behavior, and revenue</p></div>
      </header>

      <DatePresetControl
        preset={period}
        onPresetChange={setPeriod}
        startDate={customFrom}
        endDate={customTo}
        onRangeChange={(from, to) => { setCustomFrom(from); setCustomTo(to) }}
        max={REPORT_DATE}
        id="customer-report-date-range"
      />

      {(period === "customRange" || period === "singleDay") && !validRange && <p role="alert" className="text-sm text-rose-700">Select both dates, with From on or before To and no future dates.</p>}
      <p className="text-xs text-slate-500">{subtitle}</p>

      {/* KPI cards — 5 cards across on xl */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">{kpis.map((kpi) => <Card key={kpi.label} className="border-slate-200 shadow-sm"><CardContent className="p-4"><div className="flex items-start justify-between gap-2"><p className="text-sm font-medium text-slate-600">{kpi.label}</p><span className={`rounded-lg p-2 ${kpi.tone}`}><kpi.icon className="h-4 w-4" /></span></div><p className="mt-4 text-xl font-semibold">{kpi.value}</p><p className="mt-1 text-xs text-slate-400">{kpi.detail}</p></CardContent></Card>)}</div>

      {/* Row 1 — Growth Trend (wide) + New vs Repeat Revenue */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2"><ReportCard title="Customer Growth Trend" subtitle={`${report.monthly ? "Monthly" : "Daily"} acquisitions and unique returning purchasers`}><CardContent className="p-5">
          <div className="mb-5 flex flex-wrap gap-5 text-xs text-slate-500"><span><span className="mr-2 inline-block h-2 w-2 rounded-full bg-amber-500" />New Customers</span><span><span className="mr-2 inline-block h-2 w-2 rounded-full bg-slate-500" />Returning Customers</span></div>
          {report.newCustomers + report.repeatCustomers ? <div className="h-64" role="img" aria-label={`Customer growth. ${report.newCustomers} new customers and ${report.repeatCustomers} unique returning customers. ${subtitle}.`}>
                <ResponsiveContainer width="100%" height="100%"><LineChart data={report.trend} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="date" tickFormatter={(value: string) => formatDisplayDate(value.length === 7 ? `${value}-01` : value)} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={35} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={45} />
                  <Tooltip labelFormatter={(value) => String(value).length === 7 ? String(value) : formatDate(String(value))} />
                  <Line type="linear" dataKey="newCustomers" name="New Customers" stroke="#f59e0b" strokeWidth={2.5} dot={report.trend.length <= 14} activeDot={{ r: 5 }} isAnimationActive={false} />
                  <Line type="linear" dataKey="returningCustomers" name="Returning Customers" stroke="#64748b" strokeWidth={2.5} dot={report.trend.length <= 14} activeDot={{ r: 5 }} isAnimationActive={false} />
                </LineChart></ResponsiveContainer>
          </div> : <EmptyState />}
          <p className="mt-3 text-xs text-slate-400">Returning customers are counted once per chart interval; a customer can appear in several intervals.</p>
        </CardContent></ReportCard></div>
        <ReportCard title="New vs Repeat Customer Revenue" subtitle="First purchases compared with repeat purchases"><CardContent className="space-y-7 p-5">{revenueBreakdown.map((row) => <div key={row.label} className="space-y-3"><div className="space-y-1"><p className="text-sm font-medium">{row.label}</p><p className="text-xl font-semibold tabular-nums">{money(row.amount)}</p></div><Progress label={row.label} value={report.revenue ? row.amount / report.revenue * 100 : 0} /></div>)}<p className="text-xs text-slate-500">A customer's first purchase contributes to new revenue; subsequent purchases contribute to repeat revenue.</p></CardContent></ReportCard>
      </div>

      {/* Row 2 — Top Customers + Customer Purchase Behavior */}
      <div className="grid gap-6 lg:grid-cols-2">
        <ReportCard title="Top Customers" subtitle="Top 5 by revenue during the selected period"><CardContent className="p-5">{report.topCustomers.length ? <ol className="divide-y divide-slate-100">{report.topCustomers.map((customer, index) => <li key={customer.id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0"><div className="flex items-center gap-3"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-sm font-semibold text-amber-700">{index + 1}</span><p className="text-sm font-medium">{customer.name}</p></div><dl className="flex gap-6 text-right"><div><dt className="text-xs text-slate-500">Orders</dt><dd className="mt-1 text-sm font-semibold">{count(customer.orders)}</dd></div><div><dt className="text-xs text-slate-500">Total Spend</dt><dd className="mt-1 text-sm font-semibold tabular-nums">{money(customer.spend)}</dd></div></dl></li>)}</ol> : <EmptyState />}</CardContent></ReportCard>
        <ReportCard title="Customer Purchase Behavior" subtitle="Purchasing customers in the selected period"><CardContent className="space-y-5 p-5"><Metrics items={behaviorMetrics} /><Progress label="Repeat share of purchasing customers" value={report.repeatRate} /><p className="text-xs text-slate-500">Repeat customers made a second or later purchase in this period. One-time customers made only their first purchase. Averages use period orders and spend per purchasing customer.</p></CardContent></ReportCard>
      </div>

      {/* Row 3 — Wallet Summary full width */}
      <ReportCard title="Wallet Summary" subtitle="Credits and redemptions during the selected period"><CardContent className="space-y-5 p-5"><Metrics items={walletMetrics} /><p className="text-xs text-slate-500">Wallet Credits includes refund credits and issued referral rewards. Net change is credits minus redemptions during this period.</p></CardContent></ReportCard>

    </div>
}

function ReportCard({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return <Card className="min-w-0 border-slate-200 shadow-sm"><CardHeader className="space-y-1.5 border-b border-slate-100 p-5"><CardTitle className="text-base font-semibold">{title}</CardTitle><p className="text-sm text-slate-500">{subtitle}</p></CardHeader>{children}</Card>
}
function Metrics({ items }: { items: { label: string; value: string }[] }) {
  return <dl className="grid grid-cols-2 gap-4">{items.map((item) => <div key={item.label} className="rounded-lg bg-slate-50 p-3"><dt className="text-xs text-slate-500">{item.label}</dt><dd className="mt-2 text-lg font-semibold tabular-nums">{item.value}</dd></div>)}</dl>
}
function Progress({ label, value }: { label: string; value: number }) {
  return <div className="space-y-2"><div className="h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}><div className="h-full rounded-full bg-amber-500" style={{ width: `${value}%` }} /></div><p className="text-right text-xs text-slate-500">{value.toFixed(1)}%</p></div>
}
function EmptyState() { return <p className="py-12 text-center text-sm text-slate-500">No customer activity in this date range.</p> }
