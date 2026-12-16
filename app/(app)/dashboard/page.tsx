"use client"

import type React from "react"
import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  AlertTriangle,
  BarChart3,
  Boxes,
  Eye,
  FileText,
  PackagePlus,
  Plus,
  Printer,
  ReceiptText,
  Send,
  ShoppingBag,
  ShoppingCart,
  Truck,
  Users,
} from "lucide-react"
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import { DatePresetControl } from "@/components/date-preset-control"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useApi } from "@/hooks/use-api"
import { apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import {
  calculatePercentageChange,
  getPreviousEquivalentRange,
  normalizePaymentChannelBreakdown,
  type DateOnlyRange,
} from "@/lib/dashboard-period"
import { resolveDateRangePreset, type DateRangePreset } from "@/lib/date-range-presets"
import { normalizeCancellationRequestsResponse } from "@/lib/order-cancellation-requests"
import { indiaReportDate, salesReportQuery } from "@/lib/sales-report-query"
import { cn } from "@/lib/utils"
import { formatDisplayDate, formatDisplayDateTime } from "@/lib/date"

type Status =
  | "ACTIVE"
  | "INACTIVE"
  | "PENDING"
  | "CONFIRMED"
  | "PAID"
  | "FAILED"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED"
  | "LOW_STOCK"
  | "CRITICAL"
  | "IN_TRANSIT"
  | "SUSPENDED"

type RecentOrder = {
  id: string
  code: string
  customerName: string
  source: string
  amount: number | null
  paymentStatus: Status
  status: Status
  createdAt: string
}

type LowStockProduct = {
  id: string
  name: string
  sku: string
  currentStock: number | null
  status: Status
}

type DataColumn<T> = {
  header: string
  className?: string
  cell: (row: T) => React.ReactNode
}

type DashboardResponse = {
  success?: boolean
  message?: string
  data?: {
    summary?: { totalCustomers?: number }
    ordersOverview?: {
      confirmedOrder?: number
      pendingOrders?: number
      returnOrders?: number
      shippedOrders?: number
      deliveredOrders?: number
      cancelledOrders?: number
    }
    inventoryOverview?: {
      totalProducts?: number
      totalVariants?: number
      inStockProducts?: number
      lowStockProducts?: number
      outOfStockProducts?: number
    }
    customerOverview?: {
      totalCustomers?: number
      newCustomers?: number
      repeatCustomers?: number
    }
    latestOrders?: Array<{
      id?: string
      orderNumber?: string
      customer?: { name?: string | null } | null
      source?: string
      amount?: number
      paymentStatus?: string
      orderStatus?: string
      date?: string
    }>
  }
}

type SalesReportData = {
  filter?: { startDate?: string; endDate?: string; timezone?: string; interval?: string }
  summary?: { totalRevenue?: number; averageOrderValue?: number; totalOrders?: number }
  revenueTrend?: Array<{ date: string; revenue: number; orders: number }>
  salesSourceBreakdown?: Array<{ source: string; revenue: number; percentage: number; orders: number }>
  paymentMethodBreakdown?: {
    online?: { revenue?: number; orders?: number; methods?: Array<{ method?: string; revenue?: number }> }
    offline?: { revenue?: number; orders?: number; methods?: Array<{ method?: string; revenue?: number }> }
  }
  topProducts?: Array<{ id: string; name: string; unitsSold: number; revenue?: number }>
  topPerformingCategories?: Array<{ id: string | null; name: string; unitsSold: number; revenue?: number }>
}

type SalesReportResponse = { success?: boolean; message?: string; data?: SalesReportData }

type LowStockProductsResponse = {
  success?: boolean
  data?: {
    products?: Array<{
      productId?: string
      productName?: string
      sku?: string
      currentStock?: number
      status?: string
    }>
  }
}

type ReturnRequestsResponse = {
  returns?: Array<{ status?: string }>
  total?: number
  totalCount?: number
  data?: {
    returns?: Array<{ status?: string }>
    total?: number
    totalCount?: number
    pending?: number
    pendingCount?: number
  }
}

const DASHBOARD_DATE_OPTIONS: ReadonlyArray<{ value: DateRangePreset; label: string }> = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "last7Days", label: "Last 7 Days" },
  { value: "last30Days", label: "Last 30 Days" },
  { value: "singleDay", label: "Single Day" },
  { value: "customRange", label: "Custom Range" },
]

const CUSTOM_RANGE_MAX_DAYS = 366
const supportedStatuses: Status[] = [
  "ACTIVE", "INACTIVE", "PENDING", "CONFIRMED", "PAID", "FAILED", "SHIPPED", "DELIVERED",
  "CANCELLED", "LOW_STOCK", "CRITICAL", "IN_TRANSIT", "SUSPENDED",
]
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 })

