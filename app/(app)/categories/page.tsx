'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { CheckCircle2, Eye, ImageIcon, Loader2, MoreHorizontal, Pencil, Plus, Search, Trash2, Upload, X, XCircle } from 'lucide-react'
import { useToast } from '@/components/ui/use-toast'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { apiFetch } from '@/lib/api-client'
import { API_ROUTES } from '@/lib/api-routes'
import { uploadMediaFile } from '@/lib/media-upload'
import { compressImageToWebP } from '@/lib/image-compression'
import { useFilterPrefs } from '@/hooks/use-filter-prefs'
import { TablePagination } from '@/components/table-pagination'
import { formatDisplayDate } from '@/lib/date'

type Category = {
  _id: string
  name: string
  slug?: string
  description?: string
  isActive: boolean
  status?: string
  sortOrder: number
  createdAt: string
  updatedAt: string
  mediaId?: string
  imageUrl?: string
  subCategories?: SubCategory[]
}

type SubCategory = {
  id?: string
  name: string
  slug?: string
  categoryId?: string
  mediaId?: string
  imageUrl?: string
}

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([])
  const route = "/categories"
  const [searchTerm, setSearchTerm] = useFilterPrefs(route, 'searchTerm', '')
  const [currentPage, setCurrentPage] = useFilterPrefs(route, 'currentPage', 1)
  const [pageSize, setPageSize] = useFilterPrefs(route, 'pageSize', 10)
  const [totalPages, setTotalPages] = useState(1)
  const [totalCategories, setTotalCategories] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [currentCategory, setCurrentCategory] = useState<Partial<Category> | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)
  const { toast } = useToast()

  const fetchCategories = useCallback(async () => {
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

      const response = await apiFetch(`${API_ROUTES.categories.base}?${params.toString()}`)

      if (!response.ok) throw new Error('Failed to fetch categories')
      const data = await response.json()
      const categoryList = Array.isArray(data)
        ? data
        : Array.isArray(data.categories)
          ? data.categories
          : Array.isArray(data.data)
            ? data.data
            : data.data?.categories || []

      setCategories(
        categoryList.map((category: Category & { id?: string }) => ({
          ...category,
          _id: category._id || category.id || '',
          isActive: category.status ? category.status === 'ACTIVE' : category.isActive ?? true,
          sortOrder: category.sortOrder ?? 0,
          imageUrl: category.imageUrl || (category as Category & { mediaUrl?: string }).mediaUrl || '',
          subCategories: Array.isArray(category.subCategories)
            ? category.subCategories.map((sub: Record<string, unknown>) => ({
                id: (sub.id as string) || (sub._id as string) || '',
                name: (sub.name as string) || '',
                slug: sub.slug as string | undefined,
                imageUrl: (sub.imageUrl as string) || (sub.mediaUrl as string) || '',
              }))
            : [],
        }))
      )
      setTotalCategories(Number(data.total) || categoryList.length)
      setTotalPages(Math.max(1, Number(data.pages) || 1))
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to load categories',
        variant: 'destructive',
      })
    } finally {
      setIsLoading(false)
    }
  }, [currentPage, pageSize, searchTerm, toast])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchCategories()
    }, 300)

    return () => window.clearTimeout(timer)
  }, [fetchCategories])

  const handleAddCategory = () => {
    setCurrentCategory({
      name: '',
      description: '',
      mediaId: '',
      imageUrl: '',
      isActive: true,
      sortOrder: 0,
      subCategories: [],
    })
    setIsDialogOpen(true)
  }

  const handleEditCategory = (category: Category) => {
    setCurrentCategory({
      ...category,
      subCategories: [...(category.subCategories || [])],
    })
    setIsDialogOpen(true)
  }

  const handleDeleteClick = (category: Category) => {
    setCurrentCategory(category)
    setIsDeleteDialogOpen(true)
  }

  const uploadCategoryImage = async (file: File) => {
    setUploadingImage(true)
    try {
      const uploaded = await uploadMediaFile(await compressImageToWebP(file))
      setCurrentCategory((current) => ({ ...current, mediaId: uploaded.mediaId, imageUrl: uploaded.publicUrl } as Category))
      toast({ title: 'Success', description: 'Category image uploaded' })
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to upload image',
        variant: 'destructive',
      })
    } finally {
      setUploadingImage(false)
    }
  }

  const handleToggleStatus = async (category: Category) => {
    const nextStatus = category.isActive ? 'INACTIVE' : 'ACTIVE'

    try {
      const response = await apiFetch(
        `${API_ROUTES.categories.base}/${encodeURIComponent(category._id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        }
      )

      if (!response.ok) throw new Error('Failed to update category')

      setCategories((current) =>
        current.map((item) =>
          item._id === category._id
            ? { ...item, status: nextStatus, isActive: nextStatus === 'ACTIVE' }
            : item
        )
      )
      toast({
        title: 'Success',
        description: `Category marked as ${category.isActive ? 'inactive' : 'active'}`,
      })
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to update category status',
        variant: 'destructive',
      })
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentCategory?.name) return

    setIsSubmitting(true)
    try {
      const method = currentCategory._id ? 'PATCH' : 'POST'
      const url = currentCategory._id
        ? `${API_ROUTES.categories.base}/${encodeURIComponent(currentCategory._id)}`
        : API_ROUTES.categories.base

      const payload: {
        name: string
        description: string
        mediaId?: string
        subCategories: Array<{ id?: string; name: string; mediaId?: string }>
      } = {
        name: currentCategory.name.trim(),
        description: currentCategory.description?.trim() || '',
        mediaId: currentCategory.mediaId || undefined,
        subCategories: (currentCategory.subCategories || [])
          .filter((subCategory) => subCategory.name.trim())
          .map((subCategory) => ({
            ...(subCategory.id ? { id: subCategory.id } : {}),
            name: subCategory.name.trim(),
            mediaId: subCategory.mediaId || undefined,
          })),
      }
      const response = await apiFetch(url, {
        method,
        body: JSON.stringify(payload),
      })

      const data = await response.json().catch(() => ({}))

      if (!response.ok) throw new Error(data?.message || data?.error || 'Failed to save category')

      toast({
        title: 'Success',
        description: currentCategory._id ? 'Category updated successfully' : 'Category created successfully',
      })
      
      setIsDialogOpen(false)
      if (currentCategory._id) {
        setCategories((current) =>
          current.map((category) =>
            category._id === currentCategory._id ? ({ ...category, ...payload } as Category) : category
          )
        )
      } else {
        await fetchCategories()
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to save category',
        variant: 'destructive',
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDelete = async () => {
    if (!currentCategory?._id) return

    try {
      const response = await apiFetch(
        `${API_ROUTES.categories.base}/${encodeURIComponent(currentCategory._id)}`,
        { method: 'DELETE' }
      )

      if (!response.ok) throw new Error('Failed to delete category')

      toast({
        title: 'Success',
        description: 'Category deleted successfully',
      })
      
      setIsDeleteDialogOpen(false)
      setCategories((current) => current.filter((category) => category._id !== currentCategory._id))
      const nextTotal = Math.max(0, totalCategories - 1)
      const nextPages = Math.max(1, Math.ceil(nextTotal / 10))
      setTotalCategories(nextTotal)
      setTotalPages(nextPages)

      if (currentPage > nextPages) {
        setCurrentPage(nextPages)
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to delete category',
        variant: 'destructive',
      })
    }
  }

  return (
    <div className="container mx-auto py-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Categories</h1>
          <p className="text-muted-foreground">Manage your product categories</p>
        </div>
        <Button asChild>
          <Link href="/categories/add"><Plus className="mr-2 h-4 w-4" /> Add Category</Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <div className="relative w-64">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                type="search"
                className="pl-8"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value)
                  setCurrentPage(1)
                }}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Subcategories</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {categories.length > 0 ? (
                  categories.map((category) => (
                    <TableRow key={category._id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
                            {category.imageUrl ? <img src={category.imageUrl} alt={category.name} className="h-full w-full object-cover" /> : <ImageIcon className="h-4 w-4 text-muted-foreground" />}
                          </div>
                          <span className="font-medium">{category.name}</span>
                        </div>
                      </TableCell>
                      <TableCell>{category.subCategories?.length || 0}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {category.description || 'No description'}
                      </TableCell>
                      <TableCell>
                        <Badge variant={category.isActive ? 'default' : 'secondary'}>
                          {category.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </TableCell>
                      <TableCell>{formatDisplayDate(category.createdAt, 'N/A')}</TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label={`Actions for ${category.name}`}>
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-44">
                            <DropdownMenuItem asChild>
                              <Link href={`/categories/${encodeURIComponent(category._id)}`}>
                                <Eye className="h-4 w-4" />
                                <span>View</span>
                              </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild>
                              <Link href={`/categories/${encodeURIComponent(category._id)}/edit`}><Pencil className="h-4 w-4" /><span>Edit</span></Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleToggleStatus(category)}>
                              {category.isActive ? <XCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                              <span>{category.isActive ? 'Inactive' : 'Active'}</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => handleDeleteClick(category)}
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
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      {searchTerm ? 'No matching categories found' : 'No categories found'}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
          {!isLoading && (
            <TablePagination
              page={currentPage}
              totalItems={totalCategories}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
              itemLabel="categories"
            />
          )}
        </CardContent>
      </Card>

      {/* Add/Edit Category Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{currentCategory?._id ? 'Edit Category' : 'Add New Category'}</DialogTitle>
              <DialogDescription>
                {currentCategory?._id ? 'Update the category details' : 'Fill in the details for the new category'}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="name">Name *</Label>
                <Input
                  id="name"
                  value={currentCategory?.name || ''}
                  onChange={(e) =>
                    setCurrentCategory({ ...currentCategory, name: e.target.value } as Category)
                  }
                  required
                />
              </div>
              <div className="grid gap-2">
                <Label>Category Image</Label>
                <div className="flex items-center gap-3 rounded-lg border border-dashed p-3">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
                    {currentCategory?.imageUrl ? (
                      <img src={currentCategory.imageUrl} alt="Category preview" className="h-full w-full object-cover" />
                    ) : (
                      <ImageIcon className="h-5 w-5 text-muted-foreground" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Button type="button" size="sm" variant="outline" asChild disabled={uploadingImage}>
                      <label htmlFor="category-image" className="cursor-pointer gap-1.5">
                        {uploadingImage ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                        {uploadingImage ? 'Uploading...' : currentCategory?.imageUrl ? 'Replace image' : 'Choose image'}
                      </label>
                    </Button>
                    <input
                      id="category-image"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      disabled={uploadingImage}
                      onChange={(event) => {
                        const file = event.target.files?.[0]
                        if (file) void uploadCategoryImage(file)
                        event.target.value = ''
                      }}
                    />
                  </div>
                  {currentCategory?.imageUrl && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() =>
                        setCurrentCategory((current) => ({ ...current, mediaId: '', imageUrl: '' } as Category))
                      }
                      aria-label="Remove category image"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
              <div className="grid gap-2">
                <div className="flex items-center justify-between gap-3">
                  <Label>Subcategories</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setCurrentCategory((current) => ({ ...current, subCategories: [...(current?.subCategories || []), { name: '', mediaId: '', imageUrl: '' }] } as Category))}
                  >
                    <Plus className="mr-1 h-3.5 w-3.5" /> Add subcategory
                  </Button>
                </div>
                {(currentCategory?.subCategories || []).map((subCategory, index) => (
                  <div key={subCategory.id || `new-subcategory-${index}`} className="flex items-center gap-2">
                    <Input
                      value={subCategory.name}
                      placeholder="Subcategory name"
                      onChange={(event) => setCurrentCategory((current) => ({
                        ...current,
                        subCategories: (current?.subCategories || []).map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item),
                      } as Category))}
                    />
                    {!subCategory.id && (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label="Remove subcategory"
                        onClick={() => setCurrentCategory((current) => ({ ...current, subCategories: (current?.subCategories || []).filter((_, itemIndex) => itemIndex !== index) } as Category))}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
              <div className="grid gap-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  value={currentCategory?.description || ''}
                  onChange={(e) =>
                    setCurrentCategory({ ...currentCategory, description: e.target.value } as Category)
                  }
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting || uploadingImage}>
                {isSubmitting ? 'Saving...' : 'Save Category'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Category</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete the category "{currentCategory?.name}"? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeleteDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
