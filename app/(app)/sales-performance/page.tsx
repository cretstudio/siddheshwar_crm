"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { BarChart3, IndianRupee, Loader2, ReceiptText, Search, UserRound } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { DatePresetControl } from "@/components/date-preset-control"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useApi } from "@/hooks/use-api"
import { useToast } from "@/hooks/use-toast"
import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { formatDisplayDate, startOfToday, toISODate } from "@/lib/date"
import { DATE_RANGE_PRESET_OPTIONS, resolveDateRangePreset, type DateRangePreset } from "@/lib/date-range-presets"

type EmployeePerformance = {
  employeeId: string
  employeeName: string
  employeeCode?: string | null
  totalOrdersClosed: number
  totalRevenueGenerated: number
  commissionEarned: number
  commissionPercentage: number
}
type SalesPerformanceResponse = {
  message: string
  summary?: {
    totalOfflineOrder: number
    totalOfflineRevenue: number
    topPerformer?: {
      employeeId: string
      employeeName: string
      employeeCode?: string | null
      totalRevenueGenerated: number
    } | null
  }
  employees?: EmployeePerformance[]
  page?: number
  itemPerPage?: number
  totalItems?: number
  totalPages?: number
}
type CommissionEntry = {
  salesAmount: number
  commission: number
  rate: number
  date: string
  orderId?: string | null
  createdAt: string
  commissionAmount?: number
  commissionPercentage?: number
}
type EmployeeDetailResponse = {
  message?: string
  employee?: { id: string; name: string; employeeCode?: string | null; role?: string; commissionPercentage?: number }
  performanceSummary?: { ordersClosed: number; revenueGenerated: number; commissionEarned: number }
  // The detail endpoint carries the commission entries inline, paginated by its
  // own page/itemPerPage, so no second request is needed for the entries table.
  commissions?: CommissionEntry[]
  fromDate?: string
  toDate?: string
  page?: number
  itemPerPage?: number
  totalItems?: number
  totalPages?: number
}

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })
// Commission lines can carry paise (329.60), which the whole-rupee formatter
// above would round away, so entry amounts use their own precise formatter.
const transactionCurrency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 })
const pageSizeOptions = [10, 20, 50, 100]

// `fromDate`, `toDate` and each entry's `date` are calendar days serialised as
// UTC midnight, so `new Date(value)` renders as the previous day west of
// Greenwich. Format the date part on its own to keep the day the API meant.
function formatDateOnly(value?: string | null) {
  const parts = value?.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!parts) return "—"
  return formatDisplayDate(`${parts[1]}-${parts[2]}-${parts[3]}`)
}

function queryForPeriod(period: DateRangePreset, startDate: string, endDate: string) {
  if (period === "today") return new URLSearchParams({ filter: "today" })

  const today = toISODate(startOfToday())
  const range = resolveDateRangePreset(period, today, startDate, endDate)
    ?? (period === "allTime" ? { startDate: "1970-01-01", endDate: today } : null)
  const query = new URLSearchParams({ filter: "custom" })
  if (range) {
    query.set("startDate", range.startDate)
    query.set("endDate", range.endDate)
  }
  return query
}

