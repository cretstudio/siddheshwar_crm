"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  BadgePercent,
  Edit,
  Eye,
  Loader2,
  MoreHorizontal,
  Plus,
  Power,
  Search,
  Trash2,
} from "lucide-react"

import { TablePagination } from "@/components/table-pagination"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useToast } from "@/components/ui/use-toast"
import { apiFetch, apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { formatDisplayDate } from "@/lib/date"
import { useRouter } from "next/navigation"

type DiscountType = "PERCENTAGE" | "FIXED"
type CouponStatus = "ACTIVE" | "INACTIVE" | "EXPIRED"
type UsagesType = "ONLINE" | "OFFLINE" | "BOTH"

type Coupon = {
  id: string
  couponCode: string
  title: string
  message?: string | null
  discountType: DiscountType
  usagesType: UsagesType
  discountValue: string | number
  minOrderValue?: string | number | null
  maxDiscountValue?: string | number | null
  maxUsage: number
  remainingUsage: number
  status: CouponStatus
  startDate: string
  endDate: string
  maxUsagePerCustomer?: number | null
  createdAt?: string
  updatedAt?: string
}

type CouponsResponse = {
  coupons?: Coupon[]
  total?: number
  pages?: number
  currentPage?: number
  itemPerPage?: number
}

const defaultCouponPageSize = 10

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
})

const formatDate = (value?: string | null) => formatDisplayDate(value, "-")

const formatNumber = (value?: string | number | null) => {
  if (value === null || value === undefined || value === "") return "-"
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed.toLocaleString("en-IN") : String(value)
}

const formatCurrency = (value?: string | number | null) => {
  if (value === null || value === undefined || value === "") return "-"
  const parsed = Number(value)
  return Number.isFinite(parsed) ? currency.format(parsed) : String(value)
}

const hasCouponBeenEdited = (coupon: Coupon) => {
  if (!coupon.createdAt || !coupon.updatedAt) return false
  const createdAt = new Date(coupon.createdAt).getTime()
  const updatedAt = new Date(coupon.updatedAt).getTime()

  return Number.isFinite(createdAt) && Number.isFinite(updatedAt) && updatedAt - createdAt > 1000
}

const parseErrorMessage = async (response: Response) => {
  try {
    const data = await response.json()
    return data?.message || data?.error || "Request failed."
  } catch {
    return "Request failed."
  }
}

const unwrapCoupon = (payload: unknown): Coupon => {
  const data = payload as { coupon?: Coupon; data?: Coupon }
  return data?.coupon || data?.data || (payload as Coupon)
}

const discountLabel = (coupon: Coupon) =>
  coupon.discountType === "PERCENTAGE"
    ? `${formatNumber(coupon.discountValue)}%`
    : formatCurrency(coupon.discountValue)

