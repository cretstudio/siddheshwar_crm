"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import {
  Bike,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Loader2,
  RefreshCw,
  Search,
  Zap,
} from "lucide-react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { BankAccountOptionLabel, type BankAccountOption } from "@/components/bank-account-option-label"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useToast } from "@/hooks/use-toast"
import { apiFetch, apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { formatOrderPhone } from "@/lib/order-phone-display"
import {
  buildSelfDeliveryCompletionPayload,
  buildSelfDeliveryOrdersPath,
  isActiveSelfDelivery,
  requiresSelfDeliveryCollectionAccount,
  type SelfDeliveryPaymentSource,
} from "@/lib/self-delivery"

type SelfDeliveryOrder = SelfDeliveryPaymentSource & {
  id: string
  orderNumber?: string
  grandTotal?: string | number
  orderStatus?: string | null
  deliveryStatus?: string | null
  is2HoursDelivery?: boolean | string | null
  createdAt?: string
  deliveryStatusUpdatedAt?: string
  customer?: { fullName?: string; phone?: string | null } | null
  shippingAddress?: {
    fullName?: string | null
    phone?: string | null
    addressLine1?: string | null
    addressLine2?: string | null
    city?: string | null
    state?: string | null
    postalCode?: string | null
  } | null
}

type CollectionAccount = BankAccountOption & { id: string }

type OrdersResponse = {
  orders?: SelfDeliveryOrder[]
  total?: number
  pages?: number
  pagination?: { total?: number; totalPages?: number }
}

const pageSize = 10
const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
})

