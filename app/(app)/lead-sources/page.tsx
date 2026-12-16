"use client"

import { useMemo, useState } from "react"
import { Loader2, Plus, RefreshCw, Search, Trash2 } from "lucide-react"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TablePagination } from "@/components/table-pagination"
import { useApi } from "@/hooks/use-api"
import { useToast } from "@/hooks/use-toast"
import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { excludeAdminLeadSources } from "@/lib/lead-source"

type LeadSourceRecord = {
  id: string
  name: string
  slug: string
  type: "SYSTEM" | "CUSTOM"
  isActive: boolean
  createdAt: string
  createdBy?: string | null
  updatedAt?: string | null
  updatedBy?: string | null
  deletedAt?: string | null
  deletedBy?: string | null
}

type LeadSourceListResponse = {
  data?: LeadSourceRecord[]
  pagination?: { page?: number; limit?: number; totalRecords?: number; totalPages?: number }
}

const errorMessage = (value: unknown, fallback: string) => {
  const data = value as { message?: string; error?: string; errors?: Array<{ message?: string }> }
  return data?.message || data?.error || data?.errors?.[0]?.message || fallback
}

export default function LeadSourcesPage() {
  const { toast } = useToast()
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [sort, setSort] = useState<"newest" | "oldest">("newest")
  const [keyword, setKeyword] = useState("")
  const [appliedKeyword, setAppliedKeyword] = useState("")
  const [createOpen, setCreateOpen] = useState(false)
  const [name, setName] = useState("")
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState("")
  const [deleteTarget, setDeleteTarget] = useState<LeadSourceRecord | null>(null)

  const listUrl = useMemo(() => {
    const query = new URLSearchParams({ view: "full", page: String(page), limit: String(limit), sort })
    if (appliedKeyword) query.set("keyword", appliedKeyword)
    return `${API_ROUTES.leadSources.base}?${query.toString()}`
  }, [appliedKeyword, limit, page, sort])
  const dropdownUrl = useMemo(() => {
    const query = new URLSearchParams({ view: "dropdown", page: String(page), limit: String(limit), sort })
    if (appliedKeyword) query.set("keyword", appliedKeyword)
    return `${API_ROUTES.leadSources.base}?${query.toString()}`
  }, [appliedKeyword, limit, page, sort])
  const sourceQuery = useApi<LeadSourceListResponse>(listUrl, { cache: "no-store" })
  const dropdownQuery = useApi<LeadSourceListResponse>(dropdownUrl, { cache: "no-store" }, Boolean(sourceQuery.error))
  const usingDropdownFallback = Boolean(sourceQuery.error && dropdownQuery.data)
  const activeQuery = usingDropdownFallback ? dropdownQuery : sourceQuery
  const sources = excludeAdminLeadSources((activeQuery.data?.data || []).map((source) => usingDropdownFallback ? {
    ...source,
    type: source.slug === "admin" ? "SYSTEM" as const : "CUSTOM" as const,
    isActive: true,
    createdAt: source.createdAt || "",
  } : source))
  const pagination = activeQuery.data?.pagination
  const loading = sourceQuery.loading || (Boolean(sourceQuery.error) && dropdownQuery.loading)
  const loadError = sourceQuery.error && dropdownQuery.error ? sourceQuery.error : null

  const refetchSources = () => {
    sourceQuery.refetch()
    if (sourceQuery.error) dropdownQuery.refetch()
  }

  const applySearch = () => { setAppliedKeyword(keyword.trim()); setPage(1) }

  const createSource = async () => {
    const nextName = name.trim()
    if (!nextName) {
      toast({ title: "Source name required", description: "Enter a name for the source.", variant: "destructive" })
      return
    }
    setSaving(true)
    try {
      const response = await apiFetch(API_ROUTES.leadSources.base, { method: "POST", body: JSON.stringify({ name: nextName }) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(errorMessage(data, "Unable to create source."))
      setCreateOpen(false)
      setName("")
      setPage(1)
      toast({ title: "Source created", description: data?.message || `${nextName} is ready to use.` })
      refetchSources()
    } catch (cause) {
      toast({ title: "Unable to create source", description: cause instanceof Error ? cause.message : "Please try again.", variant: "destructive" })
    } finally { setSaving(false) }
  }

  const updateStatus = async (source: LeadSourceRecord, isActive: boolean) => {
    if (source.type === "SYSTEM") return
    setBusyId(source.id)
    try {
      const response = await apiFetch(API_ROUTES.leadSources.status(source.id), { method: "PATCH", body: JSON.stringify({ isActive }) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(errorMessage(data, "Unable to update source."))
      toast({ title: isActive ? "Source activated" : "Source deactivated", description: data?.message || `${source.name} was updated.` })
      refetchSources()
    } catch (cause) {
      toast({ title: "Unable to update source", description: cause instanceof Error ? cause.message : "Please try again.", variant: "destructive" })
    } finally { setBusyId("") }
  }

  const deleteSource = async () => {
    if (!deleteTarget) return
    setBusyId(deleteTarget.id)
    try {
      const response = await apiFetch(API_ROUTES.leadSources.byId(deleteTarget.id), { method: "DELETE" })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(errorMessage(data, "Unable to delete source."))
      toast({ title: "Source deleted", description: data?.message || `${deleteTarget.name} was removed.` })
      setDeleteTarget(null)
      refetchSources()
    } catch (cause) {
      toast({ title: "Unable to delete source", description: cause instanceof Error ? cause.message : "Please try again.", variant: "destructive" })
    } finally { setBusyId("") }
  }

  return <div className="space-y-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"><div><h1 className="text-3xl font-bold tracking-tight">Lead Sources</h1><p className="mt-1 text-muted-foreground">Manage the sources that generate POS and in-store orders.</p></div><Button onClick={() => setCreateOpen(true)}><Plus className="mr-2 h-4 w-4" />Create Source</Button></div>

    <Card>
      <CardHeader><CardTitle>Source catalog</CardTitle><CardDescription>Only active sources appear during checkout.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="flex min-w-0 flex-1 gap-2"><Input value={keyword} onChange={(event) => setKeyword(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") applySearch() }} maxLength={100} placeholder="Search sources" /><Button variant="outline" onClick={applySearch}><Search className="mr-2 h-4 w-4" />Search</Button></div>
          <Select value={sort} onValueChange={(value) => { setSort(value as "newest" | "oldest"); setPage(1) }}><SelectTrigger className="sm:w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="newest">Newest first</SelectItem><SelectItem value="oldest">Oldest first</SelectItem></SelectContent></Select>
          <Button variant="outline" size="icon" onClick={refetchSources} disabled={loading} aria-label="Refresh sources"><RefreshCw className="h-4 w-4" /></Button>
        </div>

        {usingDropdownFallback && <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Management details are temporarily unavailable. Showing active checkout sources in read-only mode.</div>}

        {loading ? <div className="flex min-h-52 items-center justify-center text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin" />Loading sources...</div>
          : loadError ? <div className="flex min-h-52 flex-col items-center justify-center gap-3 text-center"><p className="text-sm text-destructive">{loadError}</p><Button variant="outline" onClick={refetchSources}>Try again</Button></div>
          : sources.length === 0 ? <div className="flex min-h-52 items-center justify-center text-sm text-muted-foreground">No sources found.</div>
          : <div className="overflow-x-auto rounded-lg border"><Table><TableHeader><TableRow><TableHead>Source name</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader><TableBody>{sources.map((source) => {
            const immutable = source.type === "SYSTEM" || usingDropdownFallback
            const busy = busyId === source.id
            return <TableRow key={source.id}><TableCell><p className="font-medium capitalize">{source.name}</p></TableCell><TableCell><div className="flex items-center justify-end gap-3">{usingDropdownFallback ? <span className="text-xs text-muted-foreground">Read only</span> : <><div className="flex items-center gap-2"><Switch checked={source.isActive} disabled={immutable || busy} onCheckedChange={(checked) => void updateStatus(source, checked)} aria-label={`${source.isActive ? "Deactivate" : "Activate"} ${source.name}`} /><span className="text-xs text-muted-foreground">{source.isActive ? "Active" : "Inactive"}</span></div>{source.type === "SYSTEM" ? <span className="text-xs text-muted-foreground">Protected</span> : <Button variant="ghost" size="icon" className="text-destructive" disabled={busy} onClick={() => setDeleteTarget(source)} aria-label={`Delete ${source.name}`}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}</Button>}</>}</div></TableCell></TableRow>
          })}</TableBody></Table></div>}
      </CardContent>
      <TablePagination page={pagination?.page || page} totalItems={pagination?.totalRecords || 0} pageSize={pagination?.limit || limit} onPageChange={setPage} onPageSizeChange={(value) => { setLimit(value); setPage(1) }} itemLabel="sources" />
    </Card>

    <Dialog open={createOpen} onOpenChange={(open) => !saving && setCreateOpen(open)}><DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Create Source</DialogTitle><DialogDescription>Add a source such as Google Ads, Instagram, Walk-in, or Customer Referral.</DialogDescription></DialogHeader><div className="space-y-2"><Label htmlFor="source-name">Source name *</Label><Input id="source-name" value={name} maxLength={100} autoFocus disabled={saving} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void createSource() }} placeholder="e.g. Instagram" /><p className="text-xs text-muted-foreground">Maximum 100 characters.</p></div><DialogFooter><Button variant="outline" onClick={() => setCreateOpen(false)} disabled={saving}>Cancel</Button><Button onClick={() => void createSource()} disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Create source</Button></DialogFooter></DialogContent></Dialog>

    <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && !busyId && setDeleteTarget(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete source?</AlertDialogTitle><AlertDialogDescription>{deleteTarget ? `${deleteTarget.name} will stop appearing during checkout. Existing order attribution will be preserved.` : ""}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={Boolean(busyId)}>Cancel</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={Boolean(busyId)} onClick={(event) => { event.preventDefault(); void deleteSource() }}>{busyId && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Delete source</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>
}
