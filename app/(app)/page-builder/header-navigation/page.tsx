"use client"

import Link from "next/link"
import { useCallback, useEffect, useState } from "react"
import {
  Eye,
  ListOrdered,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react"
import { API_ROUTES } from "@/lib/api-routes"
import { apiFetch, apiFetchDeduped } from "@/lib/api-client"
import { useToast } from "@/hooks/use-toast"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
import { formatDisplayDate } from "@/lib/date"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { TablePagination } from "@/components/table-pagination"
import { HeaderNavigationReorderDialog } from "./components/header-navigation-reorder"
import {
  HeaderNavigationItem,
  HeaderNavigationType,
  headerNavigationTypeLabel,
} from "./header-navigation-data"

export default function HeaderNavigationList() {
  const { toast } = useToast()
  const [rows, setRows] = useState<HeaderNavigationItem[]>([])
  const [loading, setLoading] = useState(true)
  const route = "/page-builder/header-navigation"
  const [keyword, setKeyword] = useFilterPrefs(route, "keyword", "")
  const [type, setType] = useFilterPrefs(route, "type", "all")
  const [visibility, setVisibility] = useFilterPrefs(route, "visibility", "all")
  const [page, setPage] = useFilterPrefs(route, "page", 1)
  const [pageSize, setPageSize] = useFilterPrefs(route, "pageSize", 10)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [deleting, setDeleting] = useState<HeaderNavigationItem | null>(null)
  const [reorderOpen, setReorderOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const query = new URLSearchParams({ page: String(page), limit: String(pageSize) })
      if (keyword.trim()) query.set("search", keyword.trim())
      if (type !== "all") query.set("type", type)
      if (visibility !== "all") query.set("isVisible", String(visibility === "visible"))
      const response = await apiFetchDeduped(`${API_ROUTES.headerNavigation.base}?${query}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.message || "Failed to load navigation items")
      setRows(Array.isArray(data.data) ? data.data : [])
      setTotalPages(Math.max(1, Number(data.pagination?.totalPages) || 1))
      setTotal(Number(data.pagination?.total) || 0)
    } catch (error) {
      toast({
        title: "Unable to load navigation items",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }, [keyword, page, pageSize, type, visibility, toast])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 300)
    return () => clearTimeout(timer)
  }, [load])

  const toggleVisibility = async (row: HeaderNavigationItem) => {
    try {
      const response = await apiFetch(
        `${API_ROUTES.headerNavigation.base}/${encodeURIComponent(row.id)}`,
        { method: "PATCH", body: JSON.stringify({ isVisible: !row.isVisible }) },
      )
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.message || "Failed to update visibility")
      toast({ title: row.isVisible ? "Navigation item hidden" : "Navigation item made visible" })
      await load()
    } catch (error) {
      toast({
        title: "Unable to update visibility",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    }
  }

  const remove = async () => {
    if (!deleting) return
    setBusy(true)
    try {
      const response = await apiFetch(`${API_ROUTES.headerNavigation.base}/${encodeURIComponent(deleting.id)}`, { method: "DELETE" })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.message || "Failed to delete navigation item")
      setDeleting(null)
      toast({ title: "Navigation item deleted" })
      await load()
    } catch (error) {
      toast({
        title: "Unable to delete navigation item",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Header Navigation</h1>
          <p className="text-muted-foreground">
            Manage Website header navigation items, ordering and visibility.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setReorderOpen(true)}>
            <ListOrdered className="h-4 w-4" />
            Reorder
          </Button>
          <Button asChild>
            <Link href="/page-builder/header-navigation/add">
              <Plus className="h-4 w-4" />
              Add Navigation Item
            </Link>
          </Button>
        </div>
      </div>
      <Card>
        <CardContent className="pt-6">
          <div className="mb-5 flex flex-col gap-3 md:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                value={keyword}
                placeholder="Search label or link..."
                onChange={(event) => {
                  setKeyword(event.target.value)
                  setPage(1)
                }}
              />
            </div>
            <Select value={type} onValueChange={(value) => { setType(value); setPage(1) }}>
              <SelectTrigger className="md:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                <SelectItem value="CATEGORY">Category</SelectItem>
                <SelectItem value="COLLECTION">Collection</SelectItem>
                <SelectItem value="CUSTOM">Custom</SelectItem>
              </SelectContent>
            </Select>
            <Select value={visibility} onValueChange={(value) => { setVisibility(value); setPage(1) }}>
              <SelectTrigger className="md:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All visibility</SelectItem>
                <SelectItem value="visible">Visible</SelectItem>
                <SelectItem value="hidden">Hidden</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Label</TableHead>
                  <TableHead>Link</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Order</TableHead>
                  <TableHead>Visibility</TableHead>
                  <TableHead>Updated</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-36 text-center">
                      <Loader2 className="mx-auto h-7 w-7 animate-spin" />
                    </TableCell>
                  </TableRow>
                ) : rows.length ? (
                  rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-medium">{row.resolvedLabel || row.label || "-"}</TableCell>
                      <TableCell className="max-w-64 truncate text-muted-foreground">
                        {row.resolvedUrl || row.customUrl || "-"}
                      </TableCell>
                      <TableCell>
                        <Badge variant={typeBadgeVariant(row.type)}>
                          {headerNavigationTypeLabel(row.type)}
                        </Badge>
                      </TableCell>
                      <TableCell>{row.displayOrder}</TableCell>
                      <TableCell>
                        <Badge variant={row.isVisible ? "default" : "secondary"}>
                          {row.isVisible ? "Visible" : "Hidden"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatDisplayDate(row.updatedAt, "-")}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button size="icon" variant="ghost" asChild>
                            <Link href={`/page-builder/header-navigation/${encodeURIComponent(row.id)}`}>
                              <Eye className="h-4 w-4" />
                            </Link>
                          </Button>
                          <Button size="icon" variant="ghost" asChild>
                            <Link href={`/page-builder/header-navigation/${encodeURIComponent(row.id)}/edit`}>
                              <Pencil className="h-4 w-4" />
                            </Link>
                          </Button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button size="icon" variant="ghost" aria-label={`Actions for ${row.resolvedLabel || row.label}`}>
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-44">
                              <DropdownMenuItem onClick={() => void toggleVisibility(row)}>
                                {row.isVisible ? "Hide" : "Show"}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onClick={() => setDeleting(row)}
                              >
                                <Trash2 className="h-4 w-4" />
                                <span>Delete</span>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={7} className="h-36 text-center text-muted-foreground">
                      No navigation items found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
          {!loading && (
            <TablePagination
              page={page}
              totalItems={total}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              itemLabel="navigation items"
            />
          )}
        </CardContent>
      </Card>
      <HeaderNavigationReorderDialog
        open={reorderOpen}
        onOpenChange={setReorderOpen}
        onSaved={() => void load()}
      />
      <AlertDialog open={Boolean(deleting)} onOpenChange={(open) => { if (!open) setDeleting(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete navigation item</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove "{deleting?.resolvedLabel || deleting?.label}" from the header
              navigation? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault()
                void remove()
              }}
              disabled={busy}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function typeBadgeVariant(type: HeaderNavigationType): "default" | "secondary" | "outline" {
  if (type === "CATEGORY") return "default"
  if (type === "COLLECTION") return "secondary"
  return "outline"
}
