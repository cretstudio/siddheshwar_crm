"use client"

import { useEffect, useMemo, useState, type ReactNode } from "react"
import Link from "next/link"
import { Globe, IndianRupee, ReceiptText, RefreshCw, ShoppingBag, Store } from "lucide-react"
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import { DatePresetControl } from "@/components/date-preset-control"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { normalizePaymentChannelBreakdown } from "@/lib/dashboard-period"
import { resolveSalesReportPreset, type DateRangePreset } from "@/lib/date-range-presets"
import { indiaReportDate, salesReportQuery } from "@/lib/sales-report-query"
import { formatDisplayDate } from "@/lib/date"

const methodLabel: Record<string, string> = {
  CASH: "Cash", UPI: "UPI", CARD: "Card", SPLIT: "Split Payment", WALLET: "Wallet",
  NET_BANKING: "Net Banking", EMI: "EMI", RAZORPAY: "Razorpay", COD: "COD", OTHER: "Other",
}

const money = (value: number) => new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2,
}).format(value)
const number = (value: number) => value.toLocaleString("en-IN", { maximumFractionDigits: 2 })
const dateLabel = (value: string, _includeYear = false) => formatDisplayDate(value)
type BreakdownRow = { label: string; revenue: number; percentage: number; orders: number }
type SalesReportApi = {
  success: boolean
  message: string
  data?: {
    filter?: { filter: string; startDate: string; endDate: string; timezone: string; interval: string }
    currency?: string
    summary?: { totalRevenue: number; averageOrderValue: number; posRevenue: number; onlineRevenue: number; totalOrders: number }
    revenueTrend?: { date: string; revenue: number; orders: number }[]
    salesSourceBreakdown?: { source: string; revenue: number; percentage: number; orders: number }[]
    paymentMethodBreakdown?: {
      online?: { revenue?: number; orders?: number; methods?: { method?: string; revenue?: number }[] }
      offline?: { revenue?: number; orders?: number; methods?: { method?: string; revenue?: number }[] }
    }
    topProducts?: { id: string; name: string; unitsSold: number; revenue?: number }[]
    topPerformingCategories?: { id: string | null; name: string; unitsSold: number; revenue?: number }[]
  }
}
type SalesReport = {
  loaded: boolean; from: string; to: string
  totalRevenue: number; totalOrders: number; averageOrderValue: number; posRevenue: number; onlineRevenue: number
  trend: { date: string; revenue: number; orders: number }[]
  sources: BreakdownRow[]
  paymentChannels: ReturnType<typeof normalizePaymentChannelBreakdown>
  topProducts: { id: string; name: string; units: number; revenue: number | null }[]
  topCategories: { id: string | null; name: string; units: number }[]
}

const makeEmptyReport = (date: string): SalesReport => ({
  loaded: false, from: date, to: date, totalRevenue: 0, totalOrders: 0, averageOrderValue: 0,
  posRevenue: 0, onlineRevenue: 0, trend: [], sources: [], paymentChannels: normalizePaymentChannelBreakdown(undefined, 0), topProducts: [], topCategories: [],
})

const mapSalesReport = (api: NonNullable<SalesReportApi["data"]>, fallback: { from: string; to: string }): SalesReport => {
  const summary = api.summary
  return {
    loaded: true,
    from: api.filter?.startDate || fallback.from,
    to: api.filter?.endDate || fallback.to,
    totalRevenue: summary?.totalRevenue ?? 0,
    totalOrders: summary?.totalOrders ?? 0,
    averageOrderValue: summary?.averageOrderValue ?? 0,
    posRevenue: summary?.posRevenue ?? 0,
    onlineRevenue: summary?.onlineRevenue ?? 0,
    trend: (api.revenueTrend || []).map((row) => ({ date: row.date, revenue: row.revenue, orders: row.orders })),
    sources: (api.salesSourceBreakdown || []).map((row) => ({
      label: row.source === "ONLINE" ? "Online" : row.source === "POS" ? "POS" : row.source,
      revenue: row.revenue, percentage: row.percentage, orders: row.orders,
    })),
    paymentChannels: normalizePaymentChannelBreakdown(api.paymentMethodBreakdown, summary?.totalRevenue),
    topProducts: (api.topProducts || []).map((row) => ({ id: row.id, name: row.name, units: row.unitsSold, revenue: row.revenue ?? null })),
    topCategories: (api.topPerformingCategories || []).map((row) => ({ id: row.id, name: row.name, units: row.unitsSold })),
  }
}

