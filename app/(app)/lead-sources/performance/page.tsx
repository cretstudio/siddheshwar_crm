"use client"

import Link from "next/link"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { BarChart3, Download, Eye, IndianRupee, Loader2, ReceiptText, Search, Trophy } from "lucide-react"

import { DatePresetControl } from "@/components/date-preset-control"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useApi } from "@/hooks/use-api"
import { useToast } from "@/hooks/use-toast"
import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { startOfToday, toISODate } from "@/lib/date"
import { resolveDateRangePreset, type DateRangePreset } from "@/lib/date-range-presets"
import { filterWorkbookRows } from "@/lib/filter-workbook-rows"
import { excludeAdminLeadSources, isAdminLeadSource } from "@/lib/lead-source"

type LeadSourceSummaryRow = {
  leadSourceId: string
  name: string
  totalOrders: number
  attributedRevenue: string
}

type LeadSourceSummaryResponse = {
  success: boolean
  message: string
  data?: {
    totalOrders: number
    totalAttributedRevenue: string
    leadSources: LeadSourceSummaryRow[]
  }
}

type LeadSourceHistoryEntry = {
  id?: string
  orderId?: string | null
  orderNumber?: string | null
  orderAmount?: string | number | null
  attributedRevenue?: string | number | null
  leadSourceAmount?: string | number | null
  leadValue?: string | number | null
  createdAt?: string | null
  adminId?: string | null
  adminName?: string | null
  admin?: { name?: string; fullName?: string } | null
  order?: { id?: string; orderNumber?: string; grandTotal?: string | number } | null
}

type LeadSourceHistoryResponse = {
  success: boolean
  message: string
  data?: {
    leadSource?: { id?: string; name?: string; slug?: string; type?: string }
    totalAmount?: string
    totalOrders?: number
    history?: LeadSourceHistoryEntry[]
    pagination?: {
      page?: number
      limit?: number
      totalRecords?: number
      totalPages?: number
      hasNextPage?: boolean
      hasPreviousPage?: boolean
    }
  }
}

type PerformanceRow = LeadSourceSummaryRow & {
  revenue: number
  averageOrderValue: number
  revenueShare: number
}

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
})
const preciseCurrency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const number = new Intl.NumberFormat("en-IN")
const pageSizeOptions = [10, 20, 50, 100]

const amount = (value: unknown) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

