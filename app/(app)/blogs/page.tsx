"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Edit, Eye, FileText, ImageOff, Loader2, MoreHorizontal, Plus, Search, Trash2 } from "lucide-react"

import { ApiBlog, Blog, normalizeApiBlog } from "./blog-data"
import { BlogStatusBadge } from "./components/blog-status-badge"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useToast } from "@/hooks/use-toast"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
import { apiFetch, apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { TablePagination } from "@/components/table-pagination"

export default function BlogListPage() {
  const { toast } = useToast()
  const router = useRouter()
  const [blogs, setBlogs] = useState<Blog[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState("")
  const route = "/blogs"
  const [searchQuery, setSearchQuery] = useFilterPrefs(route, "searchQuery", "")
  const [statusFilter, setStatusFilter] = useFilterPrefs(route, "statusFilter", "ALL")
  const [deleteTarget, setDeleteTarget] = useState<Blog | null>(null)
  const [currentPage, setCurrentPage] = useFilterPrefs(route, "currentPage", 1)
  const [pageSize, setPageSize] = useFilterPrefs(route, "pageSize", 10)
  const [totalPages, setTotalPages] = useState(1)
  const [totalBlogs, setTotalBlogs] = useState(0)
  const [isDeleting, setIsDeleting] = useState(false)

  const loadBlogs = useCallback(async () => {
    setIsLoading(true)
    setError("")

    try {
      const params = new URLSearchParams({
        page: String(currentPage),
        itemPerPage: String(pageSize),
        sortBy: "createdAt",
        order: "desc",
      })
      if (searchQuery.trim()) params.set("search", searchQuery.trim())
      if (statusFilter === "ACTIVE") params.set("isActive", "true")
      if (statusFilter === "INACTIVE") params.set("isActive", "false")

      const response = await apiFetchDeduped(`${API_ROUTES.blogs.base}?${params.toString()}`)
      const data = await response.json().catch(() => ({}))

      if (!response.ok) throw new Error(data?.message || data?.error || "Failed to load blogs")

      setBlogs((Array.isArray(data.blogs) ? data.blogs : []).map((blog: ApiBlog) => normalizeApiBlog(blog)))
      setTotalBlogs(Number(data.pagination?.totalItems ?? data.total) || 0)
      setTotalPages(Math.max(1, Number(data.pagination?.totalPages ?? data.pages) || 1))
    } catch (error) {
      setError(error instanceof Error ? error.message : "Failed to load blogs.")
      setBlogs([])
    } finally {
      setIsLoading(false)
    }
  }, [currentPage, pageSize, searchQuery, statusFilter])

  useEffect(() => {
    const timer = window.setTimeout(() => void loadBlogs(), 300)
    return () => window.clearTimeout(timer)
  }, [loadBlogs])

  const resetFilters = () => {
    setSearchQuery("")
    setStatusFilter("ALL")
    setCurrentPage(1)
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setIsDeleting(true)

    try {
      const response = await apiFetch(`${API_ROUTES.blogs.base}/${encodeURIComponent(deleteTarget.id)}`, { method: "DELETE" })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data?.message || data?.error || "Failed to delete blog")
      toast({ title: "Success", description: "Blog deleted." })
      setDeleteTarget(null)
      await loadBlogs()
    } catch (error) {
      toast({ title: "Unable to delete blog", description: error instanceof Error ? error.message : "Failed to delete blog", variant: "destructive" })
    } finally {
      setIsDeleting(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[420px] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  if (error) {
    return (
      <Card className="mx-auto max-w-md text-center">
        <CardContent className="pt-6">
          <p className="font-medium">{error}</p>
          <Button className="mt-4" onClick={() => window.location.reload()}>
            Retry
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Blog Management</h1>
        <Button asChild>
          <Link href="/blogs/add">
            <Plus className="h-4 w-4" />
            Add Blog
          </Link>
        </Button>
      </div>

      <Card className="w-full rounded-xl border-slate-200 shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Total Blogs</CardTitle>
          <FileText className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{totalBlogs}</div>
        </CardContent>
      </Card>

      <Card className="rounded-xl border-slate-200 shadow-sm">
        <CardContent className="pt-6">
          <div className="flex flex-col gap-3 md:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(event) => { setSearchQuery(event.target.value); setCurrentPage(1) }}
                className="pl-9"
              />
            </div>
            <Select value={statusFilter} onValueChange={(value) => { setStatusFilter(value); setCurrentPage(1) }}>
              <SelectTrigger className="w-full md:w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Status</SelectItem>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="INACTIVE">Inactive</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={resetFilters}>
              Reset Filters
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-hidden rounded-xl border-slate-200 shadow-sm">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cover Image</TableHead>
                <TableHead>Blog Title</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-center">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {blogs.length > 0 ? (
                blogs.map((blog) => (
                  <TableRow
                    key={blog.id}
                    role="link"
                    tabIndex={0}
                    aria-label={`View ${blog.title}`}
                    className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    onClick={() => router.push(`/blogs/${blog.id}`)}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter" && event.key !== " ") return
                      event.preventDefault()
                      router.push(`/blogs/${blog.id}`)
                    }}
                  >
                    <TableCell>
                      {blog.coverImage ? (
                        <img src={blog.coverImage} alt={blog.title} className="h-14 w-20 rounded-md border object-cover" />
                      ) : (
                        <div className="flex h-14 w-20 items-center justify-center rounded-md border bg-muted">
                          <ImageOff className="h-4 w-4 text-muted-foreground" />
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{blog.title}</div>
                    </TableCell>
                    <TableCell>
                      <BlogStatusBadge isActive={blog.isActive} />
                    </TableCell>
                    <TableCell onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
                      <div className="flex items-center justify-center gap-1">
                        <Button asChild size="icon" variant="ghost" aria-label="View blog">
                          <Link href={`/blogs/${blog.id}`}>
                            <Eye className="h-4 w-4" />
                          </Link>
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button size="icon" variant="ghost" aria-label={`More actions for ${blog.title}`}>
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-44">
                            <DropdownMenuItem asChild>
                              <Link href={`/blogs/${blog.id}/edit`}>
                                <Edit className="h-4 w-4" />
                                <span>Edit</span>
                              </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => setDeleteTarget(blog)}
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
                  <TableCell colSpan={4} className="py-14 text-center">
                    <FileText className="mx-auto h-10 w-10 text-muted-foreground" />
                    <h3 className="mt-3 text-lg font-semibold">No blogs created yet</h3>
                    <Button asChild className="mt-4">
                      <Link href="/blogs/add">Create Blog</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        <TablePagination
          page={currentPage}
          totalItems={totalBlogs}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          itemLabel="blogs"
        />
      </Card>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete blog?</AlertDialogTitle>
            <AlertDialogDescription>This blog will be removed from the blog list.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={isDeleting} onClick={(event) => { event.preventDefault(); void confirmDelete() }}>
              {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
