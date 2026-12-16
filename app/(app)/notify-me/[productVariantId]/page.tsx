"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, BellRing, CheckCircle2, Copy, Loader2, Mail, Phone, Users } from "lucide-react"

import { TablePagination } from "@/components/table-pagination"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { apiCall, useApi } from "@/hooks/use-api"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
import { useToast } from "@/hooks/use-toast"
import { formatAdminPhone } from "@/lib/admin-phone-display"
import { buildNotifyMeDetailUrl, getNotifyMeMarkNotifiedUrl, normalizeNotifyMeDetail, type NotifyMeDetailSort, type NotifyMeRequest } from "@/lib/notify-me"
import { formatDisplayDateTime } from "@/lib/date"

const formatDate = (value: string) => formatDisplayDateTime(value)

export default function NotifyMeVariantRequestsPage() {
  const params = useParams<{ productVariantId: string }>()
  const productVariantId = Array.isArray(params.productVariantId) ? params.productVariantId[0] : params.productVariantId
  const route = `/notify-me/${productVariantId}`
  const { toast } = useToast()
  const [page, setPage] = useFilterPrefs(route, "page", 1)
  const [pageSize, setPageSize] = useFilterPrefs(route, "pageSize", 10)
  const [sortBy, setSortBy] = useFilterPrefs(route, "sortBy", "new_to_old" as NotifyMeDetailSort)
  const [pendingNotification, setPendingNotification] = useState<NotifyMeRequest | null>(null)
  const [marking, setMarking] = useState(false)
  const url = useMemo(() => buildNotifyMeDetailUrl(productVariantId, { page, itemPerPage: pageSize, sortBy }), [page, pageSize, productVariantId, sortBy])
  const query = useApi<unknown>(url, undefined, Boolean(productVariantId))
  const result = useMemo(() => normalizeNotifyMeDetail(query.data), [query.data])
  const pendingCount = result.requests.filter((request) => !request.notified).length

  const copy = async (value: string, label: string) => {
    if (!value) return
    await navigator.clipboard?.writeText(value)
    toast({ title: `${label} copied` })
  }

  const markNotified = async () => {
    if (!pendingNotification) return
    setMarking(true)
    const { error } = await apiCall<unknown>(getNotifyMeMarkNotifiedUrl(pendingNotification.id), { method: "PATCH" })
    setMarking(false)
    if (error) {
      toast({ title: "Unable to mark requests notified", description: error, variant: "destructive" })
      return
    }
    setPendingNotification(null)
    toast({ title: "Request marked as notified", description: "The selected notify-me request was updated." })
    query.refetch()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="flex items-start gap-3">
          <Button variant="outline" size="icon" asChild><Link href="/notify-me" aria-label="Back to restock requests"><ArrowLeft className="h-4 w-4" /></Link></Button>
          <div><h1 className="text-3xl font-bold tracking-tight">{result.variant?.productName || "Product Variant Requests"}</h1><p className="mt-1 text-muted-foreground">{result.variant ? `${result.variant.variantName}${result.variant.sku ? ` · ${result.variant.sku}` : ""}` : "Review customers waiting for this variant."}</p></div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Summary title="Total Requests" value={result.total} icon={<Users className="h-4 w-4 text-muted-foreground" />} />
        <Summary title="Pending on This Page" value={pendingCount} icon={<BellRing className="h-4 w-4 text-muted-foreground" />} />
        <Summary title="Notified on This Page" value={result.requests.length - pendingCount} icon={<CheckCircle2 className="h-4 w-4 text-muted-foreground" />} />
      </div>

      <Card>
        <CardHeader className="gap-4 md:flex-row md:items-center md:justify-between">
          <div><CardTitle>Customer Requests</CardTitle><CardDescription>Customers who asked to be notified when this variant is available.</CardDescription></div>
          <Select value={sortBy} onValueChange={(value: NotifyMeDetailSort) => { setSortBy(value); setPage(1) }}>
            <SelectTrigger className="w-full md:w-44" aria-label="Sort customer requests"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="new_to_old">Newest first</SelectItem><SelectItem value="old_to_new">Oldest first</SelectItem></SelectContent>
          </Select>
        </CardHeader>
        <CardContent className="p-0">
          {query.loading ? <div className="flex min-h-64 items-center justify-center text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin" />Loading customer requests...</div> : query.error ? <div className="py-14 text-center"><p className="text-sm text-destructive">{query.error}</p><Button variant="outline" className="mt-4" onClick={query.refetch}>Try Again</Button></div> : !result.requests.length ? <div className="py-14 text-center"><Users className="mx-auto h-10 w-10 text-muted-foreground" /><h2 className="mt-3 font-semibold">No customer requests found</h2></div> : <>
            <div className="overflow-x-auto border-y">
              <Table>
                <TableHeader><TableRow><TableHead>Mobile Number</TableHead><TableHead>Email</TableHead><TableHead>Requested On</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                <TableBody>{result.requests.map((request) => <TableRow key={request.id}><TableCell><ContactValue value={formatAdminPhone(request.mobile, "—")} rawValue={request.mobile} label="Mobile number" icon={<Phone className="h-3.5 w-3.5" />} onCopy={copy} /></TableCell><TableCell><ContactValue value={request.email || "—"} rawValue={request.email} label="Email" icon={<Mail className="h-3.5 w-3.5" />} onCopy={copy} /></TableCell><TableCell className="whitespace-nowrap">{formatDate(request.requestedAt)}</TableCell><TableCell>{request.notified ? <div><Badge className="bg-emerald-600">Notified</Badge>{request.notifiedAt ? <p className="mt-1 text-xs text-muted-foreground">{formatDate(request.notifiedAt)}</p> : null}</div> : <Badge variant="secondary">Pending</Badge>}</TableCell><TableCell className="text-right">{request.notified ? <span className="text-sm text-muted-foreground">—</span> : <Button size="sm" variant="outline" onClick={() => setPendingNotification(request)}><BellRing className="h-4 w-4" />Mark as Notified</Button>}</TableCell></TableRow>)}</TableBody>
              </Table>
            </div>
            <TablePagination page={page} totalItems={result.total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} itemLabel="requests" />
          </>}
        </CardContent>
      </Card>

      <AlertDialog open={Boolean(pendingNotification)} onOpenChange={(open) => !open && !marking && setPendingNotification(null)}>
        <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Mark request as notified?</AlertDialogTitle><AlertDialogDescription>This updates only the selected notify-me request. Confirm after the customer has been contacted.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={marking}>Cancel</AlertDialogCancel><AlertDialogAction disabled={marking} onClick={(event) => { event.preventDefault(); void markNotified() }}>{marking && <Loader2 className="h-4 w-4 animate-spin" />}Mark as Notified</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function Summary({ title, value, icon }: { title: string; value: number; icon: React.ReactNode }) { return <Card><CardHeader className="flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">{title}</CardTitle>{icon}</CardHeader><CardContent><p className="text-2xl font-bold">{value.toLocaleString("en-IN")}</p></CardContent></Card> }

function ContactValue({ value, rawValue, label, icon, onCopy }: { value: string; rawValue: string; label: string; icon: React.ReactNode; onCopy: (value: string, label: string) => void }) { return <div className="flex min-w-40 items-center gap-1.5"><span className="text-muted-foreground">{icon}</span><span>{value}</span>{rawValue ? <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Copy ${label.toLowerCase()}`} onClick={() => void onCopy(rawValue, label)}><Copy className="h-3.5 w-3.5" /></Button> : null}</div> }
