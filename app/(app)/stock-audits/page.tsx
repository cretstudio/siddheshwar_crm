"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ClipboardCheck, Eye, Loader2, Pencil, Play, Plus, Search } from "lucide-react"

import { auditStatusClassName, normalizeApiAudit, PaginatedStockAudits, statusLabel } from "./audit-data"
import { TablePagination } from "@/components/table-pagination"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { apiCall, useApi } from "@/hooks/use-api"
import { useToast } from "@/hooks/use-toast"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
import { API_ROUTES } from "@/lib/api-routes"
import { formatDisplayDate } from "@/lib/date"

const formatDate = (value?: string | null) => formatDisplayDate(value, "-")

const defaultAuditPageSize = 10

type ListAudit = ReturnType<typeof normalizeApiAudit>

const pluralize = (count: number, singular: string, plural = `${singular}s`) => `${count} ${count === 1 ? singular : plural}`

const getAuditUnitTotals = (audit: ListAudit) => ({
  total: audit.totalExpectedQuantity || audit.items.reduce((sum, item) => sum + item.systemStock, 0),
  scanned: audit.totalScannedQuantity || audit.items.reduce((sum, item) => sum + item.scannedStock, 0),
})

const getAuditVariance = (audit: ListAudit) => {
  if (audit.status === "IN_PROGRESS") return "\u2014"
  const { total, scanned } = getAuditUnitTotals(audit)
  const variance = scanned - total
  return variance > 0 ? `+${variance}` : String(variance)
}

const getAuditVarianceClassName = (value: string) => {
  if (value === "\u2014") return "text-muted-foreground"
  const numeric = Number(value)
  if (numeric < 0) return "text-red-600"
  if (numeric > 0) return "text-orange-600"
  return "text-emerald-600"
}

const getScopeSummary = (audit: ListAudit) => {
  if (audit.scope === "ALL") return "All Products"
  const categoryCount = audit.scopeCategoryCount ?? (audit.categoryNames?.length || audit.categoryIds?.length || 0)
  const subcategoryCount = audit.scopeSubCategoryCount ?? (audit.subCategoryNames?.length || audit.subCategoryIds?.length || 0)
  if (categoryCount && subcategoryCount) return `${pluralize(categoryCount, "Category")} • ${pluralize(subcategoryCount, "Subcategory", "Subcategories")}`
  if (categoryCount) return pluralize(categoryCount, "Category")
  if (subcategoryCount) return pluralize(subcategoryCount, "Subcategory", "Subcategories")
  return "-"
}

const getScopeDetails = (audit: ListAudit) => {
  const categories = audit.categoryNames?.length ? audit.categoryNames : []
  const subcategories = audit.subCategoryNames?.length ? audit.subCategoryNames : []
  return { categories, subcategories }
}

