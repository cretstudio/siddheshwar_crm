'use client'

import { useCallback, useEffect, useState } from 'react'
import { Eye, MapPin, MoreHorizontal, Pencil, Plus, RefreshCw, Search, Trash2 } from 'lucide-react'
import Link from 'next/link'

import { TablePagination } from '@/components/table-pagination'
import { useFilterPrefs } from '@/hooks/use-filter-prefs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useToast } from '@/components/ui/use-toast'
import { apiFetch, apiFetchDeduped } from '@/lib/api-client'
import { API_ROUTES } from '@/lib/api-routes'
import { formatDisplayDate } from '@/lib/date'

type ServiceArea = {
  id: string
  pincode: string
  createdAt?: string | null
  updatedAt?: string | null
  deletedAt?: string | null
  isDeleted?: boolean
}

type ServiceAreaListResponse = {
  message?: string
  serviceAreas?: ServiceArea[]
  total?: number | string
  pages?: number | string
  currentPage?: number | string
  itemPerPage?: number | string
}

type ServiceAreaDetailResponse = {
  message?: string
  serviceArea?: ServiceArea
}

type ServiceAreaForm = {
  id?: string
  pincode: string
}

type ServiceAreaMutationResponse = {
  message?: string
  data?: ServiceArea
}

const emptyForm: ServiceAreaForm = { pincode: '' }

const errorMessage = (data: any, fallback: string) =>
  data?.message || data?.error || data?.errors?.[0]?.message || fallback

const isValidPincode = (pincode: string) => /^\d{6}$/.test(pincode)

const formatDate = (value?: string | null) => {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : formatDisplayDate(date, 'N/A')
}