export default function SalesPerformancePage() {
  const { toast } = useToast()
  const [period, setPeriod] = useState<DateRangePreset>("last30Days")
  // The range picker drafts internally and only reports a finished range on Apply,
  // so these are always a complete, applied pair.
  const [customStart, setCustomStart] = useState("")
  const [customEnd, setCustomEnd] = useState("")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [searchDraft, setSearchDraft] = useState("")
  const [search, setSearch] = useState("")
  const [viewingId, setViewingId] = useState<string | null>(null)
  const [commissionOpen, setCommissionOpen] = useState(false)
  const [commissionDraft, setCommissionDraft] = useState(0)
  const [savingCommission, setSavingCommission] = useState(false)

  // The endpoint is only asked for a custom range once one has been applied.
  const canRequestCustomRange = period !== "customRange" && period !== "singleDay" || Boolean(customStart && customEnd)

  const listUrl = useMemo(() => {
    const query = queryForPeriod(period, customStart, customEnd)
    query.set("page", String(page))
    query.set("itemPerPage", String(pageSize))
    if (search.trim()) query.set("search", search.trim())
    return `${API_ROUTES.salesPerformance.base}?${query}`
  }, [customEnd, customStart, page, pageSize, period, search])
  const performanceQuery = useApi<SalesPerformanceResponse>(listUrl, undefined, canRequestCustomRange)
  const response = performanceQuery.data
  const rows = response?.employees || []
  const summary = response?.summary
  const totalPages = Math.max(1, response?.totalPages || 1)
  const currentCommission = rows[0]?.commissionPercentage ?? 0

  useEffect(() => {
    setPage(1)
  }, [period, customStart, customEnd, search])

  const applyCustomRange = (from: string, to: string) => {
    setPage(1)
    setCustomStart(from)
    setCustomEnd(to)
  }

  const handlePeriodChange = (next: DateRangePreset) => {
    setPeriod(next)
    setPage(1)

    // Seed Custom with the current month. Without a range the endpoint cannot be
    // queried at all, which blanked the table and showed the empty state
    // before the user had picked anything.
    if (next === "customRange" || next === "singleDay") {
      const today = toISODate(startOfToday())
      const fallback = resolveDateRangePreset("last30Days", today)
      setCustomStart((current) => current || (next === "singleDay" ? today : fallback?.startDate || today))
      setCustomEnd((current) => current || today)
    }
  }

  const applySearch = () => {
    setPage(1)
    setSearch(searchDraft)
  }

  const saveCommission = async () => {
    const commissionPercentage = Math.min(100, Math.max(0, Number(commissionDraft) || 0))
    setSavingCommission(true)
    try {
      const response = await apiFetch(API_ROUTES.salesPerformance.base, {
        method: "PATCH",
        body: JSON.stringify({ commissionPercentage }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.message || "Unable to update commission percentage")
      toast({ title: "Commission updated", description: data.message || "Commission percentage updated successfully." })
      setCommissionOpen(false)
      performanceQuery.refetch()
    } catch (error) {
      toast({ title: "Unable to update commission", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" })
    } finally {
      setSavingCommission(false)
    }
  }

  const openCommission = () => {
    setCommissionDraft(currentCommission)
    setCommissionOpen(true)
  }

  return <div className="space-y-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div><h1 className="text-3xl font-bold tracking-tight">Sales Performance</h1><p className="mt-1 text-muted-foreground">Track recorded sales and commissions by sales representative.</p></div>
      <Button onClick={openCommission}>Set Commission Rate</Button>
    </div>

    <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
      <DatePresetControl preset={period} onPresetChange={handlePeriodChange} startDate={customStart} endDate={customEnd} onRangeChange={applyCustomRange} />
    </div>

    <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); applySearch() }}><Input value={searchDraft} onChange={(event) => setSearchDraft(event.target.value)} aria-label="Search by name or employee code" placeholder="Search by name or employee code" /><Button type="submit" variant="outline"><Search className="mr-2 h-4 w-4" />Search</Button></form>

    {(period === "customRange" || period === "singleDay") && !canRequestCustomRange ? <Card className="border-amber-200 bg-amber-50"><CardContent className="p-4 text-sm text-amber-950">Choose a date or date range, then select Apply.</CardContent></Card> : <>
      <div className="grid gap-4 sm:grid-cols-3"><KpiCard label="Recorded Sales" value={currency.format(summary?.totalOfflineRevenue || 0)} icon={IndianRupee} /><KpiCard label="Attributed Orders" value={String(summary?.totalOfflineOrder || 0)} icon={ReceiptText} /><KpiCard label="Top Rep by Recorded Sales" value={summary?.topPerformer?.employeeName || "—"} icon={UserRound} /></div>

      <Card className="overflow-hidden"><CardHeader><CardTitle>Sales by Representative</CardTitle><CardDescription>Totals and rankings use commission entries recorded in the selected period for all representatives matching your search. Order counts include entries linked to an order.</CardDescription></CardHeader><CardContent className="p-0">
        {performanceQuery.loading ? <LoadingState label="Loading performance..." /> : performanceQuery.error ? <ErrorState onRetry={performanceQuery.refetch} /> : !rows.length ? <EmptyState searching={Boolean(search.trim())} /> : <><div className="border-t"><Table className="w-full table-auto"><TableHeader><TableRow className="bg-muted/40 hover:bg-muted/40"><TableHead className="w-16 text-center">Rank</TableHead><TableHead>Sales Representative</TableHead><TableHead className="w-32">Employee Code</TableHead><TableHead className="w-28 text-right">Attributed Orders</TableHead><TableHead className="w-36 text-right">Recorded Sales</TableHead><TableHead className="w-40 text-right">Commission</TableHead><TableHead className="w-24 text-center">Actions</TableHead></TableRow></TableHeader><TableBody>{rows.map((employee, index) => <TableRow key={employee.employeeId}><TableCell className="text-center">{index < 3 ? <Badge variant={index === 0 ? "default" : "secondary"}>#{(page - 1) * pageSize + index + 1}</Badge> : (page - 1) * pageSize + index + 1}</TableCell><TableCell className="font-medium">{employee.employeeName}</TableCell><TableCell className="font-mono text-sm">{employee.employeeCode || "—"}</TableCell><TableCell className="text-right tabular-nums">{employee.totalOrdersClosed}</TableCell><TableCell className="text-right font-medium tabular-nums">{currency.format(employee.totalRevenueGenerated)}</TableCell><TableCell className="text-right font-medium tabular-nums">{currency.format(employee.commissionEarned)}</TableCell><TableCell className="text-center"><Button variant="ghost" size="sm" onClick={() => setViewingId(employee.employeeId)}><BarChart3 className="mr-1.5 h-4 w-4" />View</Button></TableCell></TableRow>)}</TableBody></Table></div><Pagination page={page} totalPages={totalPages} total={response?.totalItems || 0} pageSize={pageSize} onPage={setPage} onPageSize={setPageSize} /></>}
      </CardContent></Card>
    </>}

    {viewingId ? <EmployeePerformanceDrawer employeeId={viewingId} period={period} startDate={customStart} endDate={customEnd} onClose={() => setViewingId(null)} /> : null}
    <Dialog open={commissionOpen} onOpenChange={setCommissionOpen}><DialogContent className="sm:max-w-sm"><DialogHeader><DialogTitle>Set Commission Rate</DialogTitle><DialogDescription>The new rate applies to future commission calculations for all sales representatives.</DialogDescription></DialogHeader><div className="space-y-2 py-2"><Label htmlFor="commission-percent">Commission Rate</Label><div className="relative"><Input id="commission-percent" type="number" min={0} max={100} step="0.1" value={commissionDraft} onChange={(event) => setCommissionDraft(Number(event.target.value))} className="pr-9" /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span></div></div><DialogFooter><Button variant="outline" onClick={() => setCommissionOpen(false)} disabled={savingCommission}>Cancel</Button><Button onClick={() => void saveCommission()} disabled={savingCommission}>{savingCommission && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save Rate</Button></DialogFooter></DialogContent></Dialog>
  </div>
}

function EmployeePerformanceDrawer({ employeeId, period, startDate, endDate, onClose }: { employeeId: string; period: DateRangePreset; startDate: string; endDate: string; onClose: () => void }) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  // This endpoint returns the employee, the period summary and the commission
  // entries in one payload, so it is the only request the slide needs. Its page
  // and itemPerPage paginate the entries, not the employee.
  const detailUrl = useMemo(() => {
    const query = queryForPeriod(period, startDate, endDate)
    query.set("page", String(page))
    query.set("itemPerPage", String(pageSize))
    return `${API_ROUTES.salesPerformance.base}/${encodeURIComponent(employeeId)}?${query}`
  }, [employeeId, endDate, page, pageSize, period, startDate])
  const detailQuery = useApi<EmployeeDetailResponse>(detailUrl)
  useEffect(() => { setPage(1) }, [employeeId, endDate, period, startDate])
  const employee = detailQuery.data?.employee
  const summary = detailQuery.data?.performanceSummary
  const commissions = detailQuery.data?.commissions || []
  const periodLabel = DATE_RANGE_PRESET_OPTIONS.find((item) => item.value === period)?.label || "Selected period"
  const totalPages = Math.max(1, detailQuery.data?.totalPages || 1)
  const totalEntries = detailQuery.data?.totalItems ?? commissions.length

  return <Sheet open onOpenChange={(open) => !open && onClose()}><SheetContent className="w-full overflow-y-auto sm:max-w-3xl"><SheetHeader><SheetTitle>Representative Details</SheetTitle><SheetDescription>{periodLabel} sales and commission records.</SheetDescription></SheetHeader>{detailQuery.loading ? <LoadingState label="Loading employee performance..." /> : detailQuery.error ? <ErrorState onRetry={detailQuery.refetch} /> : <div className="mt-6 space-y-6"><div className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2 lg:grid-cols-4"><Detail label="Name" value={employee?.name || "—"} /><Detail label="Employee Code" value={employee?.employeeCode || "—"} /><Detail label="Role" value={employee?.role || "—"} /><Detail label="Current Commission Rate" value={employee?.commissionPercentage != null ? `${employee.commissionPercentage}%` : "—"} /></div><p className="text-sm text-muted-foreground">Reporting period {formatDateOnly(detailQuery.data?.fromDate)} – {formatDateOnly(detailQuery.data?.toDate)}</p><div className="grid gap-3 sm:grid-cols-3"><Metric label="Attributed Orders" value={String(summary?.ordersClosed || 0)} /><Metric label="Recorded Sales" value={currency.format(summary?.revenueGenerated || 0)} /><Metric label="Commission Earned" value={currency.format(summary?.commissionEarned || 0)} /></div><div><div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-semibold">Commission Entries</h3><span className="text-xs text-muted-foreground">{totalEntries} total</span></div>{commissions.length ? <div className="overflow-x-auto rounded-xl border"><Table><TableHeader><TableRow><TableHead className="text-right">Recorded Sale Amount</TableHead><TableHead className="text-right">Commission</TableHead><TableHead className="text-right">Applied Rate</TableHead><TableHead>Recorded On</TableHead><TableHead>Order</TableHead></TableRow></TableHeader><TableBody>{commissions.map((commission, index) => <TableRow key={`${commission.orderId || "no-order"}-${commission.date}-${index}`}><TableCell className="text-right tabular-nums">{transactionCurrency.format(commission.salesAmount || 0)}</TableCell><TableCell className="text-right tabular-nums">{transactionCurrency.format(commission.commissionAmount ?? commission.commission ?? 0)}</TableCell><TableCell className="text-right tabular-nums">{commission.commissionPercentage ?? commission.rate ?? 0}%</TableCell><TableCell title={commission.createdAt}>{formatDateOnly(commission.date || commission.createdAt)}</TableCell><TableCell>{commission.orderId ? <Link href={`/orders/${commission.orderId}`} className="font-mono text-xs text-primary underline-offset-4 hover:underline" title={commission.orderId}>{commission.orderId.slice(0, 8)}</Link> : "—"}</TableCell></TableRow>)}</TableBody></Table></div> : <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No commission entries for this period.</div>}{commissions.length ? <Pagination page={page} totalPages={totalPages} total={totalEntries} pageSize={pageSize} onPage={setPage} onPageSize={setPageSize} itemLabel="commission entries" /> : null}</div></div>}</SheetContent></Sheet>
}

function KpiCard({ label, value, icon: Icon }: { label: string; value: string; icon: typeof BarChart3 }) { return <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle><Icon className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><p className="truncate text-2xl font-bold" title={value}>{value}</p></CardContent></Card> }
function Detail({ label, value }: { label: string; value: string }) { return <div><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-sm font-medium">{value}</p></div> }
function Metric({ label, value }: { label: string; value: string }) { return <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-lg font-semibold">{value}</p></CardContent></Card> }
function LoadingState({ label }: { label: string }) { return <div className="flex min-h-52 items-center justify-center text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin" /> {label}</div> }
function ErrorState({ onRetry }: { onRetry: () => void }) { return <div className="flex min-h-52 flex-col items-center justify-center gap-3"><p className="text-sm text-destructive">Unable to load sales performance.</p><Button variant="outline" onClick={onRetry}>Try Again</Button></div> }
function EmptyState({ searching }: { searching: boolean }) { return <div className="flex min-h-52 flex-col items-center justify-center text-center"><ReceiptText className="mb-3 h-9 w-9 text-muted-foreground" /><p className="font-medium">{searching ? "No sales representatives match your search." : "No sales representatives to display."}</p></div> }
function Pagination({ page, totalPages, total, pageSize, onPage, onPageSize, itemLabel = "sales representatives" }: { page: number; totalPages: number; total: number; pageSize: number; onPage: (page: number) => void; onPageSize: (pageSize: number) => void; itemLabel?: string }) { const from = total ? (page - 1) * pageSize + 1 : 0; const to = Math.min(page * pageSize, total); return <div className="flex flex-col gap-3 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-muted-foreground">Showing {from}-{to} of {total} {itemLabel}</p><div className="flex flex-wrap items-center gap-2"><Select value={String(pageSize)} onValueChange={(value) => { onPageSize(Number(value)); onPage(1) }}><SelectTrigger className="h-9 w-32"><SelectValue /></SelectTrigger><SelectContent>{pageSizeOptions.map((option) => <SelectItem key={option} value={String(option)}>View {option}</SelectItem>)}</SelectContent></Select><Button size="sm" variant="outline" disabled={page === 1} onClick={() => onPage(page - 1)}>Previous</Button><span className="text-sm">Page {page} of {totalPages}</span><Button size="sm" variant="outline" disabled={page === totalPages} onClick={() => onPage(page + 1)}>Next</Button></div></div> }
