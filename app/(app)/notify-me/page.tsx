"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Eye, ImageIcon, Loader2, Maximize2, PackageSearch } from "lucide-react"

import { TablePagination } from "@/components/table-pagination"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { apiCall, useApi } from "@/hooks/use-api"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
import { buildNotifyMeDetailUrl, buildNotifyMeListUrl, getLatestNotifyMeRequestDate, normalizeNotifyMeList, type NotifyMeListSort } from "@/lib/notify-me"
import { formatDisplayDateTime } from "@/lib/date"

const formatDate = (value: string) => {
  const date = new Date(value)
  if (!value || Number.isNaN(date.getTime())) return "—"
  return formatDisplayDateTime(date)
}

export default function NotifyMeRequestsPage() {
  const route = "/notify-me"
  const [page, setPage] = useFilterPrefs(route, "page", 1)
  const [pageSize, setPageSize] = useFilterPrefs(route, "pageSize", 10)
  const [sortBy, setSortBy] = useFilterPrefs(route, "sortBy", "new_to_old" as NotifyMeListSort)
  const url = useMemo(() => buildNotifyMeListUrl({ page, itemPerPage: pageSize, sortBy }), [page, pageSize, sortBy])
  const query = useApi<unknown>(url)
  const result = useMemo(() => normalizeNotifyMeList(query.data), [query.data])
  const [latestRequestDates, setLatestRequestDates] = useState<Record<string, string>>({})

  useEffect(() => {
    let active = true
    void Promise.all(result.items.map(async (variant) => {
      const detailUrl = buildNotifyMeDetailUrl(variant.id, { page: 1, itemPerPage: 1, sortBy: "new_to_old" })
      const { data } = await apiCall<unknown>(detailUrl)
      return [variant.id, getLatestNotifyMeRequestDate(data)] as const
    })).then((entries) => {
      if (active) setLatestRequestDates(Object.fromEntries(entries))
    })
    return () => { active = false }
  }, [result.items])

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">Notify Me Requests</h1>
        <p className="mt-1 text-muted-foreground">Review customer interest in out-of-stock product variants.</p>
      </header>

      <Card>
        <CardHeader className="gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <CardTitle>Product Variants</CardTitle>
            <CardDescription>Only variants with customer notify-me queries are shown.</CardDescription>
          </div>
          <Select value={sortBy} onValueChange={(value: NotifyMeListSort) => { setSortBy(value); setPage(1) }}>
            <SelectTrigger className="w-full md:w-52" aria-label="Sort product variants"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="a_to_z">A to Z</SelectItem>
              <SelectItem value="z_to_a">Z to A</SelectItem>
              <SelectItem value="new_to_old">Newest to Oldest</SelectItem>
              <SelectItem value="old_to_new">Oldest to Newest</SelectItem>
              <SelectItem value="highest_to_lowest">Highest Requests</SelectItem>
              <SelectItem value="lowest_to_highest">Lowest Requests</SelectItem>
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent className="p-0">
          {query.loading ? (
            <div className="flex min-h-64 items-center justify-center text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin" />Loading restock requests...</div>
          ) : query.error ? (
            <div className="py-14 text-center"><p className="text-sm text-destructive">{query.error}</p><Button variant="outline" className="mt-4" onClick={query.refetch}>Try Again</Button></div>
          ) : !result.items.length ? (
            <div className="py-14 text-center"><PackageSearch className="mx-auto h-10 w-10 text-muted-foreground" /><h2 className="mt-3 font-semibold">No restock requests found</h2><p className="mt-1 text-sm text-muted-foreground">Product variants will appear here after customers use Notify Me.</p></div>
          ) : (
            <>
              <div className="overflow-x-auto border-y">
                <Table>
                  <TableHeader><TableRow><TableHead>Image</TableHead><TableHead>Product</TableHead><TableHead>Variant</TableHead><TableHead>SKU</TableHead><TableHead>Latest Request</TableHead><TableHead className="text-center">Customer Requests</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {result.items.map((variant) => (
                      <TableRow key={variant.id}>
                        <TableCell><ImageLightbox imageUrl={variant.imageUrl} productName={variant.productName} variantName={variant.variantName} /></TableCell>
                        <TableCell>
                          <div className="min-w-56"><p className="font-medium">{variant.productName}</p>{variant.productId ? <Link href={`/products/${encodeURIComponent(variant.productId)}`} className="text-xs text-primary hover:underline">View product</Link> : null}</div>
                        </TableCell>
                        <TableCell>{variant.variantName}</TableCell>
                        <TableCell className="font-mono text-xs">{variant.sku || "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{latestRequestDates[variant.id] === undefined ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Loading latest request" /> : formatDate(latestRequestDates[variant.id])}</TableCell>
                        <TableCell className="text-center"><span className="inline-flex min-w-9 justify-center rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">{variant.requestCount}</span></TableCell>
                        <TableCell className="text-right"><Button variant="outline" size="sm" asChild><Link href={`/notify-me/${encodeURIComponent(variant.id)}`}><Eye className="h-4 w-4" />View Requests</Link></Button></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <TablePagination page={page} totalItems={result.total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} itemLabel="variants" />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function ImageLightbox({ imageUrl, productName, variantName }: { imageUrl: string; productName: string; variantName: string }) {
  const [open, setOpen] = useState(false)
  if (!imageUrl) return <div className="flex h-12 w-12 items-center justify-center rounded-lg border bg-muted" title="No product image"><ImageIcon className="h-5 w-5 text-muted-foreground" /></div>

  return <>
    <button type="button" className="group relative block h-12 w-12 overflow-hidden rounded-lg border bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`Open image preview for ${productName}`} onClick={() => setOpen(true)}>
      <img src={imageUrl} alt={`${productName} ${variantName} thumbnail`} className="h-full w-full object-cover transition-transform group-hover:scale-105" />
      <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-white opacity-0 transition group-hover:bg-black/35 group-hover:opacity-100"><Maximize2 className="h-4 w-4" /></span>
    </button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-4xl">
        <DialogHeader><DialogTitle>{productName}</DialogTitle><DialogDescription>{variantName} image preview</DialogDescription></DialogHeader>
        <div className="flex max-h-[75vh] items-center justify-center overflow-hidden rounded-xl bg-slate-950 p-3"><img src={imageUrl} alt={`${productName} ${variantName}`} className="max-h-[70vh] max-w-full object-contain" /></div>
      </DialogContent>
    </Dialog>
  </>
}