export default function ServiceAreasPage() {
  const { toast } = useToast()
  const [serviceAreas, setServiceAreas] = useState<ServiceArea[]>([])
  const route = '/service-areas'
  const [search, setSearch] = useFilterPrefs(route, 'search', '')
  const [searchInput, setSearchInput] = useFilterPrefs(route, 'searchInput', '')
  const [sortBy, setSortBy] = useFilterPrefs(route, 'sortBy', 'createdAt')
  const [order, setOrder] = useFilterPrefs(route, 'order', 'desc' as 'asc' | 'desc')
  const [page, setPage] = useFilterPrefs(route, 'page', 1)
  const [pageSize, setPageSize] = useFilterPrefs(route, 'pageSize', 10)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState<ServiceAreaForm>(emptyForm)
  const [formOpen, setFormOpen] = useState(false)
  const [details, setDetails] = useState<ServiceArea | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ServiceArea | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [detailsLoading, setDetailsLoading] = useState(false)

  const loadServiceAreas = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page),
        itemPerPage: String(pageSize),
        sortBy,
        order,
      })
      if (search.trim()) params.set('search', search.trim())

      const response = await apiFetchDeduped(`${API_ROUTES.serviceAreas.base}?${params.toString()}`)
      const data: ServiceAreaListResponse = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(errorMessage(data, 'Failed to load service areas'))

      const rows = Array.isArray(data.serviceAreas) ? data.serviceAreas : []
      setServiceAreas(rows)
      setTotal(Number(data.total) || rows.length)
      setTotalPages(Math.max(1, Number(data.pages) || 1))
    } catch (error) {
      setServiceAreas([])
      setTotal(0)
      setTotalPages(1)
      toast({
        title: 'Unable to load service areas',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [order, page, pageSize, search, sortBy, toast])

  useEffect(() => {
    const timer = window.setTimeout(() => void loadServiceAreas(), 300)
    return () => window.clearTimeout(timer)
  }, [loadServiceAreas])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const editId = params.get('edit')
    if (!editId) return

    const controller = new AbortController()
    const loadEditTarget = async () => {
      try {
        const response = await apiFetchDeduped(`${API_ROUTES.serviceAreas.base}/${encodeURIComponent(editId)}`, {
          signal: controller.signal,
        })
        const data: ServiceAreaDetailResponse = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(errorMessage(data, 'Could not find this service area'))
        if (data.serviceArea) {
          setForm({ id: data.serviceArea.id, pincode: data.serviceArea.pincode })
          setFormOpen(true)
        }
      } catch (error) {
        toast({
          title: 'Unable to load service area',
          description: error instanceof Error ? error.message : 'Please try again.',
          variant: 'destructive',
        })
      } finally {
        window.history.replaceState({}, '', window.location.pathname)
      }
    }

    void loadEditTarget()
    return () => controller.abort()
  }, [toast])

  const openCreate = () => {
    setForm(emptyForm)
    setFormOpen(true)
  }

  const submitSearch = () => {
    const nextSearch = searchInput.trim()
    if (nextSearch === search && page === 1) {
      void loadServiceAreas()
      return
    }
    setSearch(nextSearch)
    setPage(1)
  }

  const openEdit = (serviceArea: ServiceArea) => {
    setForm({ id: serviceArea.id, pincode: serviceArea.pincode })
    setFormOpen(true)
  }

  const showDetails = async (serviceArea: ServiceArea) => {
    setDetails(serviceArea)
    setDetailsOpen(true)
    setDetailsLoading(true)
    try {
      const response = await apiFetchDeduped(`${API_ROUTES.serviceAreas.base}/${encodeURIComponent(serviceArea.id)}`)
      const data: ServiceAreaDetailResponse = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(errorMessage(data, 'Failed to load service area details'))
      setDetails(data.serviceArea || serviceArea)
    } catch (error) {
      toast({
        title: 'Unable to load service area details',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      })
    } finally {
      setDetailsLoading(false)
    }
  }

  const saveServiceArea = async (event: React.FormEvent) => {
    event.preventDefault()
    const pincode = form.pincode.trim()
    if (!pincode) {
      toast({ title: 'Pincode required', description: 'Enter a pincode before saving.', variant: 'destructive' })
      return
    }
    if (!isValidPincode(pincode)) {
      toast({ title: 'Enter a valid pincode', description: 'Pincode must be exactly 6 digits.', variant: 'destructive' })
      return
    }

    setSubmitting(true)
    try {
      const editing = Boolean(form.id)
      const url = editing
        ? `${API_ROUTES.serviceAreas.base}/${encodeURIComponent(form.id!)}`
        : API_ROUTES.serviceAreas.base
      const response = await apiFetch(url, {
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify({ pincode }),
      })
      const data: ServiceAreaMutationResponse = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(errorMessage(data, 'Failed to save service area'))

      toast({ title: editing ? 'Service area updated' : 'Service area created', description: data.message })
      setFormOpen(false)
      setForm(emptyForm)
      await loadServiceAreas()
    } catch (error) {
      toast({
        title: 'Unable to save service area',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const deleteServiceArea = async () => {
    if (!deleteTarget) return
    setSubmitting(true)
    try {
      const response = await apiFetch(`${API_ROUTES.serviceAreas.base}/${encodeURIComponent(deleteTarget.id)}`, { method: 'DELETE' })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(errorMessage(data, 'Failed to delete service area'))

      toast({ title: 'Service area deleted', description: data.message })
      setDeleteOpen(false)
      setDeleteTarget(null)
      const nextPage = total <= (page - 1) * pageSize + 1 && page > 1 ? page - 1 : page
      if (nextPage !== page) setPage(nextPage)
      else await loadServiceAreas()
    } catch (error) {
      toast({
        title: 'Unable to delete service area',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="container mx-auto space-y-6 py-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Service Areas</h1>
          <p className="mt-1 text-sm text-muted-foreground">Manage pincodes that determine delivery serviceability.</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Add service area
        </Button>
      </div>

      <Card>
        <CardHeader className="gap-4 border-b sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>Service areas</CardTitle>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex min-w-0 gap-2 sm:w-auto">
              <div className="relative min-w-0 sm:w-64">
                <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Search pincodes"
                  className="pl-9"
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') submitSearch()
                  }}
                />
              </div>
              <Button type="button" variant="secondary" onClick={submitSearch} disabled={loading}>
                <Search className="mr-2 h-4 w-4" />
                Search
              </Button>
            </div>
            <Select value={sortBy} onValueChange={(value) => { setSortBy(value); setPage(1) }}>
              <SelectTrigger className="w-full sm:w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="createdAt">Newest first</SelectItem>
                <SelectItem value="pincode">Pincode</SelectItem>
                <SelectItem value="updatedAt">Last updated</SelectItem>
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => setOrder((value) => value === 'asc' ? 'desc' : 'asc')}
              aria-label={order === 'asc' ? 'Sort descending' : 'Sort ascending'}
              title={order === 'asc' ? 'Ascending' : 'Descending'}
            >
              <span className="text-xs font-semibold">{order === 'asc' ? 'A–Z' : 'Z–A'}</span>
            </Button>
            <Button type="button" variant="outline" size="icon" onClick={() => void loadServiceAreas()} disabled={loading} aria-label="Refresh service areas">
              <RefreshCw className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pincode</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Last updated</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={5} className="h-52 text-center text-muted-foreground">Loading service areas…</TableCell></TableRow>
              ) : serviceAreas.length ? serviceAreas.map((serviceArea) => (
                <TableRow key={serviceArea.id}>
                  <TableCell>
                    <div className="flex items-center gap-2 font-medium">
                      <span className="flex h-8 w-8 items-center justify-center rounded-md border bg-muted">
                        <MapPin className="h-4 w-4 text-muted-foreground" />
                      </span>
                      {serviceArea.pincode}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={serviceArea.isDeleted ? 'secondary' : 'default'}>
                      {serviceArea.isDeleted ? 'Deleted' : 'Active'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(serviceArea.createdAt)}</TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(serviceArea.updatedAt)}</TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Actions for ${serviceArea.pincode}`}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => void showDetails(serviceArea)}><Eye className="h-4 w-4" /> View</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => openEdit(serviceArea)}><Pencil className="h-4 w-4" /> Edit</DropdownMenuItem>
                        <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => { setDeleteTarget(serviceArea); setDeleteOpen(true) }}><Trash2 className="h-4 w-4" /> Delete</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              )) : (
                <TableRow><TableCell colSpan={5} className="h-52 text-center text-muted-foreground">{search ? 'No service areas match your search.' : 'No service areas have been added yet.'}</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
          {!loading && <TablePagination page={page} totalItems={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} itemLabel="service areas" />}
        </CardContent>
      </Card>

      <Dialog open={formOpen} onOpenChange={(open) => { setFormOpen(open); if (!open) setForm(emptyForm) }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{form.id ? 'Edit service area' : 'Add service area'}</DialogTitle>
            <DialogDescription>Add a 6-digit pincode to mark it as delivery serviceable.</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveServiceArea} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="service-area-pincode">Pincode</Label>
              <Input
                id="service-area-pincode"
                value={form.pincode}
                onChange={(event) => setForm((value) => ({ ...value, pincode: event.target.value.replace(/\D/g, '') }))}
                placeholder="Enter 6-digit pincode"
                inputMode="numeric"
                maxLength={6}
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)} disabled={submitting}>Cancel</Button>
              <Button type="submit" disabled={submitting}>{submitting ? 'Saving…' : form.id ? 'Save changes' : 'Create service area'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Service area details</DialogTitle><DialogDescription>Current service area master record.</DialogDescription></DialogHeader>
          {detailsLoading ? <div className="py-10 text-center text-sm text-muted-foreground">Loading details…</div> : details && (
            <dl className="grid grid-cols-2 gap-x-5 gap-y-4 text-sm">
              <div><dt className="text-muted-foreground">Pincode</dt><dd className="mt-1 font-medium">{details.pincode}</dd></div>
              <div><dt className="text-muted-foreground">Status</dt><dd className="mt-1"><Badge variant={details.isDeleted ? 'secondary' : 'default'}>{details.isDeleted ? 'Deleted' : 'Active'}</Badge></dd></div>
              <div><dt className="text-muted-foreground">Created</dt><dd className="mt-1">{formatDate(details.createdAt)}</dd></div>
              <div><dt className="text-muted-foreground">Last updated</dt><dd className="mt-1">{formatDate(details.updatedAt)}</dd></div>
              <div className="col-span-2">
                <dt className="text-muted-foreground">ID</dt>
                <dd className="mt-1">
                  <Link href={`/service-areas/${encodeURIComponent(details.id)}`} className="font-mono text-xs text-primary underline-offset-4 hover:underline">
                    {details.id}
                  </Link>
                </dd>
              </div>
            </dl>
          )}
          <DialogFooter><Button type="button" variant="outline" onClick={() => setDetailsOpen(false)}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Delete service area?</DialogTitle><DialogDescription>{deleteTarget ? `Pincode “${deleteTarget.pincode}” will no longer be treated as delivery serviceable.` : ''}</DialogDescription></DialogHeader>
          <DialogFooter><Button type="button" variant="outline" onClick={() => setDeleteOpen(false)} disabled={submitting}>Cancel</Button><Button type="button" variant="destructive" onClick={() => void deleteServiceArea()} disabled={submitting}>{submitting ? 'Deleting…' : 'Delete'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
