'use client'

import { useCallback, useEffect, useState } from 'react'
import { MoreHorizontal, Pencil, Plus, Search, Tags, Trash2 } from 'lucide-react'

import { TablePagination } from '@/components/table-pagination'
import { useFilterPrefs } from '@/hooks/use-filter-prefs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useToast } from '@/components/ui/use-toast'
import { apiFetch } from '@/lib/api-client'
import { API_ROUTES } from '@/lib/api-routes'
import { formatDisplayDate } from '@/lib/date'

type ProductTag = {
  id: string
  name: string
  slug?: string | null
  createdAt?: string | null
  updatedAt?: string | null
  deletedAt?: string | null
  isDeleted?: boolean
}

type TagsResponse = {
  message?: string
  tags?: ProductTag[]
  total?: number | string
  pages?: number | string
  currentPage?: number | string
  itemPerPage?: number | string
}

type TagForm = {
  id?: string
  name: string
}

const defaultPageSize = 10

const getApiErrorMessage = (data: any, fallback: string) =>
  data?.message || data?.error || data?.errors?.[0]?.message || fallback

const formatDate = (value?: string | null) => {
  if (!value) return 'N/A'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'N/A' : formatDisplayDate(date, 'N/A')
}

export default function TagsPage() {
  const { toast } = useToast()
  const [tags, setTags] = useState<ProductTag[]>([])
  const route = '/tags'
  const [searchTerm, setSearchTerm] = useFilterPrefs(route, 'searchTerm', '')
  const [currentPage, setCurrentPage] = useFilterPrefs(route, 'currentPage', 1)
  const [pageSize, setPageSize] = useFilterPrefs(route, 'pageSize', defaultPageSize)
  const [totalPages, setTotalPages] = useState(1)
  const [totalTags, setTotalTags] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [currentTag, setCurrentTag] = useState<TagForm | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [tagToDelete, setTagToDelete] = useState<ProductTag | null>(null)

  const fetchTags = useCallback(async () => {
    setIsLoading(true)

    try {
      const params = new URLSearchParams({
        page: String(currentPage),
        itemPerPage: String(pageSize),
        sortBy: 'createdAt',
        order: 'desc',
      })
      const normalizedSearch = searchTerm.trim()

      if (normalizedSearch) {
        params.set('search', normalizedSearch)
      }

      const response = await apiFetch(`${API_ROUTES.tags.base}?${params.toString()}`)
      const data: TagsResponse = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(getApiErrorMessage(data, 'Failed to load tags'))
      }

      const nextTags = Array.isArray(data.tags) ? data.tags : []
      setTags(nextTags)
      setTotalTags(Number(data.total) || nextTags.length)
      setTotalPages(Math.max(1, Number(data.pages) || 1))
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to load tags',
        variant: 'destructive',
      })
      setTags([])
      setTotalTags(0)
      setTotalPages(1)
    } finally {
      setIsLoading(false)
    }
  }, [currentPage, pageSize, searchTerm, toast])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchTags()
    }, 300)

    return () => window.clearTimeout(timer)
  }, [fetchTags])

  const openAddTag = () => {
    setCurrentTag({ name: '' })
    setIsDialogOpen(true)
  }

  const openEditTag = (tag: ProductTag) => {
    setCurrentTag({ id: tag.id, name: tag.name })
    setIsDialogOpen(true)
  }

  const openDeleteTag = (tag: ProductTag) => {
    setTagToDelete(tag)
    setIsDeleteDialogOpen(true)
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()

    const tagName = currentTag?.name.trim()
    if (!tagName) {
      toast({ title: 'Tag name required', description: 'Enter a tag name before saving.', variant: 'destructive' })
      return
    }

    setIsSubmitting(true)

    try {
      const isEditing = Boolean(currentTag?.id)
      const url = isEditing
        ? `${API_ROUTES.tags.base}/${encodeURIComponent(currentTag!.id!)}`
        : API_ROUTES.tags.base
      const response = await apiFetch(url, {
        method: isEditing ? 'PATCH' : 'POST',
        body: JSON.stringify({ name: tagName }),
      })
      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(getApiErrorMessage(data, 'Failed to save tag'))
      }

      toast({
        title: 'Success',
        description: data.message || (isEditing ? 'Tag updated successfully' : 'Tag created successfully'),
      })
      setIsDialogOpen(false)
      setCurrentTag(null)
      await fetchTags()
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to save tag',
        variant: 'destructive',
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDelete = async () => {
    if (!tagToDelete?.id) return

    setIsSubmitting(true)

    try {
      const response = await apiFetch(`${API_ROUTES.tags.base}/${encodeURIComponent(tagToDelete.id)}`, {
        method: 'DELETE',
      })
      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(getApiErrorMessage(data, 'Failed to delete tag'))
      }

      toast({
        title: 'Success',
        description: data.message || 'Tag deleted successfully',
      })
      setIsDeleteDialogOpen(false)
      setTagToDelete(null)

      const nextTotal = Math.max(0, totalTags - 1)
      const nextPages = Math.max(1, Math.ceil(nextTotal / pageSize))
      if (currentPage > nextPages) {
        setCurrentPage(nextPages)
      } else {
        await fetchTags()
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to delete tag',
        variant: 'destructive',
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="container mx-auto py-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Tags</h1>
          <p className="text-muted-foreground">Manage product tags for catalogue grouping and discovery</p>
        </div>
        <Button onClick={openAddTag}>
          <Plus className="mr-2 h-4 w-4" />
          Add Tag
        </Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="relative w-64">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                type="search"
                className="pl-8"
                value={searchTerm}
                onChange={(event) => {
                  setSearchTerm(event.target.value)
                  setCurrentPage(1)
                }}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Slug</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead>Updated</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tags.length > 0 ? (
                  tags.map((tag) => (
                    <TableRow key={tag.id}>
                      <TableCell>
                        <div className="flex items-center gap-2 font-medium">
                          <span className="flex h-8 w-8 items-center justify-center rounded-md border bg-muted">
                            <Tags className="h-4 w-4 text-muted-foreground" />
                          </span>
                          {tag.name}
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">{tag.slug || 'N/A'}</TableCell>
                      <TableCell>
                        <Badge variant={tag.isDeleted ? 'secondary' : 'default'}>
                          {tag.isDeleted ? 'Deleted' : 'Active'}
                        </Badge>
                      </TableCell>
                      <TableCell>{formatDate(tag.createdAt)}</TableCell>
                      <TableCell>{formatDate(tag.updatedAt)}</TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label={`Actions for ${tag.name}`}>
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-40">
                            <DropdownMenuItem onClick={() => openEditTag(tag)}>
                              <Pencil className="h-4 w-4" />
                              <span>Edit</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => openDeleteTag(tag)}
                            >
                              <Trash2 className="h-4 w-4" />
                              <span>Delete</span>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                      {searchTerm ? 'No matching tags found' : 'No tags found'}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}

          {!isLoading && (
            <TablePagination page={currentPage} totalItems={totalTags} pageSize={pageSize} onPageChange={setCurrentPage} onPageSizeChange={setPageSize} itemLabel="tags" />
          )}
        </CardContent>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{currentTag?.id ? 'Edit Tag' : 'Add New Tag'}</DialogTitle>
              <DialogDescription>
                {currentTag?.id ? 'Update the product tag name.' : 'Create a product tag for catalogue organization.'}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="tag-name">Name *</Label>
                <Input
                  id="tag-name"
                  value={currentTag?.name || ''}
                  onChange={(event) => setCurrentTag((current) => ({ ...(current || {}), name: event.target.value }))}
                  required
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Saving...' : 'Save Tag'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Tag</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete the tag &quot;{tagToDelete?.name}&quot;? This will soft-delete it from the catalogue.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeleteDialogOpen(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={isSubmitting}>
              {isSubmitting ? 'Deleting...' : 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
