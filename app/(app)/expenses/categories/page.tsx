"use client"

import { FormEvent, useMemo, useState } from "react"
import { Loader2, Pencil, Plus, RefreshCw, Search, Trash2 } from "lucide-react"
import Link from "next/link"

import { IstTimestamp } from "@/components/ist-timestamp"
import { TablePagination } from "@/components/table-pagination"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { useApi } from "@/hooks/use-api"
import { useAuth } from "@/hooks/use-auth"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
import { useToast } from "@/hooks/use-toast"
import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { buildTransactionCategoriesQuery, formatExpenseMoney, type ExpenseCategoryStatusFilter, type ExpenseSort } from "@/lib/expenses"
import { getAuthAccessElements } from "@/lib/navigation"
import { isSuperAdminUser } from "@/lib/store/auth-slice"

type ExpenseCategory = {
  id: string
  name: string
  description?: string | null
  isActive: boolean
  totalExpenseAmount?: string | number | null
  createdAt?: string
  updatedAt?: string | null
}
type CategoryResponse = {
  data?: ExpenseCategory[]
  totalExpenseAmount?: string | number | null
  pagination?: { page?: number; limit?: number; total?: number; totalRecords?: number }
  message?: string
  error?: string
}

const apiError = (data: { message?: string; error?: string }, fallback: string) => data.message || data.error || fallback

