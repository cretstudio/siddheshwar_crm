"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { Copy, Download, Eye, Loader2, RotateCcw, Search } from "lucide-react"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { useApi } from "@/hooks/use-api"
import { useToast } from "@/hooks/use-toast"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { formatAdminPhone } from "@/lib/admin-phone-display"
import { formatDisplayDateTime } from "@/lib/date"
import { TablePagination } from "@/components/table-pagination"

type LeadStatus = "PENDING" | "CONTACTED" | "CLOSED"
type LeadRequestType = "VIDEO_CONSULTATION" | "TRY_AT_HOME"

export type LeadProduct = {
  id: string
  name: string
  slug?: string
  imageUrl?: string | null
}

export type LeadRequest = {
  id: string
  name: string
  mobile: string
  type: LeadRequestType
  status: LeadStatus
  remarks?: string | null
  createdAt: string
  updatedAt: string
  products?: LeadProduct[]
  product?: LeadProduct | null
}

type LeadListResponse = {
  leadRequests?: LeadRequest[]
  total?: number
  pages?: number
  currentPage?: number
  itemPerPage?: number
}
type LeadDetailResponse = {
  message?: string
  leadRequest?: LeadRequest
}

interface LeadManagementPageProps {
  title: string
  requestType: LeadRequestType
}

const statusLabel = (status: LeadStatus) => status === "PENDING" ? "Pending" : status === "CONTACTED" ? "Contacted" : "Closed"
const statusBadgeClass = (status: LeadStatus) => status === "PENDING" ? "border-blue-200 bg-blue-50 text-blue-700" : status === "CONTACTED" ? "border-amber-200 bg-amber-50 text-amber-700" : "border-emerald-200 bg-emerald-50 text-emerald-700"
const formatDate = (value?: string) => formatDisplayDateTime(value)

