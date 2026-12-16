"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Eye,
  ExternalLink,
  PackageCheck,
  RefreshCw,
  Search,
  Truck,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Sheet, SheetContent } from "@/components/ui/sheet"
import { apiFetch, apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { formatAdminPhone } from "@/lib/admin-phone-display"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
import { getShippingSearchFromParams } from "@/lib/shipping-navigation"
import { openShipmentLabel } from "@/lib/shipment-label"
import { formatDisplayDateTime } from "@/lib/date"

type ShipmentStatus =
  | "NOT_CREATED"
  | "READY_TO_SHIP"
  | "PACKED"
  | "PICKUP_SCHEDULED"
  | "PICKED_UP"
  | "SHIPPED"
  | "IN_TRANSIT"
  | "OUT_FOR_DELIVERY"
  | "DELIVERY_ATTEMPT_FAILED"
  | "RETURNING_TO_SELLER"
  | "RETURNED_TO_SELLER"
  | "DELIVERED"
  | "CANCELLED"
  | "FAILED"

type SyncStatus = "PENDING" | "SYNCED" | "FAILED"

type ShipmentListItem = {
  shipmentId: string
  orderId: string
  orderNumber: string
  awb: string | null
  customer: { name: string; phone: string }
  shipmentType: "DELIVERY" | "RETURN"
  status: ShipmentStatus
  lastUpdate: string
  syncStatus: SyncStatus
  labelAvailable: boolean
}

type ShipmentTrackingEvent = {
  id: string
  deliveryStatus: ShipmentStatus
  rawStatus: string
  statusCode: string | null
  description: string | null
  location: string | null
  eventTime: string
  createdAt: string
}

type ShipmentDetail = {
  shipmentId: string
  order: { id: string; orderNumber: string }
  awb: string | null
  customer: { name: string; phone: string }
  address: Record<string, unknown>
  shipmentType: "DELIVERY" | "RETURN"
  status: ShipmentStatus
  lastUpdate: string
  syncStatus: SyncStatus
  labelAvailable: boolean
  tracking: ShipmentTrackingEvent[]
}

type Summary = {
  awaitingPickup: number
  inTransit: number
  delivered: number
  exceptionsRto: number
}

type Pagination = {
  page: number
  limit: number
  total: number
  totalPages: number
}

const humanize = (value: string) =>
  value
    .toLowerCase()
    .split("_")
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(" ")

const statusStyles: Record<string, string> = {
  NOT_CREATED: "border-slate-200 bg-slate-50 text-slate-600",
  READY_TO_SHIP: "border-amber-200 bg-amber-50 text-amber-700",
  PACKED: "border-amber-200 bg-amber-50 text-amber-700",
  PICKUP_SCHEDULED: "border-amber-200 bg-amber-50 text-amber-700",
  PICKED_UP: "border-sky-200 bg-sky-50 text-sky-700",
  SHIPPED: "border-sky-200 bg-sky-50 text-sky-700",
  IN_TRANSIT: "border-sky-200 bg-sky-50 text-sky-700",
  OUT_FOR_DELIVERY: "border-sky-200 bg-sky-50 text-sky-700",
  DELIVERY_ATTEMPT_FAILED: "border-rose-200 bg-rose-50 text-rose-700",
  RETURNING_TO_SELLER: "border-orange-200 bg-orange-50 text-orange-700",
  RETURNED_TO_SELLER: "border-orange-200 bg-orange-50 text-orange-700",
  DELIVERED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  CANCELLED: "border-rose-200 bg-rose-50 text-rose-700",
  FAILED: "border-red-200 bg-red-50 text-red-700",
}

const shipmentTypeLabels: Record<string, string> = {
  DELIVERY: "Delivery",
  RETURN: "Return / Reverse",
}

const allStatuses: ShipmentStatus[] = [
  "NOT_CREATED",
  "READY_TO_SHIP",
  "PACKED",
  "PICKUP_SCHEDULED",
  "PICKED_UP",
  "SHIPPED",
  "IN_TRANSIT",
  "OUT_FOR_DELIVERY",
  "DELIVERY_ATTEMPT_FAILED",
  "RETURNING_TO_SELLER",
  "RETURNED_TO_SELLER",
  "DELIVERED",
  "CANCELLED",
  "FAILED",
]

function StatusBadge({ status }: { status: ShipmentStatus }) {
  return (
    <span
      className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium leading-none ${statusStyles[status] || statusStyles.NOT_CREATED}`}
    >
      {humanize(status)}
    </span>
  )
}

function MetricCard({
  title,
  value,
  icon: Icon,
  tone,
}: {
  title: string
  value: string | number
  icon: typeof Clock3
  tone: string
}) {
  return (
    <div className="flex h-[78px] items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3">
      <div>
        <p className="text-xs text-slate-500">{title}</p>
        <p className="mt-1 text-lg font-semibold leading-none text-slate-950">
          {value}
        </p>
      </div>
      <div
        className={`flex h-8 w-8 items-center justify-center rounded-xl ${tone}`}
      >
        <Icon className="h-4 w-4" />
      </div>
    </div>
  )
}

function MetricSkeleton() {
  return (
    <div className="flex h-[78px] items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3">
      <div className="space-y-2">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-5 w-8" />
      </div>
      <Skeleton className="h-8 w-8 rounded-xl" />
    </div>
  )
}

function DetailItem({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div>
      <p className="text-[10px] text-slate-400">{label}</p>
      <div className="mt-1 text-sm font-medium leading-tight text-slate-900">
        {children}
      </div>
    </div>
  )
}

function TimelineEntry({
  icon,
  title,
  date,
  location,
  description,
  active = false,
}: {
  icon: React.ReactNode
  title: string
  date: string
  location: string
  description: string
  active?: boolean
}) {
  return (
    <div className="relative flex gap-3 last:pb-0">
      <div
        className={`relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${active ? "border-emerald-200 bg-emerald-50 text-emerald-600" : "border-slate-200 bg-white text-slate-500"}`}
      >
        {icon}
      </div>
      <div className="absolute left-3 top-6 h-[calc(100%+10px)] w-px bg-slate-200 last:hidden" />
      <div className="min-w-0 pb-2">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <p className="text-sm font-semibold leading-none">{title}</p>
          <span className="text-[10px] text-slate-400">{date}</span>
        </div>
        <p
          className={`mt-1 text-[10px] font-medium ${active ? "text-emerald-700" : "text-slate-500"}`}
        >
          {location}
        </p>
        <p className="mt-2 text-xs leading-5 text-slate-600">{description}</p>
      </div>
    </div>
  )
}

function TrackingPanel({
  shipmentId,
  open,
  onOpenChange,
}: {
  shipmentId: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [detail, setDetail] = useState<ShipmentDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !shipmentId) {
      setDetail(null)
      setError(null)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    apiFetchDeduped(`${API_ROUTES.shipping.base}/shipments/${encodeURIComponent(shipmentId)}`)
      .then(async (res) => {
        const json = await res.json().catch(() => ({}))
        if (cancelled) return
        if (!res.ok)
          throw new Error(json?.message || json?.error || "Failed to load tracking")
        setDetail(json.data)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load tracking")
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [open, shipmentId])

  if (!open) return null

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-[min(100vw,536px)] max-w-none overflow-y-auto border-l border-slate-200 bg-white p-5 sm:max-w-none"
        aria-describedby={undefined}
      >
        {loading && (
          <div className="space-y-5">
            <div className="space-y-2">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-3 w-48" />
            </div>
            <div className="grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="space-y-1">
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="h-4 w-24" />
                </div>
              ))}
            </div>
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full rounded-lg" />
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <AlertTriangle className="mb-3 h-8 w-8 text-rose-400" />
            <p className="text-sm font-medium text-slate-900">Failed to load tracking</p>
            <p className="mt-1 text-xs text-slate-500">{error}</p>
          </div>
        )}

        {detail && (
          <>
            <div className="pr-8">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-slate-950">
                  {detail.order.orderNumber}
                </h2>
                <StatusBadge status={detail.status} />
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Delivery tracking details and shipment metadata
              </p>
            </div>

            <section className="mt-7 grid grid-cols-2 gap-x-10 gap-y-4 rounded-xl bg-slate-50 px-4 py-4">
              <DetailItem label="Order ID">{detail.order.orderNumber}</DetailItem>
              <DetailItem label="AWB">{detail.awb || "Pending"}</DetailItem>
              <DetailItem label="Customer">{detail.customer.name}</DetailItem>
              <DetailItem label="Phone">{formatAdminPhone(detail.customer.phone, "-")}</DetailItem>
              <DetailItem label="Shipment Type">{shipmentTypeLabels[detail.shipmentType]}</DetailItem>
              <DetailItem label="Current Status"><StatusBadge status={detail.status} /></DetailItem>
              <DetailItem label="Last Update">{new Date(detail.lastUpdate).toLocaleString("en-IN")}</DetailItem>
              <DetailItem label="Label">{detail.labelAvailable ? "Available" : "Pending"}</DetailItem>
            </section>

            {detail.address && Object.keys(detail.address).length > 0 && (
              <section className="mt-4 rounded-xl border border-slate-200 px-4 py-4">
                <h3 className="text-sm font-semibold">Delivery Address</h3>
                <p className="mt-3 text-xs text-slate-700">
                  {[
                    detail.address.addressLine1,
                    detail.address.addressLine2,
                    detail.address.city,
                    detail.address.state,
                    detail.address.postalCode,
                    detail.address.country,
                  ]
                    .filter(Boolean)
                    .join(", ") || "No address available"}
                </p>
              </section>
            )}

            <section className="mt-4 rounded-xl border border-slate-200 px-4 py-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Delivery Tracking Timeline</h3>
                <Truck className="h-4 w-4 text-slate-400" />
              </div>
              <div className="mt-4 space-y-4">
                {detail.tracking.length === 0 ? (
                  <p className="text-xs text-slate-500">No tracking events yet.</p>
                ) : (
                  detail.tracking.map((event, idx) => (
                    <TimelineEntry
                      key={event.id}
                      icon={<CheckCircle2 className="h-3 w-3" />}
                      title={event.description || humanize(event.deliveryStatus)}
                      date={new Date(event.eventTime).toLocaleString("en-IN")}
                      location={event.location || "—"}
                      description={event.rawStatus || ""}
                      active={idx === 0}
                    />
                  ))
                )}
              </div>
            </section>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

function FilterLabel({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <label className="block text-[10px] font-medium uppercase text-slate-500">
      <span className="mb-1.5 block">{label}</span>
      {children}
    </label>
  )
}

export default function ShippingPage() {
  const route = "/shipping"
  const searchParams = useSearchParams()
  const requestedSearch = getShippingSearchFromParams(searchParams)
  const [search, setSearch] = useFilterPrefs(route, "search", requestedSearch)
  const [status, setStatus] = useFilterPrefs(route, "status", "all")
  const [shipmentType, setShipmentType] = useFilterPrefs(route, "shipmentType", "all")
  const [page, setPage] = useFilterPrefs(route, "page", 1)
  const [pageSize, setPageSize] = useFilterPrefs(route, "pageSize", 10)

  const [shipments, setShipments] = useState<ShipmentListItem[]>([])
  const [pagination, setPagination] = useState<Pagination | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [summary, setSummary] = useState<Summary | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(true)

  const [selectedShipmentId, setSelectedShipmentId] = useState<string | null>(null)
  const fetchedRef = useRef(false)

  const loadShipments = useCallback(
    async (force = false) => {
      if (fetchedRef.current && !force) return
      setLoading(true)
      setLoadError(null)
      try {
        const params = new URLSearchParams()
        params.set("page", String(page))
        params.set("limit", String(pageSize))
        if (search.trim()) params.set("search", search.trim())
        if (status !== "all") params.set("status", status)
        if (shipmentType !== "all") params.set("shipmentType", shipmentType)

        const response = await apiFetchDeduped(
          `${API_ROUTES.shipping.base}/shipments?${params.toString()}`,
        )
        const data = await response.json().catch(() => ({}))
        if (!response.ok)
          throw new Error(data?.message || data?.error || "Failed to load shipments")
        setShipments(Array.isArray(data.data) ? data.data : [])
        setPagination(data.pagination || null)
        fetchedRef.current = true
      } catch (error) {
        setLoadError(
          error instanceof Error ? error.message : "Failed to load shipments",
        )
      } finally {
        setLoading(false)
      }
    },
    [page, pageSize, search, status, shipmentType],
  )

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true)
    try {
      const response = await apiFetchDeduped(`${API_ROUTES.shipping.base}/summary`)
      const data = await response.json().catch(() => ({}))
      if (response.ok && data?.data) setSummary(data.data)
    } catch {
      // summary is non-critical
    } finally {
      setSummaryLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadSummary()
  }, [loadSummary])

  useEffect(() => {
    fetchedRef.current = false
    void loadShipments()
  }, [loadShipments])

  useEffect(() => {
    const debounce = setTimeout(() => {
      setPage(1)
      fetchedRef.current = false
      void loadShipments(true)
    }, 400)
    return () => clearTimeout(debounce)
  }, [search])

  const handleFilterChange = (value: string, setter: (v: string) => void) => {
    setter(value)
    setPage(1)
    fetchedRef.current = false
    setTimeout(() => {
      void loadShipments(true)
    }, 0)
  }

  const handleOpenLabel = async (shipment: ShipmentListItem) => {
    try {
      await openShipmentLabel(shipment.shipmentId)
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to open label")
    }
  }

  const retrySync = async (shipment: ShipmentListItem) => {
    try {
      const response = await apiFetch(`${API_ROUTES.shipping.base}/shipments/${encodeURIComponent(shipment.shipmentId)}/retry-sync`, {
        method: "POST",
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok)
        throw new Error(data?.message || data?.error || "Failed to retry sync")
      fetchedRef.current = false
      void loadShipments(true)
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to retry sync")
    }
  }

  const totalPages = pagination?.totalPages || 1
  const totalCount = pagination?.total || 0

  return (
    <div className="min-w-0 text-slate-950">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-xl font-semibold leading-none tracking-tight">
            Shipping
          </h1>
          <p className="mt-2 max-w-2xl text-xs leading-5 text-slate-500">
            Monitor Delhivery shipments created automatically after order or
            return approval. Use this workspace for tracking and exceptions.
          </p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {summaryLoading ? (
          <>
            <MetricSkeleton />
            <MetricSkeleton />
            <MetricSkeleton />
            <MetricSkeleton />
          </>
        ) : (
          <>
            <MetricCard title="Awaiting Pickup" value={summary?.awaitingPickup ?? 0} icon={Clock3} tone="bg-amber-50 text-amber-600" />
            <MetricCard title="In Transit" value={summary?.inTransit ?? 0} icon={Truck} tone="bg-sky-50 text-sky-600" />
            <MetricCard title="Delivered" value={summary?.delivered ?? 0} icon={PackageCheck} tone="bg-emerald-50 text-emerald-600" />
            <MetricCard title="Exceptions / RTO" value={summary?.exceptionsRto ?? 0} icon={AlertTriangle} tone="bg-rose-50 text-rose-600" />
          </>
        )}
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:grid-cols-[1.35fr_.9fr_.9fr]">
        <FilterLabel label="Search order ID / AWB / customer">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="LN-24018, DLV9845, Aarav"
              className="h-9 border-slate-200 pl-9 text-xs shadow-none"
            />
          </div>
        </FilterLabel>
        <FilterLabel label="Shipment status">
          <Select
            value={status}
            onValueChange={(v) => handleFilterChange(v, setStatus)}
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              {allStatuses.map((s) => (
                <SelectItem key={s} value={s}>
                  {humanize(s)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FilterLabel>
        <FilterLabel label="Shipment type">
          <Select
            value={shipmentType}
            onValueChange={(v) => handleFilterChange(v, setShipmentType)}
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="All Types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="DELIVERY">Delivery</SelectItem>
              <SelectItem value="RETURN">Return / Reverse</SelectItem>
            </SelectContent>
          </Select>
        </FilterLabel>
      </div>

      <section className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="px-4 py-3">
          <h2 className="text-sm font-semibold">Shipments</h2>
          <p className="mt-1 text-xs text-slate-500">
            {loading
              ? "Loading shipments..."
              : `Showing ${shipments.length} of ${totalCount} synced shipment records`}
          </p>
        </div>
        <div className="overflow-x-auto border-t border-slate-200">
          {loading ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-lg" />
              ))}
            </div>
          ) : loadError ? (
            <div className="px-4 py-12 text-center">
              <AlertTriangle className="mx-auto mb-2 h-6 w-6 text-rose-400" />
              <p className="text-sm text-slate-600">{loadError}</p>
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => {
                  fetchedRef.current = false
                  void loadShipments(true)
                }}
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Retry
              </Button>
            </div>
          ) : (
            <table className="w-full min-w-[900px] text-left">
              <thead className="bg-slate-50">
                <tr className="h-12 text-[10px] font-semibold text-slate-800">
                  <th className="px-3 font-semibold">Order</th>
                  <th className="px-3 font-semibold">AWB</th>
                  <th className="px-3 font-semibold">Customer</th>
                  <th className="px-3 font-semibold">Shipment Type</th>
                  <th className="px-3 font-semibold">Status</th>
                  <th className="px-3 font-semibold">Last Update</th>
                  <th className="px-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {shipments.map((shipment) => (
                  <tr
                    key={shipment.shipmentId}
                    className="h-[51px] border-t border-slate-100 text-xs"
                  >
                    <td className="px-3 font-medium">
                      {shipment.orderNumber}
                    </td>
                    <td className="px-3 font-mono text-[10px] text-slate-700">
                      {shipment.awb || "Pending"}
                    </td>
                    <td className="px-3">
                      <p className="font-medium">{shipment.customer.name}</p>
                      <p className="mt-0.5 text-[10px] text-slate-500">
                        {formatAdminPhone(shipment.customer.phone, "-")}
                      </p>
                    </td>
                    <td className="px-3">
                      {shipmentTypeLabels[shipment.shipmentType]}
                    </td>
                    <td className="px-3">
                      <StatusBadge status={shipment.status} />
                    </td>
                    <td className="px-3 whitespace-nowrap text-slate-600">
                      {formatDisplayDateTime(shipment.lastUpdate)}
                    </td>
                    <td className="px-3">
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          title="View Tracking"
                          onClick={() => setSelectedShipmentId(shipment.shipmentId)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        {shipment.syncStatus === "FAILED" ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            title="Retry Sync"
                            onClick={() => retrySync(shipment)}
                          >
                            <RefreshCw className="h-4 w-4" />
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            title="Open Label"
                            onClick={() => handleOpenLabel(shipment)}
                          >
                            <ExternalLink className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {!loading && !loadError && shipments.length === 0 && (
            <div className="px-4 py-12 text-center text-sm text-slate-500">
              No shipments match these filters.
            </div>
          )}
        </div>

        {!loading && totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3">
            <p className="text-xs text-slate-500">
              Page {page} of {totalPages}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                disabled={page <= 1}
                onClick={() => {
                  setPage((p) => p - 1)
                  fetchedRef.current = false
                  setTimeout(() => void loadShipments(true), 0)
                }}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                disabled={page >= totalPages}
                onClick={() => {
                  setPage((p) => p + 1)
                  fetchedRef.current = false
                  setTimeout(() => void loadShipments(true), 0)
                }}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </section>

      <TrackingPanel
        shipmentId={selectedShipmentId}
        open={Boolean(selectedShipmentId)}
        onOpenChange={(open) => !open && setSelectedShipmentId(null)}
      />
    </div>
  )
}
