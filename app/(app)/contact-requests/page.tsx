"use client"

import { useEffect, useMemo, useState, type ReactNode } from "react"
import { Eye, Loader2, Mail, MessageSquare, Phone, RotateCcw, Search, UserRound } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useToast } from "@/hooks/use-toast"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
import { apiCall, useApi } from "@/hooks/use-api"
import { API_ROUTES } from "@/lib/api-routes"
import { formatAdminPhone } from "@/lib/admin-phone-display"
import { formatDisplayDateTime } from "@/lib/date"
import { TablePagination } from "@/components/table-pagination"

type ContactRequestStatus = "PENDING" | "CONTACTED" | "CLOSED"

interface ContactRequest {
  id: string
  name: string
  phone: string
  email: string
  subject: string
  message: string
  status: ContactRequestStatus
  createdAt: string
  updatedAt: string
}

interface ContactRequestsResponse {
  message?: string
  contactUsRequests?: ContactRequest[]
  total?: number
  pages?: number
  currentPage?: number
  itemPerPage?: number
}

type UpdateContactRequestResponse = ContactRequest | { data?: ContactRequest }

const statusLabels: Record<ContactRequestStatus, string> = {
  PENDING: "Pending",
  CONTACTED: "Contacted",
  CLOSED: "Closed",
}

const statusVariants: Record<ContactRequestStatus, "secondary" | "default" | "outline"> = {
  PENDING: "secondary",
  CONTACTED: "default",
  CLOSED: "outline",
}

const formatDate = (value?: string) => formatDisplayDateTime(value, "Not recorded")