export default function CouponsPage() {
  const { toast } = useToast()
  const router = useRouter()
  const [coupons, setCoupons] = useState<Coupon[]>([])
  const route = "/coupons"
  const [search, setSearch] = useFilterPrefs(route, "search", "")
  const [debouncedSearch, setDebouncedSearch] = useFilterPrefs(route, "debouncedSearch", "")
  const [statusFilter, setStatusFilter] = useFilterPrefs(route, "statusFilter", "all" as "all" | CouponStatus)
  const [discountTypeFilter, setDiscountTypeFilter] = useFilterPrefs(route, "discountTypeFilter", "all" as "all" | DiscountType)
  const [viewCoupon, setViewCoupon] = useState<Coupon | null>(null)
  const [page, setPage] = useFilterPrefs(route, "page", 1)
  const [pageSize, setPageSize] = useFilterPrefs(route, "pageSize", defaultCouponPageSize)
  const [totalItems, setTotalItems] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [actionId, setActionId] = useState<string | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 350)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, statusFilter, discountTypeFilter, pageSize])

  const buildListUrl = useCallback(() => {
    const params = new URLSearchParams({
      page: String(page),
      itemPerPage: String(pageSize),
      sortBy: "createdAt",
      order: "desc",
    })

    if (debouncedSearch) params.set("search", debouncedSearch)
    if (statusFilter !== "all") params.set("status", statusFilter)
    if (discountTypeFilter !== "all") params.set("discountType", discountTypeFilter)

    return `${API_ROUTES.coupons.base}?${params.toString()}`
  }, [debouncedSearch, discountTypeFilter, page, pageSize, statusFilter])

  const fetchCoupons = useCallback(async () => {
    setIsLoading(true)
    try {
      const response = await apiFetchDeduped(buildListUrl())
      if (!response.ok) throw new Error(await parseErrorMessage(response))

      const data = (await response.json()) as CouponsResponse
      setCoupons(Array.isArray(data.coupons) ? data.coupons : [])
      setTotalItems(Number(data.total) || 0)
    } catch (error) {
      setCoupons([])
      setTotalItems(0)
      toast({
        title: "Unable to load coupons",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
  }, [buildListUrl, toast])

  useEffect(() => {
    fetchCoupons()
  }, [fetchCoupons])

  const viewCouponDetails = async (coupon: Coupon) => {
    setViewCoupon(coupon)
    setActionId(coupon.id)
    try {
      const response = await apiFetch(`${API_ROUTES.coupons.base}/${coupon.id}`)
      if (!response.ok) throw new Error(await parseErrorMessage(response))
      setViewCoupon(unwrapCoupon(await response.json()))
    } catch (error) {
      toast({
        title: "Unable to load coupon details",
        description: error instanceof Error ? error.message : "Showing list data instead.",
        variant: "destructive",
      })
    } finally {
      setActionId(null)
    }
  }

  const toggleStatus = async (coupon: Coupon) => {
    const nextStatus: CouponStatus = coupon.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"
    setActionId(coupon.id)
    try {
      const response = await apiFetch(`${API_ROUTES.coupons.base}/${coupon.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      })

      if (!response.ok) throw new Error(await parseErrorMessage(response))

      toast({
        title: "Coupon status updated",
        description: `${coupon.couponCode} is now ${statusLabel(nextStatus)}.`,
      })
      fetchCoupons()
    } catch (error) {
      toast({
        title: "Unable to update status",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setActionId(null)
    }
  }

  const deleteCoupon = async (coupon: Coupon) => {
    setActionId(coupon.id)
    try {
      const response = await apiFetch(`${API_ROUTES.coupons.base}/${coupon.id}`, {
        method: "DELETE",
      })

      if (!response.ok) throw new Error(await parseErrorMessage(response))

      if (viewCoupon?.id === coupon.id) setViewCoupon(null)
      toast({ title: "Coupon deleted", description: `${coupon.couponCode} removed.` })
      fetchCoupons()
    } catch (error) {
      toast({
        title: "Unable to delete coupon",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setActionId(null)
    }
  }

  const activeCouponCount = useMemo(
    () => coupons.filter((coupon) => coupon.status === "ACTIVE").length,
    [coupons]
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Coupons</h1>
          <p className="text-sm text-muted-foreground">
            Manage ecommerce discount coupons from the Coupons API.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => router.push("/coupons/add")}>
            <Plus className="h-4 w-4" />
            Add Coupon
          </Button>
        </div>
      </div>

      <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <SummaryCard label="Total Coupons" value={totalItems} />
            <SummaryCard label="Active On Page" value={activeCouponCount} />
          </div>

          <Card>
            <CardContent className="p-4">
              <div className="grid gap-3 lg:grid-cols-[1fr_180px_180px]">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    className="pl-9"
                  />
                </div>
                <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as typeof statusFilter)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="INACTIVE">Inactive</SelectItem>
                    <SelectItem value="EXPIRED">Expired</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={discountTypeFilter}
                  onValueChange={(value) => setDiscountTypeFilter(value as typeof discountTypeFilter)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    <SelectItem value="PERCENTAGE">Percentage</SelectItem>
                    <SelectItem value="FIXED">Fixed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          <Card>
            {isLoading ? (
              <CardContent className="flex min-h-72 flex-col items-center justify-center p-8 text-center">
                <Loader2 className="h-10 w-10 animate-spin text-muted-foreground" />
                <p className="mt-3 text-sm text-muted-foreground">Loading coupons...</p>
              </CardContent>
            ) : coupons.length === 0 ? (
              <CardContent className="flex min-h-72 flex-col items-center justify-center p-8 text-center">
                <BadgePercent className="h-10 w-10 text-muted-foreground" />
                <h2 className="mt-4 font-semibold">No coupons found</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Try changing the search/filter values or add a new coupon.
                </p>
              </CardContent>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead className="min-w-48">Coupon</TableHead>
                      <TableHead>Discount</TableHead>
                      <TableHead>Usage Type</TableHead>
                      <TableHead>Min Order</TableHead>
                      <TableHead>Max Usage</TableHead>
                      <TableHead>Remaining</TableHead>
                      <TableHead>End Date</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {coupons.map((coupon) => (
                      <TableRow key={coupon.id}>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold">{coupon.couponCode}</p>
                            {hasCouponBeenEdited(coupon) && (
                              <Badge variant="outline" className="border-blue-200 bg-blue-50 text-blue-700">
                                Edited
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">{coupon.title}</p>
                        </TableCell>
                        <TableCell>{discountLabel(coupon)}</TableCell>
                        <TableCell>{usageLabel(coupon.usagesType)}</TableCell>
                        <TableCell>{formatCurrency(coupon.minOrderValue)}</TableCell>
                        <TableCell>{formatNumber(coupon.maxUsage)}</TableCell>
                        <TableCell>{formatNumber(coupon.remainingUsage)}</TableCell>
                        <TableCell>{formatDate(coupon.endDate)}</TableCell>
                        <TableCell>
                          <StatusBadge status={coupon.status} />
                        </TableCell>
                        <TableCell className="text-right">
                          <CouponActions
                            coupon={coupon}
                            isBusy={actionId === coupon.id}
                            onView={() => viewCouponDetails(coupon)}
                            onEdit={() => router.push(`/coupons/${coupon.id}/edit`)}
                            onToggle={() => toggleStatus(coupon)}
                            onDelete={() => deleteCoupon(coupon)}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
            {!isLoading && totalItems > 0 && (
              <TablePagination
                page={page}
                totalItems={totalItems}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                itemLabel="coupons"
              />
            )}
          </Card>
      </div>

      <Dialog open={!!viewCoupon} onOpenChange={(open) => !open && setViewCoupon(null)}>
        <DialogContent className="sm:max-w-2xl">
          {viewCoupon && (
            <>
              <DialogHeader>
                <DialogTitle>{viewCoupon.couponCode}</DialogTitle>
                <DialogDescription>{viewCoupon.title}</DialogDescription>
              </DialogHeader>
              {viewCoupon.message ? (
                <p className="rounded-md bg-muted/60 p-3 text-sm text-muted-foreground">
                  {viewCoupon.message}
                </p>
              ) : null}
              <div className="grid gap-3 sm:grid-cols-2">
                <Detail label="Discount" value={discountLabel(viewCoupon)} />
                <Detail label="Status" value={statusLabel(viewCoupon.status)} />
                <Detail label="Usage Type" value={usageLabel(viewCoupon.usagesType)} />
                <Detail label="Min Order Value" value={formatCurrency(viewCoupon.minOrderValue)} />
                <Detail label="Maximum Discount" value={formatCurrency(viewCoupon.maxDiscountValue)} />
                <Detail label="Maximum Usage" value={formatNumber(viewCoupon.maxUsage)} />
                <Detail label="Remaining Usage" value={formatNumber(viewCoupon.remainingUsage)} />
                <Detail
                  label="Max Usage Per Customer"
                  value={formatNumber(viewCoupon.maxUsagePerCustomer)}
                />
                <Detail label="Start Date" value={formatDate(viewCoupon.startDate)} />
                <Detail label="End Date" value={formatDate(viewCoupon.endDate)} />
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => {
                    setViewCoupon(null)
                    router.push(`/coupons/${viewCoupon.id}/edit`)
                  }}
                >
                  <Edit className="h-4 w-4" />
                  Edit
                </Button>
                <Button variant="destructive" onClick={() => deleteCoupon(viewCoupon)}>
                  <Trash2 className="h-4 w-4" />
                  Delete
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function SummaryCard({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="mt-1 text-2xl font-semibold">{value.toLocaleString("en-IN")}</p>
      </CardContent>
    </Card>
  )
}

function StatusBadge({ status }: { status: CouponStatus }) {
  return (
    <Badge variant="outline" className={statusBadgeClass(status)}>
      {statusLabel(status)}
    </Badge>
  )
}

function statusLabel(status: CouponStatus) {
  if (status === "ACTIVE") return "Active"
  if (status === "EXPIRED") return "Expired"
  return "Inactive"
}

function statusBadgeClass(status: CouponStatus) {
  if (status === "ACTIVE") return "border-emerald-200 bg-emerald-50 text-emerald-700"
  if (status === "EXPIRED") return "border-amber-200 bg-amber-50 text-amber-700"
  return "border-slate-200 bg-slate-50 text-slate-600"
}

function usageLabel(value: UsagesType) {
  if (value === "ONLINE") return "Online"
  if (value === "OFFLINE") return "Offline"
  return "Both"
}

function CouponActions({
  coupon,
  isBusy,
  onView,
  onEdit,
  onToggle,
  onDelete,
}: {
  coupon: Coupon
  isBusy: boolean
  onView: () => void
  onEdit: () => void
  onToggle: () => void
  onDelete: () => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-8 w-8" disabled={isBusy}>
          {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreHorizontal className="h-4 w-4" />}
          <span className="sr-only">Coupon actions</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onClick={onView}>
          <Eye className="mr-2 h-4 w-4" />
          View
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onEdit}>
          <Edit className="mr-2 h-4 w-4" />
          Edit
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onToggle}>
          <Power className="mr-2 h-4 w-4" />
          {coupon.status === "ACTIVE" ? "Deactivate" : "Activate"}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onDelete} className="text-destructive">
          <Trash2 className="mr-2 h-4 w-4" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border p-3">
      <p className="text-xs font-medium uppercase text-muted-foreground">{label}</p>
      <p className="mt-1 font-medium">{value}</p>
    </div>
  )
}