export function LeadManagementPage({ title, requestType }: LeadManagementPageProps) {
  const { toast } = useToast()
  const route = requestType === "TRY_AT_HOME" ? "/try-at-home" : "/video-consultations"
  const [searchDraft, setSearchDraft] = useFilterPrefs(route, "searchDraft", "")
  const [search, setSearch] = useFilterPrefs(route, "search", "")
  const [selectedStatus, setSelectedStatus] = useFilterPrefs(route, "selectedStatus", "all" as "all" | LeadStatus)
  const [currentPage, setCurrentPage] = useFilterPrefs(route, "currentPage", 1)
  const [pageSize, setPageSize] = useFilterPrefs(route, "pageSize", 10)
  const [viewingRequest, setViewingRequest] = useState<LeadRequest | null>(null)
  const [pendingStatus, setPendingStatus] = useState<{ request: LeadRequest; status: LeadStatus } | null>(null)
  const [isUpdating, setIsUpdating] = useState(false)

  const listUrl = useMemo(() => {
    const query = new URLSearchParams({ page: String(currentPage), itemPerPage: String(pageSize), type: requestType, sortBy: "createdAt", order: "desc" })
    if (search.trim()) query.set("search", search.trim())
    if (selectedStatus !== "all") query.set("status", selectedStatus)
    return `${API_ROUTES.leadRequests.base}?${query}`
  }, [currentPage, pageSize, requestType, search, selectedStatus])
  const listQuery = useApi<LeadListResponse>(listUrl)
  const requests = listQuery.data?.leadRequests || []
  const total = listQuery.data?.total || 0
  const totalPages = Math.max(1, listQuery.data?.pages || 1)
  const stats = { total, pending: requests.filter((request) => request.status === "PENDING").length, contacted: requests.filter((request) => request.status === "CONTACTED").length, closed: requests.filter((request) => request.status === "CLOSED").length }
  const hasFilters = Boolean(search || selectedStatus !== "all")

  const resetFilters = () => { setSearchDraft(""); setSearch(""); setSelectedStatus("all"); setCurrentPage(1) }
  const applySearch = () => { setCurrentPage(1); setSearch(searchDraft) }
  const copyMobileNumber = async (mobile: string) => { await navigator.clipboard?.writeText(mobile); toast({ title: "Copied", description: "Mobile number copied successfully." }) }

  const updateLead = async (request: LeadRequest, payload: Partial<Pick<LeadRequest, "status" | "remarks">>) => {
    setIsUpdating(true)
    try {
      const response = await apiFetch(`${API_ROUTES.leadRequests.base}/${encodeURIComponent(request.id)}`, { method: "PATCH", body: JSON.stringify(payload) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.message || "Unable to update lead request")
      const updated = (data.leadRequest || data.data || data) as LeadRequest
      if (updated?.id) setViewingRequest(updated)
      await listQuery.refetch()
      return updated
    } catch (error) {
      toast({ title: "Unable to update lead", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" })
      return null
    } finally {
      setIsUpdating(false)
    }
  }

  const updateStatus = async () => {
    if (!pendingStatus) return
    const updated = await updateLead(pendingStatus.request, { status: pendingStatus.status })
    if (updated) toast({ title: "Lead updated", description: `${pendingStatus.request.name} marked as ${statusLabel(pendingStatus.status)}.` })
    setPendingStatus(null)
  }

  const exportLeads = () => {
    const rows = requests.map((request) => [request.name, formatAdminPhone(request.mobile, "-"), formatDate(request.createdAt), statusLabel(request.status), request.remarks || "", formatDate(request.updatedAt)])
    const csv = [["Customer Name", "Mobile Number", "Request Date", "Status", "Remarks", "Updated At"], ...rows].map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\n")
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
    const link = document.createElement("a")
    link.href = url
    link.download = `${requestType.toLowerCase()}-leads.csv`
    link.click()
    URL.revokeObjectURL(url)
    toast({ title: "Export ready", description: "Loaded lead requests were exported." })
  }

  return <div className="space-y-6">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-3xl font-bold tracking-tight">{title}</h1><p className="text-muted-foreground">Manage customer leads and follow-up status.</p></div><Button variant="outline" onClick={exportLeads} disabled={!requests.length}><Download className="h-4 w-4" />Export Loaded Leads</Button></div>
    <div className="grid gap-4 md:grid-cols-4"><KpiCard title="Total Requests" value={stats.total} /><KpiCard title="Pending on this page" value={stats.pending} /><KpiCard title="Contacted on this page" value={stats.contacted} /><KpiCard title="Closed on this page" value={stats.closed} /></div>
    <Card><CardHeader><CardTitle>Lead Requests</CardTitle><CardDescription>Loaded from the Lead Requests API and filtered by this request type.</CardDescription></CardHeader><CardContent className="space-y-5">
      <form className="grid gap-3 xl:grid-cols-[minmax(280px,1fr)_180px_auto]" onSubmit={(event) => { event.preventDefault(); applySearch() }}><div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={searchDraft} onChange={(event) => setSearchDraft(event.target.value)} placeholder="Search name or mobile" className="pl-10" /></div><Select value={selectedStatus} onValueChange={(value: "all" | LeadStatus) => { setSelectedStatus(value); setCurrentPage(1) }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All Status</SelectItem><SelectItem value="PENDING">Pending</SelectItem><SelectItem value="CONTACTED">Contacted</SelectItem><SelectItem value="CLOSED">Closed</SelectItem></SelectContent></Select><div className="flex gap-2"><Button type="submit" variant="outline"><Search className="h-4 w-4" />Search</Button><Button type="button" variant="outline" onClick={resetFilters} disabled={!hasFilters}><RotateCcw className="h-4 w-4" />Reset</Button></div></form>
      {listQuery.loading ? <LoadingState /> : listQuery.error ? <ErrorState onRetry={listQuery.refetch} /> : !requests.length ? <EmptyState onReset={resetFilters} /> : <>
        <div className="hidden overflow-x-auto rounded-xl border lg:block">
          <Table><TableHeader><TableRow><TableHead>Customer Name</TableHead><TableHead>Mobile Number</TableHead><TableHead>Products</TableHead><TableHead>Request Date</TableHead><TableHead>Status</TableHead><TableHead>Remarks</TableHead><TableHead className="text-center">Actions</TableHead></TableRow></TableHeader><TableBody>
            {requests.map((request) => <TableRow key={request.id} className={request.status === "PENDING" ? "bg-blue-50/45" : ""}><TableCell className="font-medium">{request.name}</TableCell><TableCell><MobileActions mobile={request.mobile} onCopy={copyMobileNumber} /></TableCell><TableCell><LeadProductsCell request={request} /></TableCell><TableCell>{formatDate(request.createdAt)}</TableCell><TableCell><StatusBadge status={request.status} /></TableCell><TableCell className="max-w-xs truncate">{request.remarks || "No remarks"}</TableCell><TableCell><ViewButton request={request} onView={setViewingRequest} /></TableCell></TableRow>)}
          </TableBody></Table>
        </div>
        <div className="space-y-3 lg:hidden">{requests.map((request) => <div key={request.id} className="rounded-xl border bg-white p-4"><div className="flex items-start justify-between gap-3"><div><p className="font-semibold">{request.name}</p><MobileActions mobile={request.mobile} onCopy={copyMobileNumber} /></div><ViewButton request={request} onView={setViewingRequest} /></div>{leadProducts(request).length ? <div className="mt-3 flex items-center gap-3 rounded-lg border p-2"><LeadProductsCell request={request} /> </div> : null}<div className="mt-3 grid grid-cols-2 gap-3 text-sm"><DetailItem label="Request Date" value={formatDate(request.createdAt)} /><DetailItem label="Status" value={<StatusBadge status={request.status} />} /></div><p className="mt-3 text-sm text-muted-foreground">{request.remarks || "No remarks"}</p></div>)}</div>
        <TablePagination page={currentPage} totalItems={total} pageSize={pageSize} onPageChange={setCurrentPage} onPageSizeChange={setPageSize} itemLabel="requests" />
      </>}
    </CardContent></Card>
    {viewingRequest ? <LeadDetailSheet request={viewingRequest} onClose={() => setViewingRequest(null)} onStatusChange={(status) => setPendingStatus({ request: viewingRequest, status })} onSaveRemark={(remarks) => updateLead(viewingRequest, { remarks })} isUpdating={isUpdating} onCopy={copyMobileNumber} /> : null}
    <AlertDialog open={Boolean(pendingStatus)} onOpenChange={(open) => !open && setPendingStatus(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Update follow-up status?</AlertDialogTitle><AlertDialogDescription>This will mark {pendingStatus?.request.name} as {pendingStatus ? statusLabel(pendingStatus.status) : ""}.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={isUpdating}>Cancel</AlertDialogCancel><AlertDialogAction disabled={isUpdating} onClick={(event) => { event.preventDefault(); void updateStatus() }}>{isUpdating && <Loader2 className="h-4 w-4 animate-spin" />}Confirm</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>
}

function LeadDetailSheet({ request, onClose, onStatusChange, onSaveRemark, isUpdating, onCopy }: { request: LeadRequest; onClose: () => void; onStatusChange: (status: LeadStatus) => void; onSaveRemark: (remarks: string) => Promise<LeadRequest | null>; isUpdating: boolean; onCopy: (mobile: string) => void }) {
  const detailQuery = useApi<LeadDetailResponse>(`${API_ROUTES.leadRequests.base}/${encodeURIComponent(request.id)}`)
  const [draftRemark, setDraftRemark] = useState(request.remarks || "")
  const lead = detailQuery.data?.leadRequest || request
  return <Sheet open onOpenChange={(open) => !open && onClose()}><SheetContent className="w-full overflow-y-auto sm:max-w-2xl"><SheetHeader><SheetTitle>{lead.name}</SheetTitle><SheetDescription>Lead request details from the Lead Requests API.</SheetDescription></SheetHeader>{detailQuery.loading ? <LoadingState /> : detailQuery.error ? <ErrorState onRetry={detailQuery.refetch} /> : <>{leadProducts(lead).length ? <div className="mt-6 rounded-xl border bg-white p-4"><LeadProductsCell request={lead} /></div> : null}<div className="mt-6 grid gap-3 sm:grid-cols-2"><DetailItem label="Customer Name" value={lead.name} /><DetailItem label="Mobile Number" value={<MobileActions mobile={lead.mobile} onCopy={onCopy} />} /><DetailItem label="Request Type" value={lead.type === "VIDEO_CONSULTATION" ? "Video Consultation" : "Try At Home"} /><DetailItem label="Request Date" value={formatDate(lead.createdAt)} /><DetailItem label="Status" value={<StatusSelect status={lead.status} onChange={onStatusChange} disabled={isUpdating} />} /><DetailItem label="Last Updated" value={formatDate(lead.updatedAt)} /></div><div className="mt-5 space-y-2"><Label htmlFor="lead-remark">Remarks</Label><Textarea id="lead-remark" rows={5} value={draftRemark} onChange={(event) => setDraftRemark(event.target.value)} /><div className="flex flex-wrap gap-2">{["Called customer, waiting for response", "Shared details on WhatsApp", "Customer not reachable", "Follow-up required"].map((remark) => <Button key={remark} type="button" size="sm" variant="outline" onClick={() => setDraftRemark(remark)}>{remark}</Button>)}</div></div><SheetFooter className="mt-6"><Button onClick={() => void onSaveRemark(draftRemark.trim())} disabled={isUpdating}>{isUpdating && <Loader2 className="h-4 w-4 animate-spin" />}Save Remark</Button></SheetFooter></>}</SheetContent></Sheet>
}

function KpiCard({ title, value }: { title: string; value: number }) { return <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium">{title}</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{value.toLocaleString("en-IN")}</div></CardContent></Card> }
function StatusBadge({ status }: { status: LeadStatus }) { return <span className={`inline-flex rounded-md border px-2.5 py-1 text-xs font-medium ${statusBadgeClass(status)}`}>{statusLabel(status)}</span> }
function StatusSelect({ status, onChange, disabled }: { status: LeadStatus; onChange: (status: LeadStatus) => void; disabled?: boolean }) { return <Select value={status} onValueChange={(value: LeadStatus) => value !== status && onChange(value)} disabled={disabled}><SelectTrigger className={`h-8 min-w-32 border px-3 text-sm font-medium shadow-none ${statusBadgeClass(status)}`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="PENDING">Pending</SelectItem><SelectItem value="CONTACTED">Contacted</SelectItem><SelectItem value="CLOSED">Closed</SelectItem></SelectContent></Select> }
function MobileActions({ mobile, onCopy }: { mobile: string; onCopy: (mobile: string) => void }) { const displayMobile = formatAdminPhone(mobile, "-"); return <div className="flex items-center gap-2"><span className="font-medium">{displayMobile}</span>{displayMobile !== "-" ? <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => void onCopy(mobile)} aria-label="Copy mobile number"><Copy className="h-3.5 w-3.5" /></Button> : null}</div> }
function leadProducts(request: LeadRequest): LeadProduct[] {
  return Array.isArray(request.products) ? request.products : request.product ? [request.product] : []
}

function LeadProductsCell({ request }: { request: LeadRequest }) {
  const [open, setOpen] = useState(false)
  const products = leadProducts(request)
  if (!products.length) return <span className="text-muted-foreground">No products</span>
  if (products.length === 1) return <ProductTitleLink product={products[0]} />
  const label = `${products.length} products`
  return <>
    <button type="button" className="max-w-xs text-left font-medium text-blue-700 underline underline-offset-4 hover:text-blue-900" aria-haspopup="dialog" onClick={() => setOpen(true)}>{label}</button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>Selected products</DialogTitle><DialogDescription>{request.name} · {products.length} products</DialogDescription></DialogHeader>
        <ul className="space-y-3">{products.map((product) => <li key={product.id} className="rounded-lg border p-3"><ProductCell product={product} /></li>)}</ul>
      </DialogContent>
    </Dialog>
  </>
}

function ProductTitleLink({ product }: { product: LeadProduct }) { return <Link href={`/products/${encodeURIComponent(product.id)}`} prefetch={false} className="max-w-xs font-medium text-blue-700 underline underline-offset-4 hover:text-blue-900" title={product.name}>{product.name}</Link> }
function ProductCell({ product }: { product?: LeadProduct | null }) { if (!product) return <span className="text-muted-foreground">—</span>; return <Link href={`/products/${encodeURIComponent(product.id)}`} prefetch={false} className="flex min-w-0 items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{product.imageUrl ? <img src={product.imageUrl} alt={product.name} className="h-10 w-10 shrink-0 rounded-md border object-cover" /> : <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border bg-muted"><span className="text-xs font-medium text-muted-foreground">P</span></div>}<span className="min-w-0 max-w-xs truncate font-medium text-blue-700 underline-offset-4 hover:underline" title={product.name}>{product.name}</span></Link> }
function ViewButton({ request, onView }: { request: LeadRequest; onView: (request: LeadRequest) => void }) { return <div className="flex justify-center"><Button variant="outline" size="sm" onClick={() => onView(request)}><Eye className="mr-1.5 h-4 w-4" />View</Button></div> }
function DetailItem({ label, value }: { label: string; value: React.ReactNode }) { return <div className="rounded-xl border bg-white p-4"><p className="text-xs font-medium uppercase text-muted-foreground">{label}</p><div className="mt-1 font-semibold">{value}</div></div> }
function LoadingState() { return <div className="flex min-h-52 items-center justify-center text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin" />Loading requests...</div> }
function ErrorState({ onRetry }: { onRetry: () => void }) { return <div className="flex min-h-52 flex-col items-center justify-center gap-3"><p className="text-sm text-destructive">Unable to load lead requests.</p><Button variant="outline" onClick={onRetry}>Try Again</Button></div> }
function EmptyState({ onReset }: { onReset: () => void }) { return <div className="rounded-xl border border-dashed py-12 text-center"><Search className="mx-auto mb-3 h-10 w-10 text-muted-foreground" /><h3 className="font-semibold">No Requests Found</h3><Button variant="outline" className="mt-4" onClick={onReset}>Reset Filters</Button></div> }