export default function ContactRequestsPage() {
  const { toast } = useToast()
  const route = "/contact-requests"
  const [page, setPage] = useFilterPrefs(route, "page", 1)
  const [pageSize, setPageSize] = useFilterPrefs(route, "pageSize", 10)
  const [search, setSearch] = useFilterPrefs(route, "search", "")
  const [status, setStatus] = useFilterPrefs(route, "status", "ALL" as "ALL" | ContactRequestStatus)
  const [selectedRequest, setSelectedRequest] = useState<ContactRequest | null>(null)
  const [updatingId, setUpdatingId] = useState("")

  const query = new URLSearchParams({
    page: String(page),
    itemPerPage: String(pageSize),
    sortBy: "createdAt",
    order: "desc",
  })
  if (search.trim()) query.set("search", search.trim())
  if (status !== "ALL") query.set("status", status)

  const { data, loading, error, refetch } = useApi<ContactRequestsResponse>(
    `${API_ROUTES.contactUs.base}?${query.toString()}`,
  )

  const requests = useMemo(() => data?.contactUsRequests || [], [data?.contactUsRequests])
  const totalPages = Math.max(1, Number(data?.pages || 1))
  const total = Number(data?.total || 0)

  useEffect(() => {
    setPage(1)
  }, [pageSize, search, status])

  const resetFilters = () => {
    setSearch("")
    setStatus("ALL")
  }

  const updateStatus = async (request: ContactRequest, nextStatus: ContactRequestStatus) => {
    if (request.status === nextStatus) return

    setUpdatingId(request.id)
    const { data: response, error: updateError } = await apiCall<UpdateContactRequestResponse>(
      `${API_ROUTES.contactUs.base}/${encodeURIComponent(request.id)}`,
      { method: "PATCH", body: JSON.stringify({ status: nextStatus }) },
    )
    setUpdatingId("")

    if (updateError || !response) {
      toast({ title: "Unable to update request", description: updateError || "The request was not returned.", variant: "destructive" })
      return
    }

    const updatedRequest = "data" in response ? response.data : response
    if (updatedRequest && selectedRequest?.id === updatedRequest.id) {
      setSelectedRequest(updatedRequest)
    }
    toast({ title: "Status updated", description: `Request marked as ${statusLabels[nextStatus]}.` })
    refetch()
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">Contact Requests</h1>
        <p className="mt-1 text-muted-foreground">Review and track customer contact-us submissions.</p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Customer enquiries</CardTitle>
          <CardDescription>{total.toLocaleString("en-IN")} contact request{total === 1 ? "" : "s"} received.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-col gap-3 md:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search name, email, subject, or message"
                className="pl-9"
              />
            </div>
            <Select value={status} onValueChange={(value) => setStatus(value as "ALL" | ContactRequestStatus)}>
              <SelectTrigger className="w-full md:w-44">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All statuses</SelectItem>
                <SelectItem value="PENDING">Pending</SelectItem>
                <SelectItem value="CONTACTED">Contacted</SelectItem>
                <SelectItem value="CLOSED">Closed</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={resetFilters} disabled={!search && status === "ALL"}>
              <RotateCcw className="mr-2 h-4 w-4" />
              Reset
            </Button>
          </div>

          {loading ? (
            <div className="flex min-h-64 items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>
          ) : error ? (
            <div className="py-12 text-center"><p className="text-sm text-destructive">{error}</p><Button className="mt-4" variant="outline" onClick={refetch}>Retry</Button></div>
          ) : requests.length === 0 ? (
            <div className="py-14 text-center"><MessageSquare className="mx-auto h-10 w-10 text-muted-foreground" /><h2 className="mt-3 font-semibold">No contact requests found</h2><p className="mt-1 text-sm text-muted-foreground">Try adjusting the filters or search terms.</p></div>
          ) : (
            <div className="overflow-x-auto rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Customer</TableHead>
                    <TableHead>Subject</TableHead>
                    <TableHead>Message</TableHead>
                    <TableHead>Received</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {requests.map((request) => {
                    const isUpdating = updatingId === request.id
                    return (
                      <TableRow key={request.id}>
                        <TableCell>
                          <p className="font-medium">{request.name}</p>
                          <p className="text-xs text-muted-foreground">{request.email}</p>
                          <p className="text-xs text-muted-foreground">{formatAdminPhone(request.phone, "-")}</p>
                        </TableCell>
                        <TableCell className="max-w-52"><p className="truncate font-medium" title={request.subject}>{request.subject}</p></TableCell>
                        <TableCell className="max-w-xs"><p className="truncate text-sm text-muted-foreground" title={request.message}>{request.message}</p></TableCell>
                        <TableCell className="whitespace-nowrap text-sm">{formatDate(request.createdAt)}</TableCell>
                        <TableCell><Badge variant={statusVariants[request.status]}>{statusLabels[request.status]}</Badge></TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-2">
                            <Button variant="ghost" size="icon" onClick={() => setSelectedRequest(request)} aria-label={`View request from ${request.name}`}><Eye className="h-4 w-4" /></Button>
                            <Select
                              value={request.status}
                              onValueChange={(value) => void updateStatus(request, value as ContactRequestStatus)}
                              disabled={isUpdating}
                            >
                              <SelectTrigger className="h-8 w-32"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="PENDING">Pending</SelectItem>
                                <SelectItem value="CONTACTED">Contacted</SelectItem>
                                <SelectItem value="CLOSED">Closed</SelectItem>
                              </SelectContent>
                            </Select>
                            {isUpdating && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          <TablePagination
            page={page}
            totalItems={total}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="contact requests"
          />
        </CardContent>
      </Card>

      <Dialog open={!!selectedRequest} onOpenChange={(open) => !open && setSelectedRequest(null)}>
        <DialogContent className="max-w-2xl">
          {selectedRequest && (
            <>
              <DialogHeader>
                <DialogTitle>{selectedRequest.subject}</DialogTitle>
                <DialogDescription>Received {formatDate(selectedRequest.createdAt)}</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 sm:grid-cols-2">
                <Info label="Customer" value={selectedRequest.name} icon={<UserRound className="h-4 w-4" />} />
                <Info label="Status" value={statusLabels[selectedRequest.status]} />
                <Info label="Email" value={selectedRequest.email} icon={<Mail className="h-4 w-4" />} />
                <Info label="Phone" value={formatAdminPhone(selectedRequest.phone, "-")} icon={<Phone className="h-4 w-4" />} />
              </div>
              <div className="rounded-xl border bg-muted/30 p-4">
                <p className="text-xs font-medium uppercase text-muted-foreground">Message</p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{selectedRequest.message}</p>
              </div>
              <p className="text-xs text-muted-foreground">Last updated: {formatDate(selectedRequest.updatedAt)}</p>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Info({ label, value, icon }: { label: string; value: string; icon?: ReactNode }) {
  return (
    <div className="rounded-xl border p-3">
      <p className="text-xs font-medium uppercase text-muted-foreground">{label}</p>
      <p className="mt-1 flex items-center gap-2 break-all text-sm font-medium">{icon}{value || "-"}</p>
    </div>
  )
}