export default function ExpenseCategoriesPage() {
  const { user } = useAuth()
  const { toast } = useToast()
  const route = "/expenses/categories"
  const [page, setPage] = useFilterPrefs(route, "page", 1)
  const [limit, setLimit] = useFilterPrefs(route, "pageSize", 10)
  const [sort, setSort] = useFilterPrefs<ExpenseSort>(route, "sort", "newest")
  const [status, setStatus] = useFilterPrefs<ExpenseCategoryStatusFilter>(route, "status", "all")
  const [keyword, setKeyword] = useState("")
  const [appliedKeyword, setAppliedKeyword] = useState("")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<ExpenseCategory | null>(null)
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState("")
  const [deleteTarget, setDeleteTarget] = useState<ExpenseCategory | null>(null)

  const access = useMemo(() => getAuthAccessElements(user), [user])
  const hasExpenseModule = isSuperAdminUser(user) || access.has("expenses")
  const hasPermission = (permission: string) => hasExpenseModule || access.has(permission)
  const canCreate = hasPermission("expense-category-create")
  const canUpdate = hasPermission("expense-category-update")
  const canDelete = hasPermission("expense-category-delete")

  const listUrl = useMemo(() => `${API_ROUTES.transactionCategories.base}?${buildTransactionCategoriesQuery({ mode: "full", page, limit, sort, search: appliedKeyword }).toString()}`, [appliedKeyword, limit, page, sort])
  const query = useApi<CategoryResponse>(listUrl, { cache: "no-store" })
  const totalUrl = `${API_ROUTES.transactionCategories.base}?${buildTransactionCategoriesQuery({
    mode: "full", page: 1, limit, sort, search: appliedKeyword,
  })}`
  const totalQuery = useApi<CategoryResponse>(totalUrl, { cache: "no-store" })
  const totalExpenseAmount = totalQuery.loading || totalQuery.error ? null : totalQuery.data?.totalExpenseAmount
  const rows = Array.isArray(query.data?.data) ? query.data.data : []
  const categories = status === "all" ? rows : rows.filter((category) => category.isActive === (status === "active"))
  const pagination = query.data?.pagination
  const refreshCategories = () => {
    query.refetch()
    totalQuery.refetch()
  }

  const openCreate = () => { setEditing(null); setName(""); setDescription(""); setDialogOpen(true) }
  const openEdit = (category: ExpenseCategory) => { setEditing(category); setName(category.name); setDescription(category.description || ""); setDialogOpen(true) }

  const saveCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const normalizedName = name.trim()
    if (!normalizedName) {
      toast({ title: "Category name required", description: "Enter a name for this expense category.", variant: "destructive" })
      return
    }
    setSaving(true)
    try {
      const response = await apiFetch(editing ? API_ROUTES.transactionCategories.byId(editing.id) : API_ROUTES.transactionCategories.base, {
        method: editing ? "PATCH" : "POST",
        body: JSON.stringify(editing
          ? { name: normalizedName, description: description.trim() || null }
          : { name: normalizedName, description: description.trim() || null }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(apiError(data, `Unable to ${editing ? "update" : "create"} category.`))
      setDialogOpen(false)
      toast({ title: editing ? "Category updated" : "Category created", description: data.message || `${normalizedName} is ready to use.` })
      refreshCategories()
    } catch (cause) {
      toast({ title: editing ? "Unable to update category" : "Unable to create category", description: cause instanceof Error ? cause.message : "Please try again.", variant: "destructive" })
    } finally { setSaving(false) }
  }

  const updateStatus = async (category: ExpenseCategory, isActive: boolean) => {
    setBusyId(category.id)
    try {
      const response = await apiFetch(API_ROUTES.transactionCategories.byId(category.id), { method: "PATCH", body: JSON.stringify({ isActive }) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(apiError(data, "Unable to update category status."))
      toast({ title: isActive ? "Category activated" : "Category deactivated", description: data.message || `${category.name} was updated.` })
      refreshCategories()
    } catch (cause) {
      toast({ title: "Unable to update category", description: cause instanceof Error ? cause.message : "Please try again.", variant: "destructive" })
    } finally { setBusyId("") }
  }

  const deleteCategory = async () => {
    if (!deleteTarget) return
    setBusyId(deleteTarget.id)
    try {
      const response = await apiFetch(API_ROUTES.transactionCategories.byId(deleteTarget.id), { method: "DELETE" })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(apiError(data, "Unable to delete category."))
      toast({ title: "Category deleted", description: data.message || `${deleteTarget.name} was removed from new expenses.` })
      setDeleteTarget(null)
      refreshCategories()
    } catch (cause) {
      toast({ title: "Unable to delete category", description: cause instanceof Error ? cause.message : "Please try again.", variant: "destructive" })
    } finally { setBusyId("") }
  }

  return <div className="space-y-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"><div><h1 className="text-3xl font-bold tracking-tight">Expense Categories</h1><p className="mt-1 text-muted-foreground">Manage the categories available when recording expenses.</p></div>{canCreate && <Button onClick={openCreate}><Plus className="mr-2 h-4 w-4" />Create Category</Button>}</div>

    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Category catalog</CardTitle>
            <CardDescription>Inactive categories remain visible here but cannot be used for new expenses.</CardDescription>
          </div>
          {totalExpenseAmount != null && (
            <div className="sm:text-right">
              <p className="text-sm text-muted-foreground">Total Expense{status !== "all" ? " (all statuses)" : ""}</p>
              <p className="text-lg font-semibold tabular-nums">{formatExpenseMoney(totalExpenseAmount)}</p>
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row">
        <div className="flex min-w-0 flex-1 gap-2"><Input value={keyword} maxLength={100} onChange={(event) => setKeyword(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { setAppliedKeyword(keyword.trim()); setPage(1) } }} placeholder="Search categories" /><Button variant="outline" onClick={() => { setAppliedKeyword(keyword.trim()); setPage(1) }}><Search className="mr-2 h-4 w-4" />Search</Button></div>
        <Select value={status} onValueChange={(value) => { setStatus(value as ExpenseCategoryStatusFilter); setPage(1) }}><SelectTrigger className="lg:w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem><SelectItem value="active">Active</SelectItem><SelectItem value="inactive">Inactive</SelectItem></SelectContent></Select>
        <Select value={sort} onValueChange={(value) => { setSort(value as ExpenseSort); setPage(1) }}><SelectTrigger className="lg:w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="newest">Newest first</SelectItem><SelectItem value="oldest">Oldest first</SelectItem></SelectContent></Select>
        <Button variant="outline" size="icon" onClick={refreshCategories} disabled={query.loading} aria-label="Refresh categories"><RefreshCw className="h-4 w-4" /></Button>
      </div>

      {query.loading ? <div className="flex min-h-52 items-center justify-center text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin" />Loading categories...</div>
        : query.error ? <div className="flex min-h-52 flex-col items-center justify-center gap-3 text-center"><p className="text-sm text-destructive">{query.error}</p><Button variant="outline" onClick={refreshCategories}>Try again</Button></div>
        : categories.length === 0 ? <div className="flex min-h-52 items-center justify-center text-sm text-muted-foreground">No expense categories found.</div>
        : <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-left">Category name</TableHead>
                  <TableHead className="text-center">Description</TableHead>
                  <TableHead className="text-center">Total Expense</TableHead>
                  <TableHead className="whitespace-nowrap text-center">Created At</TableHead>
                  <TableHead className="whitespace-nowrap text-center">Last Updated At</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {categories.map((category) => {
                  const busy = busyId === category.id
                  return (
                    <TableRow key={category.id} className={!category.isActive ? "bg-muted/50 text-muted-foreground" : undefined}>
                      <TableCell className="text-left font-medium">
                        <Link
                          href={{ pathname: "/expenses", query: { transactionCategoryId: category.id } }}
                          className="text-primary hover:text-primary/80"
                        >
                          {category.name}
                        </Link>
                      </TableCell>
                      <TableCell className="min-w-36 max-w-xs whitespace-pre-wrap break-words text-center">
                        {category.description?.trim() || "-"}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-center tabular-nums">
                        {formatExpenseMoney(category.totalExpenseAmount ?? undefined)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-center"><IstTimestamp value={category.createdAt} /></TableCell>
                      <TableCell className="whitespace-nowrap text-center"><IstTimestamp value={category.updatedAt} /></TableCell>
                      <TableCell>
                        <div className="flex items-center justify-center gap-2">
                          <Switch
                            checked={category.isActive}
                            disabled={!canUpdate || busy}
                            onCheckedChange={(checked) => void updateStatus(category, checked)}
                            aria-label={`${category.isActive ? "Deactivate" : "Activate"} ${category.name}`}
                          />
                          <span className="text-xs">{category.isActive ? "Active" : "Inactive"}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          {canUpdate && <Button variant="ghost" size="icon" onClick={() => openEdit(category)} disabled={busy} aria-label={`Edit ${category.name}`}><Pencil className="h-4 w-4" /></Button>}
                          {canDelete && <Button variant="ghost" size="icon" className="text-destructive" onClick={() => setDeleteTarget(category)} disabled={busy} aria-label={`Delete ${category.name}`}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}</Button>}
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>}
    </CardContent><TablePagination page={pagination?.page || page} totalItems={Number(pagination?.totalRecords ?? pagination?.total ?? 0)} pageSize={pagination?.limit || limit} onPageChange={setPage} onPageSizeChange={(value) => { setLimit(value); setPage(1) }} itemLabel="categories" /></Card>

    <Dialog open={dialogOpen} onOpenChange={(open) => !saving && setDialogOpen(open)}><DialogContent className="sm:max-w-md"><form onSubmit={saveCategory}><DialogHeader><DialogTitle>{editing ? "Edit Category" : "Create Category"}</DialogTitle><DialogDescription>{editing ? "Update the category without changing historical expenses." : "Add an expense category for future transactions."}</DialogDescription></DialogHeader><div className="space-y-4 py-5"><div className="space-y-2"><Label htmlFor="expense-category-name">Category name *</Label><Input id="expense-category-name" autoFocus maxLength={100} value={name} onChange={(event) => setName(event.target.value)} disabled={saving} placeholder="e.g. Travel" /></div><div className="space-y-2"><Label htmlFor="expense-category-description">Description</Label><Textarea id="expense-category-description" value={description} onChange={(event) => setDescription(event.target.value)} disabled={saving} placeholder="Optional category description" /></div></div><DialogFooter><Button type="button" variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{editing ? "Save changes" : "Create category"}</Button></DialogFooter></form></DialogContent></Dialog>

    <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && !busyId && setDeleteTarget(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete category?</AlertDialogTitle><AlertDialogDescription>{deleteTarget ? `${deleteTarget.name} will no longer be available for new expenses. Historical expenses must remain unchanged.` : ""}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={Boolean(busyId)}>Cancel</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={Boolean(busyId)} onClick={(event) => { event.preventDefault(); void deleteCategory() }}>{busyId && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Delete category</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>
}