const formatDateTime = (value?: string) => {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

const formatAddress = (address?: SelfDeliveryOrder["shippingAddress"]) => {
  if (!address) return "—"
  const parts = [
    address.addressLine1,
    address.addressLine2,
    address.city,
    address.state,
    address.postalCode,
  ].filter((part) => String(part || "").trim())
  return parts.length ? parts.join(", ") : "—"
}

export default function SelfDeliveryPage() {
  const { toast } = useToast()
  const [orders, setOrders] = useState<SelfDeliveryOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [search, setSearch] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [selected, setSelected] = useState<SelfDeliveryOrder | null>(null)
  const [delivering, setDelivering] = useState(false)
  const [bankAccountId, setBankAccountId] = useState("")
  const [bankAccounts, setBankAccounts] = useState<CollectionAccount[]>([])
  const [accountsLoading, setAccountsLoading] = useState(false)
  const [accountsError, setAccountsError] = useState("")
  const [accountsRetry, setAccountsRetry] = useState(0)
  const requiresAccount = selected !== null && requiresSelfDeliveryCollectionAccount(selected)
  const canMarkDelivered = !delivering && (!requiresAccount || (
    !accountsLoading && !accountsError && bankAccounts.some((account) => account.id === bankAccountId)
  ))

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPage(1)
      setDebouncedSearch(search)
    }, 350)
    return () => window.clearTimeout(timer)
  }, [search])

  const loadOrders = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await apiFetchDeduped(
        buildSelfDeliveryOrdersPath({ page, itemPerPage: pageSize, search: debouncedSearch }),
      )
      const data = (await response.json().catch(() => ({}))) as OrdersResponse & {
        message?: string
        error?: string
      }
      if (!response.ok) throw new Error(data.message || data.error || "Failed to load self deliveries")

      const list = Array.isArray(data.orders) ? data.orders : []
      const activeOrders = list.filter(isActiveSelfDelivery)
      setOrders(activeOrders)
      setTotal(Number(data.total ?? data.pagination?.total ?? activeOrders.length) || 0)
      setTotalPages(Math.max(1, Number(data.pages ?? data.pagination?.totalPages) || 1))
    } catch (loadError) {
      setOrders([])
      setTotal(0)
      setTotalPages(1)
      setError(loadError instanceof Error ? loadError.message : "Failed to load self deliveries")
    } finally {
      setLoading(false)
    }
  }, [debouncedSearch, page])

  useEffect(() => {
    void loadOrders()
  }, [loadOrders])

  useEffect(() => {
    if (!requiresAccount) return
    let active = true
    const loadAccounts = async () => {
      setAccountsLoading(true)
      setAccountsError("")
      try {
        const accounts: CollectionAccount[] = []
        for (let page = 1; ; page += 1) {
          const query = new URLSearchParams({ mode: "DROPDOWN", page: String(page), limit: "100" })
          const response = await apiFetchDeduped(`${API_ROUTES.bankAccounts.base}?${query}`)
          const data = await response.json().catch(() => ({}))
          if (!active) return
          if (!response.ok) throw new Error(data.message || data.error || "Could not load bank accounts.")
          const rows: CollectionAccount[] = Array.isArray(data.data) ? data.data : []
          accounts.push(...rows)
          if (!rows.length || !data.pagination?.hasNextPage) break
        }
        setBankAccounts(accounts)
      } catch (cause) {
        if (active) setAccountsError(cause instanceof Error ? cause.message : "Could not load bank accounts.")
      } finally {
        if (active) setAccountsLoading(false)
      }
    }
    void loadAccounts()
    return () => { active = false }
  }, [requiresAccount, accountsRetry])

  const markDelivered = async () => {
    if (!selected || !canMarkDelivered) return
    const payload = buildSelfDeliveryCompletionPayload(selected, bankAccountId)
    if (!payload) return
    setDelivering(true)
    try {
      const response = await apiFetch(
        API_ROUTES.orders.markDelivered(selected.id),
        {
          method: "POST",
          body: JSON.stringify(payload),
        },
      )
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data?.message || data?.error || "Failed to mark order as delivered")
      }
      toast({
        title: "Order delivered",
        description: data?.message || `${selected.orderNumber || "The order"} was completed.`,
      })
      setSelected(null)
      await loadOrders()
    } catch (deliveryError) {
      toast({
        title: "Could not mark order as delivered",
        description: deliveryError instanceof Error ? deliveryError.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setDelivering(false)
    }
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
              <Bike className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-2xl font-semibold text-slate-950">Self Delivery</h1>
              <p className="text-sm text-slate-500">Manage active 2-hour deliveries fulfilled by your team.</p>
            </div>
          </div>
        </div>
        <Button variant="outline" onClick={() => void loadOrders()} disabled={loading}>
          <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      <div className="grid gap-3">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-sm text-slate-500">Out for delivery</p>
              <p className="mt-1 text-2xl font-semibold text-slate-950">{loading ? "—" : total}</p>
            </div>
            <Clock3 className="h-6 w-6 text-amber-600" />
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-slate-900">Active deliveries</h2>
            <p className="text-xs text-slate-500">Only 2-hour orders currently out for delivery.</p>
          </div>
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search order, customer, phone..."
              className="pl-9"
            />
          </div>
        </div>

        {loading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-14 w-full" />
            ))}
          </div>
        ) : error ? (
          <div className="p-10 text-center">
            <p className="text-sm text-rose-600">{error}</p>
            <Button variant="outline" className="mt-3" onClick={() => void loadOrders()}>Try again</Button>
          </div>
        ) : orders.length === 0 ? (
          <div className="p-12 text-center">
            <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-500" />
            <h2 className="mt-3 font-semibold text-slate-900">No active self deliveries</h2>
            <p className="mt-1 text-sm text-slate-500">Started 2-hour deliveries will appear here.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50 hover:bg-slate-50">
                  <TableHead>Order</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Delivery address</TableHead>
                  <TableHead>Started</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((order) => {
                  const customerName = order.customer?.fullName || order.shippingAddress?.fullName || "Customer"
                  const phone = formatOrderPhone(order.customer?.phone || order.shippingAddress?.phone)
                  return (
                    <TableRow key={order.id}>
                      <TableCell>
                        <Link href={`/orders/${order.id}`} className="font-semibold text-slate-900 hover:underline">
                          {order.orderNumber || order.id}
                        </Link>
                        <div className="mt-1 flex items-center gap-1 text-xs font-medium text-amber-700">
                          <Zap className="h-3 w-3" /> 2-Hour Delivery
                        </div>
                      </TableCell>
                      <TableCell>
                        <p className="font-medium text-slate-800">{customerName}</p>
                        <p className="text-xs text-slate-500">{phone || "-"}</p>
                      </TableCell>
                      <TableCell className="max-w-72 text-sm text-slate-600">{formatAddress(order.shippingAddress)}</TableCell>
                      <TableCell className="whitespace-nowrap text-sm text-slate-600">
                        {formatDateTime(order.deliveryStatusUpdatedAt || order.createdAt)}
                      </TableCell>
                      <TableCell className="text-right font-semibold">{currency.format(Number(order.grandTotal) || 0)}</TableCell>
                      <TableCell>
                        <Badge className="border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-50">Out for delivery</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" onClick={() => {
                          setBankAccountId("")
                          setBankAccounts([])
                          setAccountsError("")
                          setAccountsLoading(requiresSelfDeliveryCollectionAccount(order))
                          setSelected(order)
                        }}>
                          <CheckCircle2 className="mr-2 h-4 w-4" /> Mark as Delivered
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}

        <div className="flex items-center justify-between border-t px-4 py-3 text-xs text-slate-500">
          <span>{total} active deliveries</span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" className="h-8 w-8" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span>Page {page} of {totalPages}</span>
            <Button variant="outline" size="icon" className="h-8 w-8" disabled={page >= totalPages || loading} onClick={() => setPage((value) => value + 1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </Card>

      <AlertDialog open={Boolean(selected)} onOpenChange={(open) => !open && !delivering && setSelected(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mark this order as delivered?</AlertDialogTitle>
            <AlertDialogDescription>
              {selected?.orderNumber || "This order"} will be completed and removed from the active Self Delivery queue.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {requiresAccount && (
            <div className="space-y-2">
              <Label htmlFor="self-delivery-collection-account">Bank account for COD *</Label>
              <Select required value={bankAccountId} onValueChange={setBankAccountId} disabled={delivering || accountsLoading || !bankAccounts.length || Boolean(accountsError)}>
                <SelectTrigger id="self-delivery-collection-account" className="w-full" aria-required="true">
                  <SelectValue placeholder={accountsLoading ? "Loading accounts…" : "Select a bank account"} />
                </SelectTrigger>
                <SelectContent>
                  {bankAccounts.map((account) => (
                    <SelectItem key={account.id} value={account.id}><BankAccountOptionLabel account={account} /></SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {accountsError ? (
                <div className="flex items-center justify-between gap-2">
                  <p role="alert" className="text-sm text-destructive">{accountsError}</p>
                  <Button type="button" variant="outline" size="sm" onClick={() => setAccountsRetry((count) => count + 1)}>Retry</Button>
                </div>
              ) : !accountsLoading && !bankAccounts.length ? <p className="text-sm text-muted-foreground">No active bank accounts found.</p> : null}
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={delivering}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={!canMarkDelivered} onClick={(event) => { event.preventDefault(); void markDelivered() }}>
              {delivering ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
              Mark Delivered
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