const finiteNumber = (value: unknown): number | null => {
  const number = Number(value)
  return value !== null && value !== undefined && value !== "" && Number.isFinite(number) ? number : null
}
const metric = (value: unknown) => finiteNumber(value)?.toLocaleString("en-IN") ?? "—"
const currency = (value: unknown) => {
  const number = finiteNumber(value)
  return number === null ? "—" : money.format(number)
}
const toStatus = (value: string | undefined, fallback: Status): Status =>
  supportedStatuses.includes(value as Status) ? (value as Status) : fallback
const formatLabel = (value: string) => value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())
const dateShift = (value: string, days: number) => {
  const [year, month, day] = value.split("-").map(Number)
  const date = new Date(Date.UTC(year, month - 1, day + days))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`
}
const dashboardQuery = (range: DateOnlyRange) => `${API_ROUTES.dashboard.base}?${new URLSearchParams({
  filter: "CUSTOM",
  startDate: range.startDate,
  endDate: range.endDate,
}).toString()}`
const reportQuery = (range: DateOnlyRange) => {
  const result = salesReportQuery("CUSTOM", range.startDate, range.endDate)
  return result.query ? `${API_ROUTES.reports.base}/sales?${result.query}` : ""
}

export default function Dashboard() {
  const router = useRouter()
  const [today] = useState(() => indiaReportDate())
  const [dateRange, setDateRange] = useState<DateRangePreset>("last30Days")
  const [customStartDate, setCustomStartDate] = useState(() => dateShift(indiaReportDate(), -29))
  const [customEndDate, setCustomEndDate] = useState(() => indiaReportDate())
  const [sales, setSales] = useState<SalesReportData | null>(null)
  const [previousSales, setPreviousSales] = useState<SalesReportData | null>(null)
  const [salesLoading, setSalesLoading] = useState(true)
  const [salesError, setSalesError] = useState<string | null>(null)
  const [salesRetry, setSalesRetry] = useState(0)

  const selectedRange = useMemo(
    () => resolveDateRangePreset(dateRange, today, customStartDate, customEndDate),
    [customEndDate, customStartDate, dateRange, today],
  )
  const previousRange = useMemo(
    () => selectedRange ? getPreviousEquivalentRange(selectedRange) : null,
    [selectedRange],
  )
  const rangeReady = Boolean(selectedRange && previousRange)

  const {
    data: periodDashboardResponse,
    loading: periodDashboardLoading,
    error: periodDashboardError,
    refetch: refetchPeriodDashboard,
  } = useApi<DashboardResponse>(selectedRange ? dashboardQuery(selectedRange) : API_ROUTES.dashboard.base, undefined, rangeReady)
  const {
    data: operationalDashboardResponse,
    loading: operationalLoading,
    error: operationalError,
    refetch: refetchOperational,
  } = useApi<DashboardResponse>(dashboardQuery({ startDate: "1970-01-01", endDate: today }))
  const {
    data: lowStockResponse,
    loading: lowStockLoading,
    error: lowStockError,
    refetch: refetchLowStock,
  } = useApi<LowStockProductsResponse>(
    `${API_ROUTES.dashboard.base}/low-stock-products?page=1&itemPerPage=10&sortBy=currentStock&order=asc`,
  )
  const {
    data: cancellationResponse,
    loading: cancellationLoading,
    error: cancellationError,
    refetch: refetchCancellations,
  } = useApi<unknown>(`${API_ROUTES.orders.cancellationRequests}?page=1&itemPerPage=1&order=desc`)
  const {
    data: returnsResponse,
    loading: returnsLoading,
    error: returnsError,
    refetch: refetchReturns,
  } = useApi<ReturnRequestsResponse>(`${API_ROUTES.orders.base}/returns?status=PENDING&itemPerPage=1&page=1`)

  useEffect(() => {
    let cancelled = false
    if (!selectedRange || !previousRange) {
      setSalesLoading(false)
      return () => { cancelled = true }
    }

    const load = async (range: DateOnlyRange) => {
      const response = await apiFetchDeduped(reportQuery(range), { cache: "no-store" })
      const body = (await response.json().catch(() => ({}))) as SalesReportResponse
      if (!response.ok || !body.success || !body.data) throw new Error(body.message || "Unable to load sales performance.")
      return body.data
    }

    setSalesLoading(true)
    setSalesError(null)
    setSales(null)
    setPreviousSales(null)
    Promise.allSettled([load(selectedRange), load(previousRange)])
      .then(([current, previous]) => {
        if (cancelled) return
        if (current.status === "rejected") {
          setSales(null)
          setPreviousSales(null)
          setSalesError(current.reason instanceof Error ? current.reason.message : "Unable to load sales performance.")
          return
        }
        setSales(current.value)
        setPreviousSales(previous.status === "fulfilled" ? previous.value : null)
      })
      .finally(() => { if (!cancelled) setSalesLoading(false) })

    return () => { cancelled = true }
  }, [previousRange?.endDate, previousRange?.startDate, salesRetry, selectedRange?.endDate, selectedRange?.startDate])

  const periodData = periodDashboardResponse?.data
  const operationalData = operationalDashboardResponse?.data
  const inventory = operationalData?.inventoryOverview
  const orders = operationalData?.ordersOverview
  const currentSummary = sales?.summary
  const previousSummary = previousSales?.summary
  const currentNewCustomers = finiteNumber(periodData?.customerOverview?.newCustomers)

  const pendingCancellations = cancellationLoading || cancellationError || !cancellationResponse
    ? null
    : normalizeCancellationRequestsResponse(cancellationResponse, 1, 1).total
  const pendingReturns = useMemo(() => {
    if (returnsLoading || returnsError || !returnsResponse) return null
    const nested = returnsResponse.data
    return finiteNumber(returnsResponse.total ?? returnsResponse.totalCount ?? nested?.total ?? nested?.totalCount ?? nested?.pending ?? nested?.pendingCount)
  }, [returnsError, returnsLoading, returnsResponse])

  const recentOrders = useMemo<RecentOrder[]>(() =>
    (operationalData?.latestOrders || []).slice(0, 5).map((order, index) => ({
      id: order.id || `order-${index}`,
      code: order.orderNumber || "—",
      customerName: order.customer?.name || "Guest customer",
      source: order.source ? formatLabel(order.source) : "—",
      amount: finiteNumber(order.amount),
      paymentStatus: toStatus(order.paymentStatus, "PENDING"),
      status: toStatus(order.orderStatus, "PENDING"),
      createdAt: order.date || "",
    })), [operationalData?.latestOrders])

  const lowStockProducts = useMemo<LowStockProduct[]>(() =>
    (lowStockResponse?.data?.products || [])
      .map((product, index) => {
        const stock = finiteNumber(product.currentStock)
        return {
          id: product.productId || `low-stock-product-${index}`,
          name: product.productName || "Unnamed product",
          sku: product.sku || "—",
          currentStock: stock,
          status: stock === 0 ? "CRITICAL" as const : toStatus(product.status, "LOW_STOCK"),
        }
      })
      .sort((left, right) => (left.currentStock ?? Number.MAX_SAFE_INTEGER) - (right.currentStock ?? Number.MAX_SAFE_INTEGER))
      .slice(0, 5), [lowStockResponse?.data?.products])

  const orderColumns = useMemo<DataColumn<RecentOrder>[]>(() => [
    { header: "Order No", cell: (row) => <span className="font-medium">{row.code}</span> },
    { header: "Customer", cell: (row) => row.customerName },
    { header: "Source", cell: (row) => row.source },
    { header: "Amount", cell: (row) => currency(row.amount) },
    { header: "Payment", cell: (row) => <StatusBadge status={row.paymentStatus} /> },
    { header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
    { header: "Date", cell: (row) => formatDate(row.createdAt) },
    {
      header: "Actions",
      className: "text-right whitespace-nowrap",
      cell: (row) => <div className="flex justify-end gap-1">
        <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" onClick={() => router.push(`/orders/${row.id}`)}><Eye className="h-4 w-4" />View</Button>
        <Button variant="outline" size="sm" className="h-8 px-2 text-xs" onClick={() => router.push(`/orders/${row.id}`)}><Printer className="h-4 w-4" />Print</Button>
      </div>,
    },
  ], [router])

  const lowStockColumns = useMemo<DataColumn<LowStockProduct>[]>(() => [
    { header: "Product", cell: (row) => <span className="font-medium">{row.name}</span> },
    { header: "SKU", cell: (row) => row.sku },
    { header: "Current Stock", cell: (row) => metric(row.currentStock) },
    { header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
    {
      header: "Actions",
      className: "text-right whitespace-nowrap",
      cell: (row) => <div className="flex justify-end gap-1">
        <Button asChild variant="ghost" size="sm" className="h-8 px-2 text-xs"><Link href={`/products/${row.id}`}>View</Link></Button>
        <Button asChild variant="outline" size="sm" className="h-8 px-2 text-xs"><Link href={`/stock-adjustments?productId=${encodeURIComponent(row.id)}`}>Adjust Stock</Link></Button>
      </div>,
    },
  ], [])

  const refetchAll = () => {
    refetchPeriodDashboard()
    refetchOperational()
    refetchLowStock()
    refetchCancellations()
    refetchReturns()
    setSalesRetry((value) => value + 1)
  }

  if ((periodDashboardLoading || operationalLoading || lowStockLoading || salesLoading) && !sales && !operationalData) {
    return <LoadingSkeleton />
  }

  if (operationalError && periodDashboardError && salesError) return <ErrorState onRetry={refetchAll} />

  return <div className="space-y-6">
    <DashboardHeader
      dateRange={dateRange}
      onDateRangeChange={setDateRange}
      customStartDate={customStartDate}
      customEndDate={customEndDate}
      onApplyCustomRange={(from, to) => { setCustomStartDate(from); setCustomEndDate(to) }}
      today={today}
      loading={salesLoading || periodDashboardLoading}
    />

    {(salesError || periodDashboardError) && <InlineError message={salesError || periodDashboardError || "Period metrics could not load."} onRetry={refetchAll} />}

    <section aria-label="Sales KPIs" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard title="Total Sales" value={currency(currentSummary?.totalRevenue)} growth={calculatePercentageChange(currentSummary?.totalRevenue, previousSummary?.totalRevenue)} icon={BarChart3} loading={salesLoading} />
      <KpiCard title="Total Orders" value={metric(currentSummary?.totalOrders)} growth={calculatePercentageChange(currentSummary?.totalOrders, previousSummary?.totalOrders)} icon={ShoppingCart} loading={salesLoading} />
      <KpiCard title="Average Order Value" value={currency(currentSummary?.averageOrderValue)} growth={calculatePercentageChange(currentSummary?.averageOrderValue, previousSummary?.averageOrderValue)} icon={ReceiptText} loading={salesLoading} />
      <KpiCard title="New Customers" value={metric(currentNewCustomers)} growth={null} comparisonText="Previous-period comparison unavailable" icon={Users} loading={periodDashboardLoading} />
    </section>

    <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
      <QuickActionCard title="Add Product" icon={PackagePlus} tone="emerald" onClick={() => router.push("/products/add")} />
      <QuickActionCard title="Create Category" icon={Plus} tone="sky" onClick={() => router.push("/categories")} />
      <QuickActionCard title="Adjust Inventory" icon={Boxes} tone="amber" onClick={() => router.push("/stock-adjustments")} />
      <QuickActionCard title="Create Shipment" icon={Truck} tone="indigo" onClick={() => router.push("/shipping")} />
      <QuickActionCard title="Send Notification" icon={Send} tone="rose" onClick={() => router.push("/notifications/send")} />
      <QuickActionCard title="Open POS" icon={ShoppingBag} tone="violet" onClick={() => router.push("/offlinesale")} />
    </section>

    <CompactPaymentBreakdown data={sales} loading={salesLoading} error={salesError} />

    <SalesPerformance data={sales} loading={salesLoading} error={salesError} onRetry={() => setSalesRetry((value) => value + 1)} />

    <section className="grid items-start gap-4 xl:grid-cols-2">
      <Card className="transition-colors hover:border-foreground/30">
        <CardHeader><CardTitle>Orders Overview</CardTitle><CardDescription>All-time status totals from the existing dashboard API, plus live review queues.</CardDescription></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <OverviewCard title="Pending Orders" value={metric(orders?.pendingOrders)} detail="All-time status total" />
          <OverviewCard title="Confirmed" value={metric(orders?.confirmedOrder)} detail="All-time status total" />
          <OverviewCard title="Shipped" value={metric(orders?.shippedOrders)} detail="All-time status total" />
          <OverviewCard title="Pending Cancellation Requests" value={metric(pendingCancellations)} detail={cancellationLoading ? "Loading" : cancellationError ? "Unavailable" : "Needs review"} href="/orders/cancellation-requests" />
          <OverviewCard title="Pending Return Requests" value={metric(pendingReturns)} detail={returnsLoading ? "Loading" : returnsError || pendingReturns === null ? "Unavailable" : "Needs review"} href="/orders/returns" />
          <OverviewCard title="Delivered / Cancelled" value={`${metric(orders?.deliveredOrders)} / ${metric(orders?.cancelledOrders)}`} detail="Lifetime totals" />
        </CardContent>
      </Card>

      <Card className="transition-colors hover:border-foreground/30">
        <CardHeader><CardTitle>Inventory Overview</CardTitle><CardDescription>Product-level stock snapshot from the existing API; unaffected by the date filter.</CardDescription></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <OverviewCard title="Total Products" value={metric(inventory?.totalProducts)} detail="Product count" />
          <OverviewCard title="In Stock" value={metric(inventory?.inStockProducts)} detail="Product count" status="ACTIVE" />
          <OverviewCard title="Low Stock" value={metric(inventory?.lowStockProducts)} detail="Product count" status="LOW_STOCK" />
          <OverviewCard title="Out of Stock" value={metric(inventory?.outOfStockProducts)} detail="Product count" status="CRITICAL" />
        </CardContent>
      </Card>
    </section>

    <SalesInsights data={sales} customerData={periodData} lifetimeData={operationalData} />

    <DataTable title="Recent Orders" description="Latest activity across all dates; independent of the global date filter." columns={orderColumns} data={recentOrders} action={{ label: "View All Orders", href: "/orders" }} />

    {lowStockError ? <InlineError message="Low-stock products could not load." onRetry={refetchLowStock} /> :
      <DataTable title="Low Stock Products" description="Current stock snapshot, prioritised by lowest available stock." columns={lowStockColumns} data={lowStockProducts} action={{ label: "View Inventory", href: "/inventory" }} />}
  </div>
}

function DashboardHeader({ dateRange, onDateRangeChange, customStartDate, customEndDate, onApplyCustomRange, today, loading }: {
  dateRange: DateRangePreset
  onDateRangeChange: (value: DateRangePreset) => void
  customStartDate: string
  customEndDate: string
  onApplyCustomRange: (from: string, to: string) => void
  today: string
  loading: boolean
}) {
  return <section className="flex flex-col gap-3 border-b border-border pb-5 lg:flex-row lg:items-center lg:justify-between">
    <div><h1 className="text-3xl font-bold">Dashboard</h1><p className="text-sm text-muted-foreground">Monitor selected-period sales and current operations.</p></div>
    <DatePresetControl
      id="dashboard-date-preset"
      preset={dateRange}
      onPresetChange={(value) => {
        if (value === "singleDay") onApplyCustomRange(today, today)
        onDateRangeChange(value)
      }}
      startDate={customStartDate}
      endDate={customEndDate}
      onRangeChange={onApplyCustomRange}
      min={dateShift(today, -(CUSTOM_RANGE_MAX_DAYS - 1))}
      max={today}
      disabled={loading}
      options={DASHBOARD_DATE_OPTIONS}
      selectClassName="h-8 px-2 text-xs sm:w-[170px]"
      pickerClassName="h-8 w-[17rem] px-2 text-xs"
    />
  </section>
}

function KpiCard({ title, value, growth, comparisonText, icon: Icon, loading }: {
  title: string
  value: string
  growth: number | null
  comparisonText?: string
  icon: React.ComponentType<{ className?: string }>
  loading: boolean
}) {
  const comparable = typeof growth === "number" && Number.isFinite(growth)
  return <Card className="transition-colors hover:border-foreground/30"><CardContent className="p-4">
    <div className="flex items-start justify-between gap-3"><div><p className="text-sm text-muted-foreground">{title}</p>{loading ? <Skeleton className="mt-2 h-7 w-28" /> : <p className="mt-2 text-xl font-semibold tabular-nums">{value}</p>}</div><span className="flex h-10 w-10 items-center justify-center rounded-md bg-slate-100 text-slate-900"><Icon className="h-5 w-5" /></span></div>
    {loading ? <Skeleton className="mt-3 h-3 w-36" /> : <p className={cn("mt-3 text-xs", !comparable ? "text-muted-foreground" : growth >= 0 ? "text-emerald-700" : "text-red-700")}>
      {comparisonText || (comparable ? `${growth >= 0 ? "+" : ""}${growth.toLocaleString("en-IN", { maximumFractionDigits: 1 })}% vs previous period` : "No comparable previous-period baseline")}
    </p>}
  </CardContent></Card>
}

function CompactPaymentBreakdown({ data, loading, error }: {
  data: SalesReportData | null
  loading: boolean
  error: string | null
}) {
  const payments = normalizePaymentChannelBreakdown(data?.paymentMethodBreakdown, data?.summary?.totalRevenue)
  const hasRows = payments.online.methods.length > 0 || payments.offline.methods.length > 0

  return <Card className="overflow-hidden transition-colors hover:border-foreground/30" aria-labelledby="top-payment-breakdown-title">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 id="top-payment-breakdown-title" className="text-base font-semibold">Payment Breakdown</h2>
        <span className="text-xs text-muted-foreground">Selected period</span>
      </div>
      <Button asChild variant="outline" size="sm" className="h-9 border-slate-300 bg-white px-3 text-xs font-medium hover:bg-slate-50"><Link href="/reports/sales">View report</Link></Button>
    </div>
    <CardContent className="p-4">
      {loading ? <div className="grid gap-3 lg:grid-cols-2" aria-label="Loading payment breakdown"><Skeleton className="h-24 rounded-xl" /><Skeleton className="h-24 rounded-xl" /></div>
        : error ? <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">Payment data is temporarily unavailable.</p>
          : hasRows ? <div className="grid overflow-hidden rounded-xl border lg:grid-cols-2">
            <PaymentChannelSummary title="Online Payments" channel={payments.online} totalRevenue={payments.revenue} />
            <PaymentChannelSummary title="Offline / POS Payments" channel={payments.offline} totalRevenue={payments.revenue} />
          </div>
            : <p className="rounded-md border border-dashed bg-slate-50 px-3 py-3 text-center text-xs text-muted-foreground">No paid orders in this date range.</p>}
    </CardContent>
  </Card>
}

type NormalizedPaymentChannel = ReturnType<typeof normalizePaymentChannelBreakdown>["online"]

function PaymentChannelSummary({ title, channel, totalRevenue }: {
  title: string
  channel: NormalizedPaymentChannel
  totalRevenue: number
}) {
  const share = totalRevenue > 0 ? Math.round((channel.revenue / totalRevenue) * 1000) / 10 : 0

  return <section className="border-t p-4 first:border-t-0 lg:border-l lg:border-t-0 lg:first:border-l-0">
    <div className="flex items-start justify-between gap-3"><div><h3 className="text-sm font-semibold">{title}</h3><p className="mt-1 text-xs text-muted-foreground">{metric(channel.orders)} orders · {share.toLocaleString("en-IN", { maximumFractionDigits: 1 })}%</p></div><p className="text-base font-semibold tabular-nums">{currency(channel.revenue)}</p></div>
    {channel.methods.length ? <div className="mt-3 flex flex-wrap gap-1.5">{channel.methods.map((row) => <span key={row.method} className="rounded-md bg-slate-50 px-2 py-1 text-[11px]"><span className="font-medium">{formatLabel(row.method)}</span> <span className="text-muted-foreground">{currency(row.revenue)}</span></span>)}</div> : <p className="mt-3 text-xs text-muted-foreground">No payment methods returned.</p>}
  </section>
}

function QuickActionCard({ title, icon: Icon, tone, onClick }: {
  title: string
  icon: React.ComponentType<{ className?: string }>
  tone: "emerald" | "sky" | "amber" | "indigo" | "rose" | "violet"
  onClick: () => void
}) {
  const toneClasses = {
    emerald: "border-emerald-200 bg-emerald-50 text-emerald-950 hover:border-emerald-300 hover:bg-emerald-100",
    sky: "border-sky-200 bg-sky-50 text-sky-950 hover:border-sky-300 hover:bg-sky-100",
    amber: "border-amber-200 bg-amber-50 text-amber-950 hover:border-amber-300 hover:bg-amber-100",
    indigo: "border-indigo-200 bg-indigo-50 text-indigo-950 hover:border-indigo-300 hover:bg-indigo-100",
    rose: "border-rose-200 bg-rose-50 text-rose-950 hover:border-rose-300 hover:bg-rose-100",
    violet: "border-violet-200 bg-violet-50 text-violet-950 hover:border-violet-300 hover:bg-violet-100",
  }
  const iconClasses = {
    emerald: "bg-emerald-600 text-white", sky: "bg-sky-600 text-white", amber: "bg-amber-500 text-white",
    indigo: "bg-indigo-600 text-white", rose: "bg-rose-600 text-white", violet: "bg-violet-600 text-white",
  }
  return <button onClick={onClick} className={cn("group flex min-h-28 flex-col items-start justify-between rounded-xl border p-4 text-left transition-all hover:-translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-ring/20 focus:ring-offset-2", toneClasses[tone])}>
    <span className={cn("flex h-10 w-10 items-center justify-center rounded-lg shadow-sm", iconClasses[tone])}><Icon className="h-5 w-5" /></span>
    <span className="flex w-full items-end justify-between gap-3"><span className="text-sm font-semibold leading-5">{title}</span><span className="text-lg leading-none opacity-60 transition-transform group-hover:translate-x-0.5">→</span></span>
  </button>
}

function SalesPerformance({ data, loading, error, onRetry }: { data: SalesReportData | null; loading: boolean; error: string | null; onRetry: () => void }) {
  const trend = data?.revenueTrend || []
  return <section aria-label="Sales Performance">
    <Card className="min-w-0"><CardHeader><CardTitle>Revenue Trend</CardTitle><CardDescription>{formatLabel(data?.filter?.interval || "selected period")} revenue in Asia/Kolkata.</CardDescription></CardHeader><CardContent>
      {loading ? <Skeleton className="h-64 w-full" /> : error ? <SectionError message={error} onRetry={onRetry} /> : trend.length ?
        <div className="h-64 min-w-0" role="img" aria-label="Revenue trend for the selected period"><ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={256} initialDimension={{ width: 800, height: 256 }}><LineChart data={trend} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" /><XAxis dataKey="date" tickFormatter={(value) => formatTrendLabel(String(value))} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={30} /><YAxis tickFormatter={(value) => compactCurrency(Number(value))} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={68} /><Tooltip labelFormatter={(value) => formatTrendLabel(String(value), true)} formatter={(value, _name, item) => [currency(Number(value)), `${metric(item.payload?.orders)} orders`]} /><Line type="linear" dataKey="revenue" stroke="#d97706" strokeWidth={2.5} dot={trend.length <= 14} activeDot={{ r: 5 }} isAnimationActive={false} /></LineChart></ResponsiveContainer></div>
        : <EmptyState title="No sales in this date range" description="Choose another period to see revenue activity." />}
    </CardContent></Card>
  </section>
}

function SalesInsights({ data, customerData, lifetimeData }: { data: SalesReportData | null; customerData?: DashboardResponse["data"]; lifetimeData?: DashboardResponse["data"] }) {
  const products = data?.topProducts || []
  const categories = data?.topPerformingCategories || []
  return <Card><CardHeader><CardTitle>Sales Insights</CardTitle><CardDescription>Top products, categories and customer behaviour for the selected period.</CardDescription></CardHeader><CardContent className="grid gap-5 lg:grid-cols-3">
    <InsightList title="Top-Selling Products" rows={products.map((row) => ({ id: row.id, label: row.name, value: `${metric(row.unitsSold)} units`, detail: currency(row.revenue) }))} />
    <InsightList title="Top Categories" rows={categories.map((row) => ({ id: row.id || row.name, label: row.name, value: `${metric(row.unitsSold)} units`, detail: currency(row.revenue) }))} />
    <div className="rounded-lg border p-4"><h3 className="text-sm font-semibold">Customer Insights</h3><dl className="mt-4 space-y-4">
      <InsightMetric label="Repeat Customers" value={metric(customerData?.customerOverview?.repeatCustomers)} detail="Backend-reported count" />
      <InsightMetric label="Lifetime Customers" value={metric(lifetimeData?.customerOverview?.totalCustomers ?? lifetimeData?.summary?.totalCustomers)} detail="All-time count" />
    </dl></div>
  </CardContent></Card>
}

function OverviewCard({ title, value, detail, status, href }: { title: string; value: string; detail: string; status?: Status; href?: string }) {
  const content = <><div className="flex items-center justify-between gap-2"><p className="text-xs text-muted-foreground">{title}</p>{status ? <StatusBadge status={status} /> : null}</div><p className="mt-2 text-lg font-semibold tabular-nums">{value}</p><p className="mt-1 text-[11px] text-muted-foreground">{detail}</p></>
  return href ? <Link href={href} className="rounded-lg border border-border bg-white p-3 transition-colors hover:border-foreground/30">{content}</Link> : <div className="rounded-lg border border-border bg-white p-3 transition-colors hover:border-foreground/30">{content}</div>
}

function InsightList({ title, rows }: { title: string; rows: Array<{ id: string; label: string; value: string; detail: string }> }) {
  return <div className="rounded-lg border p-4"><h3 className="text-sm font-semibold">{title}</h3>{rows.length ? <ol className="mt-3 space-y-3">{rows.slice(0, 5).map((row, index) => <li key={row.id} className="flex items-start justify-between gap-3 text-sm"><span className="min-w-0"><span className="mr-2 text-xs text-muted-foreground">{index + 1}</span><span className="font-medium">{row.label}</span></span><span className="shrink-0 text-right"><span className="block font-medium tabular-nums">{row.value}</span><span className="text-xs text-muted-foreground">{row.detail}</span></span></li>)}</ol> : <p className="mt-4 text-sm text-muted-foreground">No sales in this date range.</p>}</div>
}

function InsightMetric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <div className="flex items-end justify-between gap-3"><dt><p className="text-sm font-medium">{label}</p><p className="text-xs text-muted-foreground">{detail}</p></dt><dd className="text-lg font-semibold tabular-nums">{value}</dd></div>
}

function DataTable<T>({ title, description, columns, data, action }: { title: string; description: string; columns: DataColumn<T>[]; data: T[]; action: { label: string; href: string } }) {
  return <Card><CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4 space-y-0"><div className="space-y-1.5"><CardTitle>{title}</CardTitle><CardDescription>{description}</CardDescription></div><Button asChild variant="outline" size="sm" className="shrink-0"><Link href={action.href}>{action.label}</Link></Button></CardHeader><CardContent>{data.length === 0 ? <EmptyState title={`No ${title.toLowerCase()}`} description="There are no records to show yet." /> : <div className="overflow-x-auto"><Table><TableHeader><TableRow>{columns.map((column) => <TableHead key={column.header} className={column.className}>{column.header}</TableHead>)}</TableRow></TableHeader><TableBody>{data.slice(0, 5).map((row, rowIndex) => <TableRow key={rowIndex} className="hover:bg-slate-50">{columns.map((column) => <TableCell key={column.header} className={column.className}>{column.cell(row)}</TableCell>)}</TableRow>)}</TableBody></Table></div>}</CardContent></Card>
}

function StatusBadge({ status }: { status: Status }) {
  const styles: Record<Status, string> = {
    ACTIVE: "border-emerald-200 bg-emerald-50 text-emerald-700", INACTIVE: "border-slate-200 bg-slate-50 text-slate-600", PENDING: "border-amber-200 bg-amber-50 text-amber-700", CONFIRMED: "border-blue-200 bg-blue-50 text-blue-700", PAID: "border-emerald-200 bg-emerald-50 text-emerald-700", FAILED: "border-red-200 bg-red-50 text-red-700", SHIPPED: "border-indigo-200 bg-indigo-50 text-indigo-700", IN_TRANSIT: "border-indigo-200 bg-indigo-50 text-indigo-700", DELIVERED: "border-emerald-200 bg-emerald-50 text-emerald-700", CANCELLED: "border-red-200 bg-red-50 text-red-700", LOW_STOCK: "border-orange-200 bg-orange-50 text-orange-700", CRITICAL: "border-red-200 bg-red-50 text-red-700", SUSPENDED: "border-red-200 bg-red-50 text-red-700",
  }
  return <span className={cn("inline-flex max-w-full items-center rounded-full border px-1.5 py-0 text-[10px] font-semibold leading-5", styles[status])}>{status.replace(/_/g, " ")}</span>
}

function InlineError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"><span>{message}</span><Button variant="outline" size="sm" className="border-red-200 bg-white" onClick={onRetry}>Retry</Button></div>
}
function SectionError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <div role="alert" className="flex min-h-32 flex-col items-center justify-center rounded-lg border border-dashed border-red-200 bg-red-50 p-5 text-center"><p className="text-sm text-red-700">{message}</p><Button variant="outline" size="sm" className="mt-3 bg-white" onClick={onRetry}>Retry</Button></div>
}
function EmptyState({ title, description }: { title: string; description: string }) {
  return <div className="flex min-h-32 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-slate-50 p-5 text-center"><FileText className="h-7 w-7 text-muted-foreground" /><p className="mt-3 text-sm font-semibold">{title}</p><p className="mt-1 text-xs text-muted-foreground">{description}</p></div>
}
function LoadingSkeleton() {
  return <div className="space-y-6"><div className="flex items-center justify-between gap-4"><div className="space-y-2"><Skeleton className="h-8 w-40" /><Skeleton className="h-4 w-80 max-w-full" /></div><Skeleton className="h-10 w-72" /></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-32 rounded-xl" />)}</div><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">{Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-28 rounded-xl" />)}</div><Skeleton className="h-72 rounded-xl" /><Skeleton className="h-80 rounded-xl" /></div>
}
function ErrorState({ onRetry }: { onRetry: () => void }) {
  return <div className="flex min-h-[60vh] flex-col items-center justify-center rounded-xl border border-border bg-white p-6 text-center"><AlertTriangle className="h-10 w-10 text-red-600" /><h1 className="mt-4 text-xl font-semibold">Dashboard could not load</h1><p className="mt-2 max-w-md text-sm text-muted-foreground">The dashboard services are unavailable. Please try again.</p><Button className="mt-4" onClick={onRetry}>Retry</Button></div>
}

function compactCurrency(value: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", notation: "compact", maximumFractionDigits: 1 }).format(value)
}
function formatTrendLabel(value: string, _long = false) {
  return value.includes("T")
    ? formatDisplayDateTime(value, value)
    : formatDisplayDate(value, value)
}
function formatDate(value: string) {
  return formatDisplayDateTime(value)
}