export default function StockAuditListPage() {
  const router = useRouter()
  const { toast } = useToast()
  const route = "/stock-audits"
  const [searchInput, setSearchInput] = useFilterPrefs(route, "searchInput", "")
  const [search, setSearch] = useFilterPrefs(route, "search", "")
  const [statusFilter, setStatusFilter] = useFilterPrefs(route, "statusFilter", "ALL")
  const [page, setPage] = useFilterPrefs(route, "page", 1)
  const [pageSize, setPageSize] = useFilterPrefs(route, "pageSize", defaultAuditPageSize)
  const [startingAuditId, setStartingAuditId] = useState("")

  const query = new URLSearchParams({ page: String(page), itemPerPage: String(pageSize) })
  if (search.trim()) query.set("search", search.trim())
  if (statusFilter !== "ALL") query.set("status", statusFilter)
  const { data, loading: isLoading, refetch } = useApi<PaginatedStockAudits>(`${API_ROUTES.stockAudits.base}?${query.toString()}`)
  const audits = useMemo(() => (data?.data || []).map(normalizeApiAudit), [data])

  const totalPages = Math.max(1, data?.pages || 1)
  const paginatedAudits = audits

  const applySearch = () => {
    const nextSearch = searchInput.trim()
    setPage(1)
    if (nextSearch === search) {
      refetch()
      return
    }
    setSearch(nextSearch)
  }

  const startDraftAudit = async (auditId: string) => {
    setStartingAuditId(auditId)
    const { error } = await apiCall(`${API_ROUTES.stockAudits.base}/${encodeURIComponent(auditId)}/start`, { method: "POST" })
    setStartingAuditId("")
    if (error) {
      toast({ title: "Unable to start audit", description: error, variant: "destructive" })
      return
    }
    toast({ title: "Audit started", description: "Stock snapshots are ready for scanning." })
    router.push(`/stock-audits/${encodeURIComponent(auditId)}/scan`)
  }

  useEffect(() => {
    setPage(1)
  }, [pageSize, search, statusFilter])

  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  const stats = useMemo(
    () => ({
      total: Number(data?.totalAudits ?? data?.total ?? audits.length),
      inProgress: Number(data?.inProgressCount ?? data?.statusCounts?.IN_PROGRESS ?? audits.filter((audit) => audit.status === "IN_PROGRESS").length),
      completed: Number(data?.completedCount ?? data?.statusCounts?.COMPLETED ?? audits.filter((audit) => audit.status === "COMPLETED").length),
    }),
    [audits, data]
  )

  if (isLoading) {
    return (
      <div className="flex min-h-[420px] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Stock Audits</h1>
        <Button asChild>
          <Link href="/stock-audits/new">
            <Plus className="h-4 w-4" />
            Start New Audit
          </Link>
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[
          ["Total Audits", stats.total],
          ["In Progress", stats.inProgress],
          ["Completed", stats.completed],
        ].map(([label, value]) => (
          <Card key={label} className="rounded-xl border-slate-200 shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{label}</CardTitle>
              <ClipboardCheck className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="rounded-xl border-slate-200 shadow-sm">
        <CardContent className="grid gap-3 pt-6 lg:grid-cols-[minmax(0,1fr)_auto_180px]">
          <form
            className="contents"
            onSubmit={(event) => {
              event.preventDefault()
              applySearch()
            }}
          >
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} className="pl-9" placeholder="Search audits" />
          </div>
          <Button type="submit">Search</Button>
          <Select value={statusFilter} onValueChange={(value) => { setPage(1); setStatusFilter(value) }}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Status</SelectItem>
              <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
              <SelectItem value="COMPLETED">Completed</SelectItem>
              <SelectItem value="CANCELLED">Cancelled</SelectItem>
            </SelectContent>
          </Select>
          </form>
        </CardContent>
      </Card>

      <Card className="overflow-hidden rounded-xl border-slate-200 shadow-sm">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Audit</TableHead>
                <TableHead>Audit Date</TableHead>
                <TableHead>Scope</TableHead>
                <TableHead>Products</TableHead>
                <TableHead><div className="flex items-center gap-2"><span>Progress</span><span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium normal-case tracking-normal text-slate-500">Units</span></div></TableHead>
                <TableHead>Difference</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-center">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {audits.length > 0 ? (
                paginatedAudits.map((audit) => {
                  const unitTotals = getAuditUnitTotals(audit)
                  const variance = getAuditVariance(audit)
                  return (
                    <TableRow key={audit.id}>
                      <TableCell>
                        <p className="font-medium">{audit.auditName}</p>
                        <p className="text-xs text-muted-foreground">{audit.auditCode}</p>
                      </TableCell>
                      <TableCell>{formatDate(audit.createdAt)}</TableCell>
                      <TableCell><ScopeCell audit={audit} /></TableCell>
                      <TableCell>{audit.totalProductCount ?? audit.totalItems ?? audit.items.length}</TableCell>
                      <TableCell>{unitTotals.scanned} / {unitTotals.total}</TableCell>
                      <TableCell className={`font-medium ${getAuditVarianceClassName(variance)}`}>{variance}</TableCell>
                      <TableCell>
                        <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${auditStatusClassName(audit.status)}`}>
                          {statusLabel(audit.status)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-center gap-1">
                          <Button asChild size="icon" variant="ghost" aria-label="View audit">
                            <Link href={`/stock-audits/${audit.id}`}>
                              <Eye className="h-4 w-4" />
                            </Link>
                          </Button>
                          {audit.status === "IN_PROGRESS" ? (
                            <Button asChild size="sm" variant="outline">
                              <Link href={`/stock-audits/${audit.id}/scan`}>
                                <Play className="h-4 w-4" />
                                Continue
                              </Link>
                            </Button>
                          ) : audit.status === "DRAFT" ? (
                            <>
                              <Button asChild size="icon" variant="ghost" aria-label="Edit draft audit">
                                <Link href={`/stock-audits/${audit.id}/scan`}><Pencil className="h-4 w-4" /></Link>
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => void startDraftAudit(audit.id)} disabled={startingAuditId === audit.id}>
                                {startingAuditId === audit.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                                Start
                              </Button>
                            </>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={8} className="py-14 text-center text-muted-foreground">
                    No stock audits found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        {audits.length > 0 && (
          <TablePagination page={page} totalItems={data?.total || audits.length} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} itemLabel="audits" />
        )}
      </Card>
    </div>
  )
}

function ScopeCell({ audit }: { audit: ListAudit }) {
  const summary = getScopeSummary(audit)
  const { categories, subcategories } = getScopeDetails(audit)
  const hasDetails = categories.length > 0 || subcategories.length > 0
  const scopeTitle = [...categories, ...subcategories].join(", ")

  if (!hasDetails) {
    return <span className="text-sm font-medium">{summary}</span>
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" title={scopeTitle} className="max-w-48 truncate text-left text-sm font-medium underline-offset-4 hover:underline">
          {summary}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-3">
        <div className="space-y-3">
          {categories.length > 0 && (
            <ScopeDetailGroup title="Categories" values={categories} />
          )}
          {subcategories.length > 0 && (
            <ScopeDetailGroup title="Subcategories" values={subcategories} />
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

function ScopeDetailGroup({ title, values }: { title: string; values: string[] }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-semibold uppercase text-muted-foreground">{title}</p>
      <div className="flex flex-wrap gap-1.5">
        {values.map((value) => (
          <span key={value} className="rounded-full border bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
            {value}
          </span>
        ))}
      </div>
    </div>
  )
}