function ReportCard({ title, subtitle, action, children }: { title: string; subtitle: string; action?: { label: string; href: string }; children: ReactNode }) {
  return <Card className="min-w-0 border-slate-200 shadow-sm">
    <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0 border-b border-slate-100 p-5">
      <div className="space-y-1.5"><CardTitle className="text-base font-semibold">{title}</CardTitle><p className="text-sm text-slate-500">{subtitle}</p></div>
      {action && <Button asChild size="sm" variant="outline" className="shrink-0"><Link href={action.href} prefetch={false}>{action.label}</Link></Button>}
    </CardHeader>
    {children}
  </Card>
}

export default function SalesReportsPage() {
  const [reportDate] = useState(() => indiaReportDate())
  const [period, setPeriod] = useState<DateRangePreset>("last30Days")
  const [customFrom, setCustomFrom] = useState(`${reportDate.slice(0, 7)}-01`)
  const [customTo, setCustomTo] = useState(reportDate)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)
  const [report, setReport] = useState<SalesReport>(() => makeEmptyReport(reportDate))
  const selectedPreset = useMemo(
    () => resolveSalesReportPreset(period, reportDate, customFrom, customTo),
    [customFrom, customTo, period, reportDate],
  )
  const selectedDates = selectedPreset.filter === "ALL"
    ? { from: "1970-01-01", to: reportDate }
    : selectedPreset.filter === "TODAY"
      ? { from: reportDate, to: reportDate }
      : { from: selectedPreset.startDate, to: selectedPreset.endDate }
  const queryResult = useMemo(
    () => salesReportQuery(selectedPreset.filter, selectedPreset.startDate, selectedPreset.endDate),
    [selectedPreset.endDate, selectedPreset.filter, selectedPreset.startDate],
  )

  useEffect(() => {
    let cancelled = false
    if (!queryResult.query) {
      setLoading(false)
      setError(null)
      setReport(makeEmptyReport(reportDate))
      return () => { cancelled = true }
    }

    setLoading(true)
    setError(null)
    apiFetchDeduped(`${API_ROUTES.reports.base}/sales?${queryResult.query}`, { cache: "no-store" })
      .then(async (response) => {
        const body = (await response.json().catch(() => ({}))) as Partial<SalesReportApi>
        if (!response.ok || !body.success || !body.data) {
          const fallback = response.status === 503 ? "The report timed out. Please retry." : "Unable to load sales report."
          throw new Error(body.message || fallback)
        }
        if (!cancelled) setReport(mapSalesReport(body.data, selectedDates))
      })
      .catch((caught: unknown) => {
        if (cancelled) return
        setReport(makeEmptyReport(reportDate))
        setError(caught instanceof Error ? caught.message : "Unable to load sales report.")
      })
      .finally(() => { if (!cancelled) setLoading(false) })

    return () => { cancelled = true }
  }, [period, queryResult.query, reportDate, retry, selectedDates.from, selectedDates.to])

  const { loaded, from, to, totalRevenue, posRevenue, onlineRevenue, totalOrders, averageOrderValue, trend, sources, paymentChannels, topProducts, topCategories } = report
  const kpis = [
    { label: "Total Revenue", value: money(totalRevenue), icon: IndianRupee, tone: "bg-emerald-50 text-emerald-700", detail: "Eligible paid orders" },
    { label: "Total Orders", value: number(totalOrders), icon: ShoppingBag, tone: "bg-blue-50 text-blue-700", detail: "Eligible paid orders" },
    { label: "Average Order Value", value: money(averageOrderValue), icon: ReceiptText, tone: "bg-violet-50 text-violet-700", detail: "Revenue per order" },
    { label: "POS Revenue", value: money(posRevenue), icon: Store, tone: "bg-amber-50 text-amber-700", detail: "POS sales" },
    { label: "Online Revenue", value: money(onlineRevenue), icon: Globe, tone: "bg-cyan-50 text-cyan-700", detail: "Online sales" },
  ]

  return <div className="mx-auto w-full max-w-[1600px] space-y-6 pb-10 text-slate-950">
    <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-6">
      <div><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Sales Reports</h1><p className="mt-1.5 text-sm text-slate-500">Track eligible paid revenue and orders across online and POS sales.</p></div>
      <Badge variant="outline" className="text-slate-500">{loading ? "Loading report" : loaded ? `${dateLabel(from, true)} – ${dateLabel(to, true)}` : "Sales report"}</Badge>
    </header>

    <div className="space-y-3">
      <DatePresetControl preset={period} onPresetChange={setPeriod} startDate={customFrom} endDate={customTo} onRangeChange={(nextFrom, nextTo) => { setCustomFrom(nextFrom); setCustomTo(nextTo) }} min="1970-01-01" max="9999-12-31" disabled={loading} />
      {period === "customRange" && queryResult.error && <p role="alert" className="text-sm text-red-600">{queryResult.error}</p>}
      {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"><span>{error}</span><Button size="sm" variant="outline" className="border-red-200 bg-white text-red-700 hover:bg-red-100" onClick={() => setRetry((value) => value + 1)}><RefreshCw className="mr-2 h-4 w-4" />Retry</Button></div>}
    </div>

    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{kpis.map((kpi) => <Card key={kpi.label} className="border-slate-200 shadow-sm"><CardContent className="p-4"><div className="flex items-start justify-between gap-2"><p className="text-sm font-medium text-slate-600">{kpi.label}</p><span className={`rounded-lg p-2 ${kpi.tone}`}><kpi.icon className="h-4 w-4" /></span></div><p className="mt-4 text-xl font-semibold tabular-nums">{kpi.value}</p><p className="mt-1 text-xs text-slate-400">{kpi.detail}</p></CardContent></Card>)}</div>

    <div className="grid gap-6 lg:grid-cols-3">
      <div className="min-w-0 lg:col-span-2"><ReportCard title="Revenue Trend" action={{ label: "View Orders", href: "/orders" }} subtitle="Zero-filled daily revenue in the selected period"><CardContent className="p-5">{trend.length ? <div className="h-64" role="img" aria-label={`Daily revenue from ${from} to ${to}. Total ${money(totalRevenue)}.`}><ResponsiveContainer width="100%" height="100%"><LineChart data={trend} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" /><XAxis dataKey="date" tickFormatter={(value) => dateLabel(String(value))} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={35} /><YAxis tickFormatter={(value) => money(Number(value)).replace(".00", "")} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={68} /><Tooltip labelFormatter={(value) => dateLabel(String(value), true)} formatter={(value, _name, item) => [money(Number(value)), `Revenue · ${number(Number(item.payload?.orders ?? 0))} orders`]} /><Line type="linear" dataKey="revenue" stroke="#d97706" strokeWidth={2.5} dot={trend.length <= 14} activeDot={{ r: 5 }} isAnimationActive={false} /></LineChart></ResponsiveContainer></div> : <EmptyState />}</CardContent></ReportCard></div>
      <ReportCard title="Sales Source Breakdown" action={{ label: "View Orders", href: "/orders" }} subtitle="Revenue by sales source"><CardContent className="space-y-6 p-5">{sources.map((source) => <Breakdown key={source.label} row={source} />)}{!sources.length && <EmptyState />}</CardContent></ReportCard>
    </div>

    <div className="grid gap-6 lg:grid-cols-3">
      <div className="min-w-0 space-y-6 lg:col-span-2">
        <ReportCard title="Top Products" action={{ label: "View Products", href: "/products" }} subtitle="Top five products ranked by units sold"><div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead className="pl-5">Product</TableHead><TableHead className="text-right">Units Sold</TableHead><TableHead className="pr-5 text-right">Revenue</TableHead></TableRow></TableHeader><TableBody>{topProducts.map((product) => <TableRow key={product.id}><TableCell className="pl-5 font-medium">{product.name}</TableCell><TableCell className="text-right tabular-nums">{number(product.units)}</TableCell><TableCell className="pr-5 text-right font-medium tabular-nums">{product.revenue === null ? "—" : money(product.revenue)}</TableCell></TableRow>)}{!topProducts.length && <TableRow><TableCell colSpan={3}><EmptyState /></TableCell></TableRow>}</TableBody></Table></div></ReportCard>
        <ReportCard title="Top Performing Categories" subtitle="Top five categories ranked by attributed revenue" action={{ label: "View Categories", href: "/categories" }}><div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead className="pl-5">Category</TableHead><TableHead className="pr-5 text-right">Units Sold</TableHead></TableRow></TableHeader><TableBody>{topCategories.map((row) => <TableRow key={row.id ?? row.name}><TableCell className="pl-5 font-medium">{row.name}</TableCell><TableCell className="pr-5 text-right tabular-nums">{number(row.units)}</TableCell></TableRow>)}{!topCategories.length && <TableRow><TableCell colSpan={2}><EmptyState /></TableCell></TableRow>}</TableBody></Table></div></ReportCard>
      </div>
      <div className="min-w-0 self-start"><ReportCard title="Payment Method Breakdown" action={{ label: "View Orders", href: "/orders" }} subtitle="Online and offline payment totals"><CardContent className="grid gap-4 p-5 md:grid-cols-2 lg:grid-cols-1"><PaymentChannel title="Online Payments" channel={paymentChannels.online} /><PaymentChannel title="Offline / POS Payments" channel={paymentChannels.offline} /></CardContent></ReportCard></div>
    </div>
  </div>
}

type PaymentChannelData = ReturnType<typeof normalizePaymentChannelBreakdown>["online"]

function PaymentChannel({ title, channel }: { title: string; channel: PaymentChannelData }) {
  return <section className="rounded-lg border border-slate-200 p-4"><div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3"><div><h3 className="text-sm font-semibold">{title}</h3><p className="mt-1 text-xs text-slate-500">{channel.orders === null ? "—" : number(channel.orders)} orders</p></div><p className="text-sm font-semibold tabular-nums">{channel.revenue === null ? "—" : money(channel.revenue)}</p></div><div className="mt-4 space-y-3">{channel.methods.map((row) => <div key={row.method} className="space-y-1.5"><div className="flex justify-between gap-3 text-sm"><span className="font-medium">{methodLabel[row.method] || row.method.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())}</span><span className="font-medium tabular-nums">{money(row.revenue)}</span></div><div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.max(0, Math.min(100, row.percentage))}%` }} /></div><p className="text-right text-xs text-slate-500">{number(row.percentage)}%</p></div>)}{!channel.methods.length && <p className="py-4 text-center text-sm text-slate-500">No payment methods returned.</p>}</div><p className={`mt-4 border-t pt-3 text-xs ${channel.reconciles ? "text-emerald-700" : "text-amber-700"}`}>{channel.reconciles ? "Methods reconcile with channel revenue." : "Methods do not reconcile with channel revenue."}</p></section>
}

function Breakdown({ row }: { row: BreakdownRow }) {
  const percentage = Math.min(100, Math.max(0, row.percentage))
  return <div className="space-y-2"><div className="flex justify-between gap-2 text-sm"><span className="font-medium">{row.label}</span><span className="font-semibold tabular-nums">{money(row.revenue)}</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-amber-500" style={{ width: `${percentage}%` }} /></div><div className="flex justify-between text-xs text-slate-500"><span>{number(row.orders)} orders</span><span>{number(row.percentage)}%</span></div></div>
}

function EmptyState() {
  return <p className="py-12 text-center text-sm text-slate-500">No sales in this date range.</p>
}
