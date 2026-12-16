"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { AlertCircle, Eye, Loader2, Package, Search, ShoppingCart, X } from "lucide-react"

import { DatePresetControl } from "@/components/date-preset-control"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import {
  buildAbandonedCartsQuery,
  formatAbandonedDateTime,
  formatCartMoney,
  formatCartQuantity,
  productDetailHref,
  type AbandonedCartItem,
} from "@/lib/abandoned-carts"
import { formatAdminPhone } from "@/lib/admin-phone-display"
import { resolveDateRangePreset, type DateRangePreset } from "@/lib/date-range-presets"
import { indiaReportDate } from "@/lib/sales-report-query"

type AbandonedCart = {
  cartId: string
  customerId: string
  customerName: string
  customerPhone: string
  customerEmail: string
  itemCount: number
  totalQuantity: string
  currentCartTotal: string
  currency: string
  lastQualifyingActivityAt: string
  abandonedSince: string
  items?: AbandonedCartItem[]
}

type AbandonedCartsResponse = {
  message?: string
  data: AbandonedCart[]
  total: number
  pages: number
  currentPage: number
  itemPerPage: number
}

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100]
const ROUTE = "/abandoned-carts"
const SEARCH_DEBOUNCE_MS = 300

export default function AbandonedCartsPage() {
  const [today] = useState(() => indiaReportDate())
  const [searchInput, setSearchInput] = useFilterPrefs(ROUTE, "searchInput", "")
  const [search, setSearch] = useFilterPrefs(ROUTE, "search", "")
  const [page, setPage] = useFilterPrefs(ROUTE, "page", 1)
  const [pageSize, setPageSize] = useFilterPrefs(ROUTE, "pageSize", 10)
  const [datePreset, setDatePreset] = useFilterPrefs<DateRangePreset>(ROUTE, "datePreset", "allTime")
  const [dateFrom, setDateFrom] = useFilterPrefs(ROUTE, "dateFrom", today)
  const [dateTo, setDateTo] = useFilterPrefs(ROUTE, "dateTo", today)
  const [result, setResult] = useState<AbandonedCartsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [forbidden, setForbidden] = useState(false)
  const [requestVersion, setRequestVersion] = useState(0)
  const [selectedCart, setSelectedCart] = useState<AbandonedCart | null>(null)

  useEffect(() => {
    if (searchInput === search) return
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [search, searchInput, setPage, setSearch])

  const selectedRange = resolveDateRangePreset(datePreset, today, dateFrom, dateTo)
  const queryString = useMemo(
    () => buildAbandonedCartsQuery({
      page,
      itemPerPage: pageSize,
      search,
      abandonedSinceFrom: selectedRange?.startDate,
      abandonedSinceTo: selectedRange?.endDate,
    }).toString(),
    [page, pageSize, search, selectedRange?.endDate, selectedRange?.startDate],
  )

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError("")
    setForbidden(false)

    void apiFetch(`${API_ROUTES.admin.abandonedCarts}?${queryString}`)
      .then(async (response) => {
        const body = (await response.json().catch(() => ({}))) as Partial<AbandonedCartsResponse>
        if (response.status === 403) {
          if (!cancelled) {
            setForbidden(true)
            setResult(null)
          }
          return
        }
        if (!response.ok) throw new Error(body.message || "Unable to load abandoned carts.")
        if (!cancelled) {
          setResult({
            message: body.message,
            data: Array.isArray(body.data) ? body.data : [],
            total: Number(body.total) || 0,
            pages: Number(body.pages) || 0,
            currentPage: Number(body.currentPage) || page,
            itemPerPage: Number(body.itemPerPage) || pageSize,
          })
        }
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Unable to load abandoned carts.")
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

  const hasFilters = Boolean(search || searchInput || datePreset !== "allTime")
  const resetFilters = () => {
    setSearchInput("")
    setSearch("")
    setDatePreset("allTime")
    setDateFrom(today)
    setDateTo(today)
    setPage(1)
  }

  if (forbidden) {
    return <PageMessage
      title="Access denied"
      description="You do not have permission to view abandoned carts."
    />
  }

  if (error && !result) {
    return <PageMessage
      title="Unable to load abandoned carts"
      description={error}
      action={<Button onClick={() => setRequestVersion((value) => value + 1)}>Retry</Button>}
    />
  }

  const carts = result?.data || []

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 pb-10 text-slate-950">
      <header className="border-b border-slate-200 pb-6">
        <div className="flex items-start gap-3">
          <span className="rounded-xl bg-amber-50 p-2.5 text-amber-700"><ShoppingCart className="h-5 w-5" /></span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Abandoned Carts</h1>
            <p className="mt-1.5 text-sm text-slate-500">Registered customers with non-empty website carts inactive for at least six hours.</p>
          </div>
        </div>
      </header>

      <Card className="border-slate-200 shadow-sm">
        <CardContent className="p-4 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-md">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search customer name, phone, or email"
                aria-label="Search abandoned carts by customer"
                className="h-9 pl-9"
              />
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <DatePresetControl
                id="abandoned-carts-date-range"
                preset={datePreset}
                onPresetChange={(preset) => { setDatePreset(preset); setPage(1) }}
                startDate={dateFrom}
                endDate={dateTo}
                onRangeChange={(from, to) => { setDateFrom(from); setDateTo(to); setPage(1) }}
                max={today}
              />
              {hasFilters ? <Button type="button" variant="ghost" size="sm" onClick={resetFilters}><X className="h-4 w-4" />Reset</Button> : null}
            </div>
          </div>
          <p className="mt-3 text-xs text-slate-500">The date filter uses when the cart became abandoned.</p>
        </CardContent>
      </Card>

      {error ? <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertTitle>Refresh failed</AlertTitle><AlertDescription className="flex flex-wrap items-center justify-between gap-3"><span>{error}</span><Button variant="outline" size="sm" onClick={() => setRequestVersion((value) => value + 1)}>Retry</Button></AlertDescription></Alert> : null}

      <Card className="overflow-hidden border-slate-200 shadow-sm">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
          <div>
            <h2 className="text-base font-semibold">Current abandoned carts</h2>
            <p className="mt-1 text-xs text-slate-500">{result ? `${result.total.toLocaleString("en-IN")} carts` : "Loading carts..."}</p>
          </div>
          {loading && result ? <span className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Updating</span> : null}
        </div>

        {loading && !result ? <LoadingRows /> : carts.length === 0 ? (
          <EmptyState filtered={hasFilters} onReset={resetFilters} />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <Table>
                <TableHeader><TableRow className="bg-slate-50/80 hover:bg-slate-50/80"><TableHead>Customer</TableHead><TableHead>Items</TableHead><TableHead>Cart value</TableHead><TableHead>Last Cart Update</TableHead><TableHead className="text-right">Action</TableHead></TableRow></TableHeader>
                <TableBody>{carts.map((cart) => <CartRow key={cart.cartId} cart={cart} onViewDetails={() => setSelectedCart(cart)} />)}</TableBody>
              </Table>
            </div>
            <div className="divide-y md:hidden">{carts.map((cart) => <CartCard key={cart.cartId} cart={cart} onViewDetails={() => setSelectedCart(cart)} />)}</div>
            <Pagination
              page={page}
              pageSize={pageSize}
              total={result?.total || 0}
              totalPages={totalPages}
              onPage={setPage}
              onPageSize={setPageSize}
            />
          </>
        )}
      </Card>
      <CartDetailSheet cart={selectedCart} onOpenChange={(open) => { if (!open) setSelectedCart(null) }} />
    </div>
  )
}

function CustomerDetails({ cart }: { cart: AbandonedCart }) {
  return <div className="min-w-52"><Link href={`/customers/${encodeURIComponent(cart.customerId)}`} className="font-medium text-slate-900 underline-offset-4 hover:text-primary hover:underline">{cart.customerName || "Unnamed customer"}</Link><p className="mt-1 text-xs text-slate-500">{formatAdminPhone(cart.customerPhone, "No phone")}</p><p className="max-w-64 break-all text-xs text-slate-500">{cart.customerEmail || "No email"}</p></div>
}

function CartRow({ cart, onViewDetails }: { cart: AbandonedCart; onViewDetails: () => void }) {
  return <TableRow><TableCell><CustomerDetails cart={cart} /></TableCell><TableCell><p className="font-medium">{cart.itemCount.toLocaleString("en-IN")} {cart.itemCount === 1 ? "item" : "items"}</p></TableCell><TableCell className="font-medium tabular-nums">{formatCartMoney(cart.currentCartTotal, cart.currency)}</TableCell><TableCell className="whitespace-nowrap">{formatAbandonedDateTime(cart.lastQualifyingActivityAt)}</TableCell><TableCell className="text-right"><ViewDetailsButton onClick={onViewDetails} /></TableCell></TableRow>
}

function CartCard({ cart, onViewDetails }: { cart: AbandonedCart; onViewDetails: () => void }) {
  return <article className="space-y-4 p-4"><CustomerDetails cart={cart} /><dl className="grid grid-cols-2 gap-3 text-sm"><div><dt className="text-xs text-slate-500">Items</dt><dd className="mt-1 font-medium">{cart.itemCount} {cart.itemCount === 1 ? "item" : "items"}</dd></div><div><dt className="text-xs text-slate-500">Cart value</dt><dd className="mt-1 font-medium">{formatCartMoney(cart.currentCartTotal, cart.currency)}</dd></div><div><dt className="text-xs text-slate-500">Last Cart Update</dt><dd className="mt-1">{formatAbandonedDateTime(cart.lastQualifyingActivityAt)}</dd></div></dl><div className="flex justify-end"><ViewDetailsButton onClick={onViewDetails} /></div></article>
}

function CartDetailSheet({ cart, onOpenChange }: { cart: AbandonedCart | null; onOpenChange: (open: boolean) => void }) {
  if (!cart) return null

  return <Sheet open onOpenChange={onOpenChange}>
    <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
      <SheetHeader>
        <SheetTitle>Cart details</SheetTitle>
        <SheetDescription>Customer information and every product currently in this abandoned cart.</SheetDescription>
      </SheetHeader>
      <div className="mt-6 space-y-6">
        <section aria-labelledby="abandoned-cart-customer-heading">
          <h3 id="abandoned-cart-customer-heading" className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Customer details</h3>
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"><CustomerDetails cart={cart} /></div>
        </section>
        <section aria-labelledby="abandoned-cart-detail-heading">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 id="abandoned-cart-detail-heading" className="text-xs font-semibold uppercase tracking-wide text-slate-500">Cart details</h3>
            <span className="text-xs text-slate-500">{cart.itemCount.toLocaleString("en-IN")} {cart.itemCount === 1 ? "item" : "items"}</span>
          </div>
          <dl className="mb-4 grid gap-3 rounded-xl border border-slate-200 p-4 text-sm sm:grid-cols-3">
            <div><dt className="text-xs text-slate-500">Items</dt><dd className="mt-1 font-semibold">{cart.itemCount.toLocaleString("en-IN")}</dd></div>
            <div><dt className="text-xs text-slate-500">Cart value</dt><dd className="mt-1 font-semibold tabular-nums">{formatCartMoney(cart.currentCartTotal, cart.currency)}</dd></div>
            <div><dt className="text-xs text-slate-500">Last Cart Update</dt><dd className="mt-1">{formatAbandonedDateTime(cart.lastQualifyingActivityAt)}</dd></div>
          </dl>
          <CartProducts cart={cart} />
        </section>
      </div>
    </SheetContent>
  </Sheet>
}

function CartProducts({ cart }: { cart: AbandonedCart }) {
  const items = cart.items || []
  if (items.length === 0) return <p className="text-xs text-slate-500">No product details available</p>

  return <div className="w-full divide-y divide-slate-100 rounded-lg border border-slate-100 bg-slate-50/50 px-3 md:min-w-80">{items.map((item) => {
    const href = productDetailHref(item.productId)
    return <div key={item.cartItemId || item.productVariantId} className="flex gap-3 py-3">
      <ProductThumbnail item={item} />
      <div className="min-w-0 flex-1">
        {href ? <Link href={href} className="line-clamp-2 text-sm font-medium text-slate-900 hover:text-primary hover:underline">{item.productName || "Unnamed product"}</Link> : <p className="line-clamp-2 text-sm font-medium text-slate-900">{item.productName || "Unnamed product"}</p>}
        <p className="mt-1 text-xs text-slate-500">{item.productVariantName || "Default variant"}{item.sku ? ` · ${item.sku}` : ""}</p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
          <span className="text-slate-500">Qty {formatCartQuantity(item.quantity)} × {formatCartMoney(item.unitPrice, cart.currency)}</span>
          <span className="font-semibold tabular-nums text-slate-800">{formatCartMoney(item.lineTotal, cart.currency)}</span>
        </div>
      </div>
    </div>
  })}</div>
}

function ProductThumbnail({ item }: { item: AbandonedCartItem }) {
  const [failed, setFailed] = useState(false)
  if (!item.imageUrl || failed) return <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md border bg-white"><Package className="h-5 w-5 text-slate-400" /></div>
  return <img src={item.imageUrl} alt={`${item.productName || "Product"} thumbnail`} onError={() => setFailed(true)} className="h-14 w-14 shrink-0 rounded-md border bg-white object-cover" />
}

function ViewDetailsButton({ onClick }: { onClick: () => void }) {
  return <Button type="button" variant="outline" size="sm" onClick={onClick}><Eye className="h-4 w-4" />View details</Button>
}

function Pagination({ page, pageSize, total, totalPages, onPage, onPageSize }: { page: number; pageSize: number; total: number; totalPages: number; onPage: (page: number) => void; onPageSize: (pageSize: number) => void }) {
  const from = total ? (page - 1) * pageSize + 1 : 0
  const to = Math.min(page * pageSize, total)
  return <div className="flex flex-col gap-3 border-t px-4 py-4 sm:flex-row sm:items-center sm:justify-between"><p className="text-xs text-slate-500">Showing {from}–{to} of {total} carts</p><div className="flex flex-wrap items-center gap-2"><Select value={String(pageSize)} onValueChange={(value) => { onPageSize(Number(value)); onPage(1) }}><SelectTrigger className="h-9 w-32"><SelectValue /></SelectTrigger><SelectContent>{PAGE_SIZE_OPTIONS.map((option) => <SelectItem key={option} value={String(option)}>View {option}</SelectItem>)}</SelectContent></Select><Button variant="outline" size="sm" onClick={() => onPage(Math.max(1, page - 1))} disabled={page <= 1}>Previous</Button><Button variant="outline" size="sm" onClick={() => onPage(Math.min(totalPages, page + 1))} disabled={page >= totalPages}>Next</Button></div></div>
}

function LoadingRows() {
  return <div className="space-y-4 p-5" aria-label="Loading abandoned carts">{Array.from({ length: 5 }, (_, index) => <div key={index} className="grid grid-cols-2 gap-4 md:grid-cols-5"><Skeleton className="h-10" /><Skeleton className="h-10" /><Skeleton className="h-10" /><Skeleton className="h-10" /><Skeleton className="h-10" /></div>)}</div>
}

function EmptyState({ filtered, onReset }: { filtered: boolean; onReset: () => void }) {
  return <div className="flex min-h-72 flex-col items-center justify-center px-5 text-center"><ShoppingCart className="h-10 w-10 text-slate-300" /><h2 className="mt-4 text-lg font-semibold">{filtered ? "No abandoned carts match these filters." : "No abandoned carts right now."}</h2><p className="mt-2 max-w-md text-sm text-slate-500">{filtered ? "Try changing the customer search or abandoned date range." : "New carts will appear here after they meet the abandonment rules."}</p>{filtered ? <Button className="mt-4" variant="outline" onClick={onReset}>Reset filters</Button> : null}</div>
}

function PageMessage({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return <Card className="mx-auto max-w-2xl border-slate-200"><CardContent className="flex min-h-64 flex-col items-center justify-center p-8 text-center"><AlertCircle className="h-10 w-10 text-slate-400" /><h1 className="mt-4 text-xl font-semibold">{title}</h1><p className="mt-2 text-sm text-slate-500">{description}</p>{action ? <div className="mt-5">{action}</div> : null}</CardContent></Card>
}
