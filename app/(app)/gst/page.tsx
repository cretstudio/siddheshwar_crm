'use client'

import { useCallback, useEffect, useState } from 'react'
import { Eye, MoreHorizontal, Pencil, Plus, RefreshCw, Search, Trash2 } from 'lucide-react'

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

type Gst = {
  id: string
  name: string
  gstPercentage: number
  createdAt?: string | null
  updatedAt?: string | null
  deletedAt?: string | null
  isDeleted?: boolean
}

type GstListResponse = {
  message?: string
  gsts?: Gst[]
  total?: number | string
  pages?: number | string
  currentPage?: number | string
  itemPerPage?: number | string
}

type GstDetailsResponse = {
  message?: string
  gst?: Gst
}

type GstForm = {
  id?: string
  name: string
  gstPercentage: string
}

const emptyForm: GstForm = { name: '', gstPercentage: '' }

const errorMessage = (data: any, fallback: string) =>
  data?.message || data?.error || data?.errors?.[0]?.message || fallback

const formatDate = (value?: string | null) => {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : formatDisplayDate(date, 'N/A')
}

export default function GstPage() {
  const { toast } = useToast()
  const [gsts, setGsts] = useState<Gst[]>([])
  const route = '/gst'
  const [search, setSearch] = useFilterPrefs(route, 'search', '')
  const [searchInput, setSearchInput] = useFilterPrefs(route, 'searchInput', '')
  const [page, setPage] = useFilterPrefs(route, 'page', 1)
  const [pageSize, setPageSize] = useFilterPrefs(route, 'pageSize', 10)
  const [sortBy, setSortBy] = useFilterPrefs(route, 'sortBy', 'createdAt')
  const [order, setOrder] = useFilterPrefs(route, 'order', 'desc' as 'asc' | 'desc')
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState<GstForm>(emptyForm)
  const [formOpen, setFormOpen] = useState(false)
  const [details, setDetails] = useState<Gst | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Gst | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [detailsLoading, setDetailsLoading] = useState(false)

  const loadGsts = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page),
        itemPerPage: String(pageSize),
        sortBy,
        order,
      })
      if (search.trim()) params.set('search', search.trim())

      const response = await apiFetchDeduped(`${API_ROUTES.gst.base}?${params.toString()}`)
      const data: GstListResponse = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(errorMessage(data, 'Failed to load GST rates'))

      const rows = Array.isArray(data.gsts) ? data.gsts : []
      setGsts(rows)
      setTotal(Number(data.total) || rows.length)
      setTotalPages(Math.max(1, Number(data.pages) || 1))
    } catch (error) {
      setGsts([])
      setTotal(0)
      setTotalPages(1)
      toast({
        title: 'Unable to load GST rates',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [order, page, pageSize, search, sortBy, toast])

  useEffect(() => {
    const timer = window.setTimeout(() => void loadGsts(), 300)
    return () => window.clearTimeout(timer)
  }, [loadGsts])

  const openCreate = () => {
    setForm(emptyForm)
    setFormOpen(true)
  }

  const submitSearch = () => {
    const nextSearch = searchInput.trim()
    if (nextSearch === search && page === 1) {
      void loadGsts()
      return
    }
    setSearch(nextSearch)
    setPage(1)
  }

  const openEdit = (gst: Gst) => {
    setForm({ id: gst.id, name: gst.name, gstPercentage: String(gst.gstPercentage) })
    setFormOpen(true)
  }

  const showDetails = async (gst: Gst) => {
    setDetails(gst)
    setDetailsOpen(true)
    setDetailsLoading(true)
    try {
      const response = await apiFetchDeduped(`${API_ROUTES.gst.base}/${encodeURIComponent(gst.id)}`)
      const data: GstDetailsResponse = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(errorMessage(data, 'Failed to load GST details'))
      setDetails(data.gst || gst)
    } catch (error) {
      toast({
        title: 'Unable to load GST details',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      })
    } finally {
      setDetailsLoading(false)
    }
  }

  const saveGst = async (event: React.FormEvent) => {
    event.preventDefault()
    const name = form.name.trim()
    const gstPercentage = Number(form.gstPercentage)
    if (!name) {
      toast({ title: 'GST name required', description: 'Enter a name before saving.', variant: 'destructive' })
      return
    }
    if (!Number.isFinite(gstPercentage) || gstPercentage < 0 || gstPercentage > 100) {
      toast({ title: 'Enter a valid rate', description: 'GST percentage must be between 0 and 100.', variant: 'destructive' })
      return
    }

    setSubmitting(true)
    try {
      const editing = Boolean(form.id)
      const response = await apiFetch(
        editing ? `${API_ROUTES.gst.base}/${encodeURIComponent(form.id!)}` : API_ROUTES.gst.base,
        { method: editing ? 'PATCH' : 'POST', body: JSON.stringify({ name, gstPercentage }) },
      )
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(errorMessage(data, 'Failed to save GST rate'))

      toast({ title: editing ? 'GST rate updated' : 'GST rate created', description: data.message })
      setFormOpen(false)
      setForm(emptyForm)
      await loadGsts()
    } catch (error) {
      toast({
        title: 'Unable to save GST rate',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const deleteGst = async () => {
    if (!deleteTarget) return
    setSubmitting(true)
    try {
      const response = await apiFetch(`${API_ROUTES.gst.base}/${encodeURIComponent(deleteTarget.id)}`, { method: 'DELETE' })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(errorMessage(data, 'Failed to delete GST rate'))

      toast({ title: 'GST rate deleted', description: data.message })
      setDeleteOpen(false)
      setDeleteTarget(null)
      const nextPage = total <= (page - 1) * pageSize + 1 && page > 1 ? page - 1 : page
      if (nextPage !== page) setPage(nextPage)
      else await loadGsts()
    } catch (error) {
      toast({
        title: 'Unable to delete GST rate',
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
          <h1 className="text-2xl font-bold tracking-tight">GST</h1>
          <p className="mt-1 text-sm text-muted-foreground">Manage GST rates used for product tax mapping.</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Add GST rate
        </Button>
      </div>

      <Card>
        <CardHeader className="gap-4 border-b sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>GST rates</CardTitle>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex min-w-0 gap-2 sm:w-auto">
              <div className="relative min-w-0 sm:w-64">
                <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Search GST rates"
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
                <SelectItem value="name">Name</SelectItem>
                <SelectItem value="gstPercentage">GST rate</SelectItem>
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
            <Button type="button" variant="outline" size="icon" onClick={() => void loadGsts()} disabled={loading} aria-label="Refresh GST rates">
              <RefreshCw className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>GST name</TableHead>
                <TableHead>Tax rate</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Last updated</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={5} className="h-52 text-center text-muted-foreground">Loading GST rates…</TableCell></TableRow>
              ) : gsts.length ? gsts.map((gst) => (
                <TableRow key={gst.id}>
                  <TableCell className="font-medium">{gst.name}</TableCell>
                  <TableCell><Badge variant="outline">{Number(gst.gstPercentage)}%</Badge></TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(gst.createdAt)}</TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(gst.updatedAt)}</TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Actions for ${gst.name}`}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => void showDetails(gst)}><Eye className="h-4 w-4" /> View</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => openEdit(gst)}><Pencil className="h-4 w-4" /> Edit</DropdownMenuItem>
                        <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => { setDeleteTarget(gst); setDeleteOpen(true) }}><Trash2 className="h-4 w-4" /> Delete</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              )) : (
                <TableRow><TableCell colSpan={5} className="h-52 text-center text-muted-foreground">{search ? 'No GST rates match your search.' : 'No GST rates have been added yet.'}</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
          {!loading && <TablePagination page={page} totalItems={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} itemLabel="GST rates" />}
        </CardContent>
      </Card>

      <Dialog open={formOpen} onOpenChange={(open) => { setFormOpen(open); if (!open) setForm(emptyForm) }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{form.id ? 'Edit GST rate' : 'Add GST rate'}</DialogTitle>
            <DialogDescription>Set the name and percentage used when assigning product taxes.</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveGst} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="gst-name">GST name</Label>
              <Input id="gst-name" value={form.name} onChange={(event) => setForm((value) => ({ ...value, name: event.target.value }))} placeholder="For example, Standard GST" autoFocus />
            </div>
            <div className="space-y-2">
              <Label htmlFor="gst-rate">GST percentage</Label>
              <div className="relative"><Input id="gst-rate" type="number" min="0" max="100" step="0.01" value={form.gstPercentage} onChange={(event) => setForm((value) => ({ ...value, gstPercentage: event.target.value }))} placeholder="18" className="pr-8" /><span className="pointer-events-none absolute right-3 top-2.5 text-sm text-muted-foreground">%</span></div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)} disabled={submitting}>Cancel</Button>
              <Button type="submit" disabled={submitting}>{submitting ? 'Saving…' : form.id ? 'Save changes' : 'Create GST rate'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>GST details</DialogTitle><DialogDescription>Current GST master record.</DialogDescription></DialogHeader>
          {detailsLoading ? <div className="py-10 text-center text-sm text-muted-foreground">Loading details…</div> : details && <dl className="grid grid-cols-2 gap-x-5 gap-y-4 text-sm"><div><dt className="text-muted-foreground">Name</dt><dd className="mt-1 font-medium">{details.name}</dd></div><div><dt className="text-muted-foreground">Tax rate</dt><dd className="mt-1 font-medium">{details.gstPercentage}%</dd></div><div><dt className="text-muted-foreground">Created</dt><dd className="mt-1">{formatDate(details.createdAt)}</dd></div><div><dt className="text-muted-foreground">Last updated</dt><dd className="mt-1">{formatDate(details.updatedAt)}</dd></div></dl>}
          <DialogFooter><Button type="button" variant="outline" onClick={() => setDetailsOpen(false)}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Delete GST rate?</DialogTitle><DialogDescription>{deleteTarget ? `“${deleteTarget.name}” will no longer be available for product tax mapping.` : ''}</DialogDescription></DialogHeader>
          <DialogFooter><Button type="button" variant="outline" onClick={() => setDeleteOpen(false)} disabled={submitting}>Cancel</Button><Button type="button" variant="destructive" onClick={() => void deleteGst()} disabled={submitting}>{submitting ? 'Deleting…' : 'Delete'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
