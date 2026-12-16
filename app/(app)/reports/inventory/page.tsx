"use client"

import { useState, type ReactNode } from "react"
import { ArrowDownToLine, ClipboardCheck, Loader2, PackageMinus, PackagePlus, Printer, SlidersHorizontal, TrendingUp } from "lucide-react"
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DatePresetControl } from "@/components/date-preset-control"
import { useToast } from "@/hooks/use-toast"
import { buildReport, dateKey, sampleData, type Period } from "./report-data"
import { formatDisplayDate } from "@/lib/date"

const formatDate = (value: string) => formatDisplayDate(value)
const signed = (value: number) => value > 0 ? `+${value}` : String(value)
const count = (value: number) => value.toLocaleString("en-IN")

export default function InventoryReportsPage() {
  const { toast } = useToast()
  const [REPORT_DATE] = useState(() => dateKey(new Date()))
  const [data] = useState(() => sampleData(REPORT_DATE))
  const [exporting, setExporting] = useState(false)
  const [period, setPeriod] = useState<Period>("last30Days")
  const [customFrom, setCustomFrom] = useState(REPORT_DATE)
  const [customTo, setCustomTo] = useState(REPORT_DATE)
  const { from, to, validRange, stockIn, stockOut, adjustments, audit, trend, breakdown, adjustmentBreakdown, topProducts } = buildReport(data, REPORT_DATE, period, customFrom, customTo)
  const kpis = [
    { label: "Stock In", value: count(stockIn), detail: "Total units added", icon: PackagePlus, tone: "bg-emerald-50 text-emerald-700" },
    { label: "Stock Out", value: count(stockOut), detail: "Total units removed", icon: PackageMinus, tone: "bg-rose-50 text-rose-700" },
    { label: "Net Stock Change", value: signed(stockIn - stockOut), detail: "Stock In - Stock Out", icon: TrendingUp, tone: "bg-blue-50 text-blue-700" },
    { label: "Adjustments", value: count(adjustments), detail: "Completed stock adjustments", icon: SlidersHorizontal, tone: "bg-violet-50 text-violet-700" },
    { label: "Audit Variance", value: count(audit.missing + audit.excess), detail: "Missing + excess in completed audits", icon: ClipboardCheck, tone: "bg-cyan-50 text-cyan-700" },
  ]
  const auditMetrics = [
    { label: "Audits Completed", value: count(audit.completed) },
    { label: "Expected Quantity", value: count(audit.expected) },
    { label: "Scanned Quantity", value: count(audit.scanned) },
    { label: "Missing Quantity", value: count(audit.missing) },
    { label: "Excess Quantity", value: count(audit.excess) },
    { label: "Match Rate", value: audit.matchRate === null ? "N/A" : `${audit.matchRate.toFixed(1)}%` },
  ]
  // This report is built synchronously from local data, so `validRange` is false
  // only for a genuinely unusable custom range, never for the preset periods.
  const subtitle =
    validRange || (period !== "customRange" && period !== "singleDay")
      ? `From ${formatDate(from)} to ${formatDate(to)}`
      : "Choose a valid date range"
  const exportReport = () => {
    if (!validRange) return
    setExporting(true)
    const rows = [["Inventory Reports"], ["Period", subtitle], [], ["SUMMARY"], ...kpis.map((kpi) => [kpi.label, kpi.value]), [], ["STOCK MOVEMENT TREND"], ["Period", "Stock In", "Stock Out"], ...trend.map((row) => [row.date, row.stockIn, row.stockOut]), [], ["MOVEMENT TYPE BREAKDOWN"], ["Type", "Quantity", "Percentage"], ...breakdown.map((row) => [row.label, row.quantity, row.percentage.toFixed(1)]), [], ["STOCK ADJUSTMENT BREAKDOWN"], ["Type", "Count", "Affected Quantity"], ...adjustmentBreakdown.map((row) => [row.label, row.count, row.quantity]), [], ["AUDIT SUMMARY"], ...auditMetrics.map((row) => [row.label, row.value]), [], ["TOP STOCK MOVEMENT PRODUCTS"], ["Product", "Total Stock In", "Total Stock Out", "Net Change"], ...topProducts.map((row) => [row.product, row.stockIn, row.stockOut, row.stockIn - row.stockOut])]
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\n")
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
    const link = document.createElement("a")
    link.href = url
    link.download = `inventory-report-${from}-to-${to}.csv`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setExporting(false)
    toast({ title: "Inventory report exported", description: "Period KPIs and all five analytics sections included." })
  }

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 pb-10 text-slate-950 print:max-w-none">
      <header className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-start sm:justify-between print:border-0">
        <div><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Inventory Reports</h1><p className="mt-1.5 text-sm text-slate-500">Review stock activity during the selected period</p></div>
        <div className="flex gap-2 print:hidden"><Button variant="outline" onClick={exportReport} disabled={exporting || !validRange}>{exporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ArrowDownToLine className="mr-2 h-4 w-4" />}Export Report</Button><Button disabled={!validRange} onClick={() => window.print()} className="bg-slate-950 hover:bg-slate-800"><Printer className="mr-2 h-4 w-4" />Print Report</Button></div>
      </header>

      <DatePresetControl
        preset={period}
        onPresetChange={setPeriod}
        startDate={customFrom}
        endDate={customTo}
        onRangeChange={(from, to) => { setCustomFrom(from); setCustomTo(to) }}
        max={REPORT_DATE}
        id="inventory-report-date-range"
        className="print:hidden"
      />

      {(period === "customRange" || period === "singleDay") && !validRange && <p role="alert" className="text-sm text-rose-700">Select both dates, with From on or before To and no future dates.</p>}
      <p className="text-xs text-slate-500">{subtitle} | Sample data</p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{kpis.map((kpi) => <Card key={kpi.label} className="border-slate-200 shadow-sm"><CardContent className="p-4"><div className="flex items-start justify-between gap-2"><p className="text-sm font-medium text-slate-600">{kpi.label}</p><span className={`rounded-lg p-2 ${kpi.tone}`}><kpi.icon className="h-4 w-4" /></span></div><p className="mt-4 text-xl font-semibold">{kpi.value}</p><p className="mt-1 text-xs text-slate-400">{kpi.detail}</p></CardContent></Card>)}</div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <ReportCard title="Stock Movement Trend" subtitle={`${trend.length > 0 && trend[0].date.length === 7 ? "Monthly" : "Daily"} stock added and removed in the selected period`}>
            <CardContent className="p-5">
              <div className="mb-5 flex flex-wrap gap-5 text-xs text-slate-500"><span><span className="mr-2 inline-block h-2 w-2 rounded-full bg-amber-500" />Stock In</span><span><span className="mr-2 inline-block h-2 w-2 rounded-full bg-slate-500" />Stock Out</span></div>
              {stockIn + stockOut ? <div className="h-64" role="img" aria-label={`Stock movement trend. ${stockIn} units added and ${stockOut} removed. ${subtitle}.`}>
                <ResponsiveContainer width="100%" height="100%"><LineChart data={trend} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="date" tickFormatter={(value: string) => formatDisplayDate(value.length === 7 ? `${value}-01` : value)} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={35} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={45} />
                  <Tooltip labelFormatter={(value) => String(value).length === 7 ? String(value) : formatDate(String(value))} />
                  <Line type="linear" dataKey="stockIn" name="Stock In" stroke="#d97706" strokeWidth={2.5} dot={trend.length <= 14} activeDot={{ r: 5 }} isAnimationActive={false} />
                  <Line type="linear" dataKey="stockOut" name="Stock Out" stroke="#64748b" strokeWidth={2.5} dot={trend.length <= 14} activeDot={{ r: 5 }} isAnimationActive={false} />
                </LineChart></ResponsiveContainer>
              </div> : <EmptyState />}
            </CardContent>
          </ReportCard>
        </div>
        <ReportCard title="Movement Type Breakdown" subtitle="Share of total units moved, in either direction">
          <CardContent className="space-y-5 p-5">{breakdown.map((row) => <Breakdown key={row.label} label={row.label} quantity={row.quantity} percentage={row.percentage} />)}</CardContent>
        </ReportCard>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <ReportCard title="Stock Adjustment Breakdown" subtitle="Completed adjustments and total affected units">
          <CardContent className="space-y-6 p-5">{adjustmentBreakdown.map((row) => <Breakdown key={row.label} label={row.label} quantity={row.quantity} percentage={adjustments ? row.count / adjustments * 100 : 0} detail={`${count(row.count)} adjustments`} />)}</CardContent>
        </ReportCard>
        <ReportCard title="Audit Summary" subtitle="Audit performance from completed audits only">
          <CardContent className="p-5"><dl className="grid grid-cols-2 gap-5 sm:grid-cols-3">{auditMetrics.map((metric) => <div key={metric.label} className="rounded-lg bg-slate-50 p-3"><dt className="text-xs text-slate-500">{metric.label}{metric.label === "Match Rate" ? " %" : ""}</dt><dd className="mt-2 text-xl font-semibold tabular-nums">{metric.value}</dd></div>)}</dl>
            <div className="mt-5 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Audit match rate" aria-valuemin={0} aria-valuemax={100} aria-valuenow={audit.matchRate ?? 0} aria-valuetext={audit.matchRate === null ? "No completed audit quantities" : `${audit.matchRate.toFixed(1)}%`}><div className="h-full rounded-full bg-amber-500" style={{ width: `${audit.matchRate ?? 0}%` }} /></div>
            <p className="mt-2 text-xs text-slate-500">Match rate = matched expected units / expected quantity. Excess units are reported separately.</p>
          </CardContent>
        </ReportCard>
      </div>
      <ReportCard title="Top Stock Movement Products" subtitle="Ranked by total units moved (Stock In + Stock Out)">
        <CardContent className="p-5">{topProducts.length ? <ol className="divide-y divide-slate-100">{topProducts.map((product, index) => <li key={product.product} className="flex flex-col gap-4 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-sm font-semibold text-amber-700">{index + 1}</span><p className="text-sm font-medium">{product.product}</p></div>
          <dl className="grid shrink-0 grid-cols-3 gap-4 sm:gap-8">{[{ label: "Total Stock In", value: count(product.stockIn), tone: "text-emerald-700" }, { label: "Total Stock Out", value: count(product.stockOut), tone: "text-rose-700" }, { label: "Net Change", value: signed(product.stockIn - product.stockOut), tone: "text-slate-950" }].map((metric) => <div key={metric.label} className="sm:text-right"><dt className="text-xs text-slate-500">{metric.label}</dt><dd className={`mt-1 text-sm font-semibold tabular-nums ${metric.tone}`}>{metric.value}</dd></div>)}</dl>
        </li>)}</ol> : <EmptyState />}</CardContent>
      </ReportCard>
    </div>
  )
}

function ReportCard({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return <Card className="min-w-0 break-inside-avoid border-slate-200 shadow-sm"><CardHeader className="space-y-1.5 border-b border-slate-100 p-5"><CardTitle className="text-base font-semibold">{title}</CardTitle><p className="text-sm text-slate-500">{subtitle}</p></CardHeader>{children}</Card>
}

function Breakdown({ label, quantity, percentage, detail }: { label: string; quantity: number; percentage: number; detail?: string }) {
  return <div className="space-y-2"><div className="flex justify-between gap-2 text-sm"><span className="font-medium">{label}</span><span className="font-semibold tabular-nums">{count(quantity)} units</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentage}><div className="h-full rounded-full bg-amber-500" style={{ width: `${percentage}%` }} /></div><div className="flex justify-between text-xs text-slate-500"><span>{detail ?? "Of all units moved"}</span><span>{percentage.toFixed(1)}%</span></div></div>
}

function EmptyState() { return <p className="py-12 text-center text-sm text-slate-500">No stock activity in this date range.</p> }
