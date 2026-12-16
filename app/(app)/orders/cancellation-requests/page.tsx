"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { AlertCircle, Eye, Loader2, Search, X, XCircle } from "lucide-react"

import { DatePresetControl } from "@/components/date-preset-control"
import { TablePagination } from "@/components/table-pagination"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
import { API_ROUTES } from "@/lib/api-routes"
import { apiFetch } from "@/lib/api-client"
import { resolveDateRangePreset, type DateRangePreset } from "@/lib/date-range-presets"
import {
  buildCancellationRequestsQuery,
  normalizeCancellationRequestsResponse,
  type CancellationRequestRecord,
  type NormalizedCancellationRequestsResponse,
} from "@/lib/order-cancellation-requests"
import { formatOrderPhone } from "@/lib/order-phone-display"
import { indiaReportDate } from "@/lib/sales-report-query"
import { formatDisplayDateTime } from "@/lib/date"

type CancellationRequest = CancellationRequestRecord & {
  id: string
  orderNumber?: string
  orderStatus?: string
  deliveryStatus?: string | null
  cancelReason?: string | null
  cancellationReason?: string | null
  grandTotal?: string | number
  createdAt?: string
  updatedAt?: string
  customerName?: string
  customerPhone?: string
  customerEmail?: string
  customer?: {
    fullName?: string
    name?: string
    phone?: string
    mobileNumber?: string
    email?: string
  }
}

const ROUTE = "/orders/cancellation-requests"
const SEARCH_DEBOUNCE_MS = 300
const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })

const formatDateTime = (value?: string) => formatDisplayDateTime(value)

const customerDetails = (request: CancellationRequest) => ({
  name: request.customer?.fullName || request.customer?.name || request.customerName || "Unnamed customer",
  phone: request.customer?.phone || request.customer?.mobileNumber || request.customerPhone || "",
  email: request.customer?.email || request.customerEmail || "",
})

export default function CancellationRequestsPage() {
  const [today] = useState(() => indiaReportDate())
  const [searchInput, setSearchInput] = useFilterPrefs(ROUTE, "searchInput", "")
  const [search, setSearch] = useFilterPrefs(ROUTE, "search", "")
  const [page, setPage] = useFilterPrefs(ROUTE, "page", 1)
  const [pageSize, setPageSize] = useFilterPrefs(ROUTE, "pageSize", 10)
  const [order, setOrder] = useFilterPrefs<"asc" | "desc">(ROUTE, "order", "desc")
  const [datePreset, setDatePreset] = useFilterPrefs<DateRangePreset>(ROUTE, "datePreset", "allTime")
  const [fromDate, setFromDate] = useFilterPrefs(ROUTE, "fromDate", today)
  const [toDate, setToDate] = useFilterPrefs(ROUTE, "toDate", today)
  const [result, setResult] = useState<NormalizedCancellationRequestsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [requestVersion, setRequestVersion] = useState(0)

  useEffect(() => {
    if (searchInput === search) return
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [search, searchInput, setPage, setSearch])

  const selectedRange = resolveDateRangePreset(datePreset, today, fromDate, toDate)
  const queryString = useMemo(() => buildCancellationRequestsQuery({
    page,
    itemPerPage: pageSize,
    fromDate: selectedRange?.startDate,
    toDate: selectedRange?.endDate,
    search,
    order,
  }).toString(), [order, page, pageSize, search, selectedRange?.endDate, selectedRange?.startDate])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError("")

    void apiFetch(`${API_ROUTES.orders.cancellationRequests}?${queryString}`)
      .then(async (response) => {
        const body = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(body?.message || body?.error || "Unable to load cancellation requests.")
        if (!cancelled) setResult(normalizeCancellationRequestsResponse(body, page, pageSize))
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Unable to load cancellation requests.")
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => { cancelled = true }
  }, [page, pageSize, queryString, requestVersion])

  const totalPages = Math.max(1, result?.pages || 1)
  useEffect(() => {
    if (result && page > totalPages) setPage(totalPages)
  }, [page, result, setPage, totalPages])

  const hasFilters = Boolean(search || searchInput || datePreset !== "allTime" || order !== "desc")
  const resetFilters = () => {
    setSearchInput("")
    setSearch("")
    setDatePreset("allTime")
    setFromDate(today)
    setToDate(today)
    setOrder("desc")
    setPage(1)
  }
  const requests = (result?.requests || []) as CancellationRequest[]

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 pb-10">
      <header className="border-b border-slate-200 pb-6">
        <div className="flex items-start gap-3">
          <span className="rounded-xl bg-amber-50 p-2.5 text-amber-700"><XCircle className="h-5 w-5" /></span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Cancellation Requests</h1>
            <p className="mt-1.5 text-sm text-slate-500">Review customer cancellation requests before approving or rejecting them.</p>
          </div>
        </div>
      </header>

      <Card className="border-slate-200 shadow-sm">
        <CardContent className="p-4 sm:p-5">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="relative w-full xl:max-w-md">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                maxLength={200}
                placeholder="Search order or customer"
                aria-label="Search cancellation requests"
                className="h-9 pl-9"
              />
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <DatePresetControl
                id="cancellation-request-date-range"
                preset={datePreset}
                onPresetChange={(preset) => { setDatePreset(preset); setPage(1) }}
                startDate={fromDate}
                endDate={toDate}
                onRangeChange={(from, to) => { setFromDate(from); setToDate(to); setPage(1) }}
                max={today}
              />
              <Select value={order} onValueChange={(value: "asc" | "desc") => { setOrder(value); setPage(1) }}>
                <SelectTrigger className="h-9 w-full sm:w-44" aria-label="Sort cancellation requests"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="desc">Newest first</SelectItem><SelectItem value="asc">Oldest first</SelectItem></SelectContent>
              </Select>
              {hasFilters ? <Button type="button" variant="ghost" size="sm" onClick={resetFilters}><X className="h-4 w-4" />Reset</Button> : null}
            </div>
          </div>
          <p className="mt-3 text-xs text-slate-500">Date filters use the order creation date.</p>
        </CardContent>
      </Card>

      {error ? <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertTitle>Unable to refresh requests</AlertTitle><AlertDescription className="flex flex-wrap items-center justify-between gap-3"><span>{error}</span><Button type="button" variant="outline" size="sm" onClick={() => setRequestVersion((value) => value + 1)}>Retry</Button></AlertDescription></Alert> : null}

      <Card className="overflow-hidden border-slate-200 shadow-sm">
        <div className="flex items-center justify-between gap-3 border-b p-4 sm:p-5">
          <div><h2 className="font-semibold">Pending review</h2><p className="mt-1 text-xs text-slate-500">{result ? `${result.total.toLocaleString("en-IN")} requests` : "Loading requests..."}</p></div>
          {loading && result ? <span className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Updating</span> : null}
        </div>
        {loading && !result ? <LoadingRows /> : requests.length === 0 ? <EmptyState filtered={hasFilters} onReset={resetFilters} /> : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <Table>
                <TableHeader><TableRow className="bg-slate-50/80"><TableHead>Order</TableHead><TableHead>Customer</TableHead><TableHead>Reason</TableHead><TableHead>Amount</TableHead><TableHead>Created</TableHead><TableHead className="text-right">Action</TableHead></TableRow></TableHeader>
                <TableBody>{requests.map((request) => <RequestRow key={request.id} request={request} />)}</TableBody>
              </Table>
            </div>
            <div className="divide-y md:hidden">{requests.map((request) => <RequestCard key={request.id} request={request} />)}</div>
            <TablePagination page={page} totalItems={result?.total || 0} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} itemLabel="requests" />
          </>
        )}
      </Card>
    </div>
  )
}