export default function LeadSourcePerformancePage() {
  const { toast } = useToast()
  const [period, setPeriod] = useState<DateRangePreset>("allTime")
  const [customStart, setCustomStart] = useState("")
  const [customEnd, setCustomEnd] = useState("")
  const [searchDraft, setSearchDraft] = useState("")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [viewingSource, setViewingSource] = useState<LeadSourceSummaryRow | null>(null)
  const [exporting, setExporting] = useState(false)
  const exportInFlight = useRef(false)
  const canRequest = period !== "customRange" && period !== "singleDay" || Boolean(customStart && customEnd)
  const summaryDateQuery = useMemo(() => {
    const range = resolveDateRangePreset(period, toISODate(startOfToday()), customStart, customEnd)
    return range ? "?" + new URLSearchParams({ fromDate: range.startDate, toDate: range.endDate }).toString() : ""
  }, [customEnd, customStart, period])
  const summaryUrl = API_ROUTES.leadSources.summary + summaryDateQuery
  const summaryQuery = useApi<LeadSourceSummaryResponse>(summaryUrl, undefined, canRequest)

  const summary = summaryQuery.data?.data
  const visibleSources = useMemo(() => excludeAdminLeadSources(summary?.leadSources || []), [summary?.leadSources])
  const visibleTotalRevenue = useMemo(() => visibleSources.reduce((total, source) => total + amount(source.attributedRevenue), 0), [visibleSources])
  const visibleTotalOrders = useMemo(() => visibleSources.reduce((total, source) => total + source.totalOrders, 0), [visibleSources])
  const rows = useMemo<PerformanceRow[]>(() => visibleSources
    .map((source) => {
      const revenue = amount(source.attributedRevenue)
      return {
        ...source,
        revenue,
        averageOrderValue: source.totalOrders ? revenue / source.totalOrders : 0,
        revenueShare: visibleTotalRevenue ? revenue / visibleTotalRevenue * 100 : 0,
      }
    })
    .sort((a, b) => b.revenue - a.revenue || b.totalOrders - a.totalOrders || a.name.localeCompare(b.name)), [visibleSources, visibleTotalRevenue])
  const keyword = search.trim().toLowerCase()
  const matchesSourceSearch = useCallback((name: string) => name.toLowerCase().includes(keyword), [keyword])
  const filteredRows = useMemo(() => rows.filter((row) => matchesSourceSearch(row.name)), [rows, matchesSourceSearch])
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize))
  const visibleRows = filteredRows.slice((page - 1) * pageSize, page * pageSize)

  useEffect(() => { setPage(1) }, [search])
  useEffect(() => { setPage(1) }, [customEnd, customStart, period])
  useEffect(() => { if (page > totalPages) setPage(totalPages) }, [page, totalPages])

  const handlePeriodChange = (next: DateRangePreset) => {
    setPeriod(next)
    if (next === "customRange" || next === "singleDay") {
      const today = toISODate(startOfToday())
      const fallback = resolveDateRangePreset("last30Days", today)
      setCustomStart((current) => current || (next === "singleDay" ? today : fallback?.startDate || today))
      setCustomEnd((current) => current || today)
    }
  }

  const exportSummary = async () => {
    if (!canRequest || exportInFlight.current) return
    exportInFlight.current = true
    setExporting(true)
    try {
      const response = await apiFetch(API_ROUTES.leadSources.summaryExport + summaryDateQuery, {
        method: "GET",
        cache: "no-store",
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        throw new Error(data?.message || data?.error || "Failed to export lead source performance.")
      }

      // Search and the Admin source exclusion are applied locally on the performance page.
      const file = await filterWorkbookRows(
        await response.blob(),
        "Source",
        (name) => !isAdminLeadSource({ name }) && matchesSourceSearch(name),
      )
      if (!file) {
        toast({ title: "No matching lead sources to export" })
        return
      }

      const url = URL.createObjectURL(file)
      const link = document.createElement("a")
      link.href = url
      link.download = response.headers.get("content-disposition")?.match(/filename="([^"]+\.xlsx)"/i)?.[1] || "lead-source-summary.xlsx"
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      toast({
        title: "Unable to export lead source performance",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      exportInFlight.current = false
      setExporting(false)
    }
  }

  return <div className="space-y-6">
    <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
      <div>
      <h1 className="text-3xl font-bold tracking-tight">Source Performance</h1>
      <p className="mt-1 text-muted-foreground">Orders and attributed revenue across all lead sources for the selected period.</p>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <DatePresetControl preset={period} onPresetChange={handlePeriodChange} startDate={customStart} endDate={customEnd} onRangeChange={(from, to) => { setCustomStart(from); setCustomEnd(to) }} />
        <Button type="button" variant="outline" onClick={() => void exportSummary()} disabled={!canRequest || exporting}>
          {exporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
          {exporting ? "Exporting..." : "Export Excel"}
        </Button>
      </div>
    </div>

    <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); setSearch(searchDraft) }}>
      <Input value={searchDraft} onChange={(event) => setSearchDraft(event.target.value)} placeholder="Search lead source" />
      <Button type="submit" variant="outline"><Search className="mr-2 h-4 w-4" />Search</Button>
    </form>

    <div className="grid gap-4 sm:grid-cols-3">
      <KpiCard label="Total Revenue" value={currency.format(visibleTotalRevenue)} icon={IndianRupee} />
      <KpiCard label="Attributed Orders" value={number.format(visibleTotalOrders)} icon={ReceiptText} />
      <KpiCard label="Top Source" value={rows[0]?.name || "—"} icon={Trophy} />
    </div>

    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle>Source Revenue</CardTitle>
        <CardDescription>Attributed revenue from the selected period, including inactive and deleted sources.</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {!canRequest ? <div className="p-6 text-sm text-muted-foreground">Select the required date, then click Apply to load the range.</div> : summaryQuery.loading ? <LoadingState label="Loading source performance..." /> : summaryQuery.error ? <ErrorState message={summaryQuery.error} onRetry={summaryQuery.refetch} /> : !visibleRows.length ? <EmptyState /> : <>
          <div className="overflow-x-auto border-t">
            <Table>
              <TableHeader><TableRow className="bg-muted/40 hover:bg-muted/40"><TableHead className="w-20 text-center">Rank</TableHead><TableHead>Source</TableHead><TableHead className="w-32 text-right">Orders</TableHead><TableHead className="w-44 text-right">Revenue</TableHead><TableHead className="w-44 text-right">Average Order Value</TableHead><TableHead className="w-28 text-right">Share</TableHead><TableHead className="w-24 text-center">Actions</TableHead></TableRow></TableHeader>
              <TableBody>{visibleRows.map((row, index) => {
                const rank = (page - 1) * pageSize + index + 1
                return <TableRow key={row.leadSourceId}><TableCell className="text-center">{rank <= 3 ? <Badge variant={rank === 1 ? "default" : "secondary"}>#{rank}</Badge> : rank}</TableCell><TableCell className="font-medium">{row.name}</TableCell><TableCell className="text-right tabular-nums">{number.format(row.totalOrders)}</TableCell><TableCell className="text-right font-medium tabular-nums">{currency.format(row.revenue)}</TableCell><TableCell className="text-right tabular-nums">{currency.format(row.averageOrderValue)}</TableCell><TableCell className="text-right tabular-nums">{row.revenueShare.toFixed(1)}%</TableCell><TableCell className="text-center"><Button variant="ghost" size="sm" onClick={() => setViewingSource(row)}><Eye className="mr-1.5 h-4 w-4" />View</Button></TableCell></TableRow>
              })}</TableBody>
            </Table>
          </div>
          <Pagination page={page} totalPages={totalPages} total={filteredRows.length} pageSize={pageSize} onPage={setPage} onPageSize={setPageSize} itemLabel="sources" />
        </>}
      </CardContent>
    </Card>

    {viewingSource ? <LeadSourceHistoryDrawer source={viewingSource} onClose={() => setViewingSource(null)} /> : null}
  </div>
}