function OrderLink({ request }: { request: CancellationRequest }) {
  return <div><Link href={`/orders/${encodeURIComponent(request.id)}`} className="font-semibold text-slate-900 hover:text-primary hover:underline">{request.orderNumber || request.id}</Link><div className="mt-1 flex flex-wrap gap-1"><Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700">Cancellation requested</Badge>{request.deliveryStatus ? <Badge variant="outline">{request.deliveryStatus.replaceAll("_", " ")}</Badge> : null}</div></div>
}

function Customer({ request }: { request: CancellationRequest }) {
  const customer = customerDetails(request)
  return <div className="min-w-48"><p className="font-medium">{customer.name}</p><p className="mt-1 text-xs text-slate-500">{formatOrderPhone(customer.phone, "No phone")}</p><p className="max-w-64 break-all text-xs text-slate-500">{customer.email || "No email"}</p></div>
}

function ReviewButton({ request }: { request: CancellationRequest }) {
  return <Button asChild size="sm" variant="outline"><Link href={`/orders/${encodeURIComponent(request.id)}`}><Eye className="h-4 w-4" />Review</Link></Button>
}

function RequestRow({ request }: { request: CancellationRequest }) {
  return <TableRow><TableCell><OrderLink request={request} /></TableCell><TableCell><Customer request={request} /></TableCell><TableCell className="max-w-xs"><p className="line-clamp-3 text-sm">{request.cancelReason || request.cancellationReason || "No reason provided"}</p></TableCell><TableCell className="font-medium tabular-nums">{currency.format(Number(request.grandTotal) || 0)}</TableCell><TableCell className="whitespace-nowrap">{formatDateTime(request.createdAt)}</TableCell><TableCell className="text-right"><ReviewButton request={request} /></TableCell></TableRow>
}

function RequestCard({ request }: { request: CancellationRequest }) {
  return <article className="space-y-4 p-4"><OrderLink request={request} /><Customer request={request} /><dl className="grid grid-cols-2 gap-3 text-sm"><div className="col-span-2"><dt className="text-xs text-slate-500">Reason</dt><dd className="mt-1">{request.cancelReason || request.cancellationReason || "No reason provided"}</dd></div><div><dt className="text-xs text-slate-500">Amount</dt><dd className="mt-1 font-medium">{currency.format(Number(request.grandTotal) || 0)}</dd></div><div><dt className="text-xs text-slate-500">Created</dt><dd className="mt-1">{formatDateTime(request.createdAt)}</dd></div></dl><div className="flex justify-end"><ReviewButton request={request} /></div></article>
}

function LoadingRows() {
  return <div className="space-y-4 p-5" aria-label="Loading cancellation requests">{Array.from({ length: 5 }, (_, index) => <div key={index} className="grid grid-cols-2 gap-4 md:grid-cols-6">{Array.from({ length: 6 }, (_, cell) => <Skeleton key={cell} className="h-10" />)}</div>)}</div>
}

function EmptyState({ filtered, onReset }: { filtered: boolean; onReset: () => void }) {
  return <div className="flex min-h-72 flex-col items-center justify-center px-5 text-center"><XCircle className="h-10 w-10 text-slate-300" /><h2 className="mt-4 text-lg font-semibold">{filtered ? "No cancellation requests match these filters." : "No cancellation requests need review."}</h2><p className="mt-2 max-w-md text-sm text-slate-500">{filtered ? "Try changing the order/customer search or date range." : "New customer cancellation requests will appear here."}</p>{filtered ? <Button type="button" className="mt-4" variant="outline" onClick={onReset}>Reset filters</Button> : null}</div>
}