function LeadSourceHistoryDrawer({ source, onClose }: { source: LeadSourceSummaryRow; onClose: () => void }) {
  const [period, setPeriod] = useState<DateRangePreset>("allTime")
  const [customStart, setCustomStart] = useState("")
  const [customEnd, setCustomEnd] = useState("")
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const canRequest = period !== "customRange" && period !== "singleDay" || Boolean(customStart && customEnd)
  const historyUrl = useMemo(() => {
    const query = new URLSearchParams({ page: String(page), limit: String(pageSize), sortOrder })
    const range = resolveDateRangePreset(period, toISODate(startOfToday()), customStart, customEnd)
    if (range) {
      query.set("fromDate", range.startDate)
      query.set("toDate", range.endDate)
    }
    return `${API_ROUTES.leadSources.history(source.leadSourceId)}?${query}`
  }, [customEnd, customStart, page, pageSize, period, sortOrder, source.leadSourceId])
  const historyQuery = useApi<LeadSourceHistoryResponse>(historyUrl, undefined, canRequest)
  const data = historyQuery.data?.data
  const rows = data?.history || []
  const pagination = data?.pagination
  const totalPages = Math.max(1, pagination?.totalPages || 1)
  const totalRecords = pagination?.totalRecords ?? rows.length

  useEffect(() => { setPage(1) }, [customEnd, customStart, period, sortOrder, source.leadSourceId])

  const handlePeriodChange = (next: DateRangePreset) => {
    setPeriod(next)
    if (next === "customRange" || next === "singleDay") {
      const today = toISODate(startOfToday())
      const fallback = resolveDateRangePreset("last30Days", today)
      setCustomStart((current) => current || (next === "singleDay" ? today : fallback?.startDate || today))
      setCustomEnd((current) => current || today)
    }
  }

  return <Sheet open onOpenChange={(open) => !open && onClose()}><SheetContent className="w-full overflow-y-auto sm:max-w-4xl"><SheetHeader><SheetTitle>{source.name} History</SheetTitle><SheetDescription>Orders and attributed revenue for this lead source.</SheetDescription></SheetHeader><div className="mt-6 space-y-5">
    <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between"><DatePresetControl preset={period} onPresetChange={handlePeriodChange} startDate={customStart} endDate={customEnd} onRangeChange={(from, to) => { setCustomStart(from); setCustomEnd(to) }} /><Select value={sortOrder} onValueChange={(value) => setSortOrder(value as "newest" | "oldest")}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="newest">Newest first</SelectItem><SelectItem value="oldest">Oldest first</SelectItem></SelectContent></Select></div>
    <div className="grid gap-3 sm:grid-cols-2"><KpiCard label="Attributed Revenue" value={preciseCurrency.format(amount(data?.totalAmount))} icon={IndianRupee} /><KpiCard label="Total Orders" value={number.format(data?.totalOrders || 0)} icon={ReceiptText} /></div>
    {!canRequest ? <Card className="border-amber-200 bg-amber-50"><CardContent className="p-4 text-sm text-amber-950">Select the required date, then click Apply to load the range.</CardContent></Card> : historyQuery.loading ? <LoadingState label="Loading source history..." /> : historyQuery.error ? <ErrorState message={historyQuery.error} onRetry={historyQuery.refetch} /> : !rows.length ? <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">No history found for this period.</div> : <div className="overflow-hidden rounded-xl border"><Table><TableHeader><TableRow><TableHead>Order</TableHead><TableHead>Admin</TableHead><TableHead className="text-right">Order Amount</TableHead><TableHead className="text-right">Attributed Revenue</TableHead><TableHead>Date</TableHead></TableRow></TableHeader><TableBody>{rows.map((row, index) => {
      const orderId = row.orderId || row.order?.id || ""
      const orderNumber = row.orderNumber || row.order?.orderNumber || (orderId ? orderId.slice(0, 8) : "—")
      const orderAmount = row.orderAmount ?? row.order?.grandTotal
      const attributedAmount = row.attributedRevenue ?? row.leadSourceAmount ?? row.leadValue
      const adminName = row.adminName || row.admin?.name || row.admin?.fullName
      const adminLabel = adminName || (row.adminId ? row.adminId.slice(0, 8) : "—")
      return <TableRow key={row.id || `${orderId}-${row.createdAt || index}`}><TableCell>{orderId ? <Link href={`/orders/${encodeURIComponent(orderId)}`} className="font-medium text-primary underline-offset-4 hover:underline">{orderNumber}</Link> : orderNumber}</TableCell><TableCell title={row.adminId || adminName || undefined}>{adminLabel}</TableCell><TableCell className="text-right tabular-nums">{orderAmount == null ? "—" : preciseCurrency.format(amount(orderAmount))}</TableCell><TableCell className="text-right font-medium tabular-nums">{attributedAmount == null ? "—" : preciseCurrency.format(amount(attributedAmount))}</TableCell><TableCell>{formatDateTime(row.createdAt)}</TableCell></TableRow>
    })}</TableBody></Table><Pagination page={page} totalPages={totalPages} total={totalRecords} pageSize={pageSize} onPage={setPage} onPageSize={setPageSize} itemLabel="records" /></div>}
  </div></SheetContent></Sheet>
}

function formatDateTime(value?: string | null) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(date)
}

function KpiCard({ label, value, icon: Icon }: { label: string; value: string; icon: typeof BarChart3 }) {
  return <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle><Icon className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><p className="truncate text-2xl font-bold" title={value}>{value}</p></CardContent></Card>
}

function LoadingState({ label }: { label: string }) { return <div className="flex min-h-52 items-center justify-center text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin" />{label}</div> }
function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) { return <div className="flex min-h-52 flex-col items-center justify-center gap-3"><p className="text-sm text-destructive">{message}</p><Button variant="outline" onClick={onRetry}>Try Again</Button></div> }
function EmptyState() { return <div className="flex min-h-52 flex-col items-center justify-center text-center"><ReceiptText className="mb-3 h-9 w-9 text-muted-foreground" /><p className="font-medium">No lead source revenue found</p></div> }

function Pagination({ page, totalPages, total, pageSize, onPage, onPageSize, itemLabel }: { page: number; totalPages: number; total: number; pageSize: number; onPage: (page: number) => void; onPageSize: (pageSize: number) => void; itemLabel: string }) {
  const from = total ? (page - 1) * pageSize + 1 : 0
  const to = Math.min(page * pageSize, total)
  return <div className="flex flex-col gap-3 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-muted-foreground">Showing {from}-{to} of {total} {itemLabel}</p><div className="flex flex-wrap items-center gap-2"><Select value={String(pageSize)} onValueChange={(value) => { onPageSize(Number(value)); onPage(1) }}><SelectTrigger className="h-9 w-32"><SelectValue /></SelectTrigger><SelectContent>{pageSizeOptions.map((option) => <SelectItem key={option} value={String(option)}>View {option}</SelectItem>)}</SelectContent></Select><Button size="sm" variant="outline" disabled={page === 1} onClick={() => onPage(page - 1)}>Previous</Button><span className="text-sm">Page {page} of {totalPages}</span><Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>Next</Button></div></div>
}
