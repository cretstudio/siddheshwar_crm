"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  CheckCircle2,
  GalleryVerticalEnd,
  Eye,
  ImageIcon,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
  XCircle,
} from "lucide-react"
import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { uploadMediaFile } from "@/lib/media-upload"
import { compressImageToWebP } from "@/lib/image-compression"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/components/ui/use-toast"
import Link from "next/link"
import { TablePagination } from "@/components/table-pagination"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"

type CollectionStatus = "ACTIVE" | "INACTIVE"

type Collection = {
  id: string
  name: string
  slug: string
  description: string | null
  mediaId?: string | null
  imageUrl: string | null
  status: CollectionStatus
  productCount: number
  createdAt?: string
  metaTitle?: string | null
  metaDescription?: string | null
  focusKeywords?: string[] | string | null
}

type Product = {
  id: string
  name: string
  variants?: Array<{
    variantId: string
    name: string
    value: string
    availableQuantity: number
    reservedQuantity: number
  }>
}

type CollectionForm = {
  name: string
  description: string
  metaTitle: string
  metaDescription: string
  imageUrl: string
  mediaId: string | null
  status: CollectionStatus
  productIds: string[]
  focusKeywords: string
}

const EMPTY_FORM: CollectionForm = {
  name: "",
  description: "",
  metaTitle: "",
  metaDescription: "",
  imageUrl: "",
  mediaId: null,
  status: "ACTIVE",
  productIds: [],
  focusKeywords: "",
}

const getErrorMessage = (data: any, fallback: string) =>
  data?.message || data?.error || data?.details?.message || fallback

const normalizeCollectionKeywords = (value: string[] | string | null | undefined) =>
  Array.isArray(value) ? value.join(", ") : value || ""

const parseCollectionKeywords = (value: string) =>
  value.split(",").map((keyword) => keyword.trim()).filter(Boolean)

export default function CollectionsPage() {
  const [collections, setCollections] = useState<Collection[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const route = "/collections"
  const [search, setSearch] = useFilterPrefs(route, "search", "")
  const [status, setStatus] = useFilterPrefs(route, "status", "all")
  const [sortBy, setSortBy] = useFilterPrefs(route, "sortBy", "new_to_old")
  const [page, setPage] = useFilterPrefs(route, "page", 1)
  const [pageSize, setPageSize] = useFilterPrefs(route, "pageSize", 10)
  const [pagination, setPagination] = useState({ totalItems: 0, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [productsLoading, setProductsLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [editing, setEditing] = useState<Collection | null>(null)
  const [selected, setSelected] = useState<Collection | null>(null)
  const [form, setForm] = useState<CollectionForm>(EMPTY_FORM)
  const [imageName, setImageName] = useState("")
  const [imageSizeKb, setImageSizeKb] = useState<number | null>(null)
  const [imagePreview, setImagePreview] = useState("")
  const [imageUploading, setImageUploading] = useState(false)
  const [productSearch, setProductSearch] = useState("")
  const { toast } = useToast()

  const loadCollections = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(pageSize),
        status,
        sortBy,
      })
      if (search.trim()) params.set("search", search.trim())

      const response = await apiFetch(`${API_ROUTES.collections.base}/list?${params}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(getErrorMessage(data, "Failed to load collections"))

      const list = Array.isArray(data.collections) ? data.collections : []
      setCollections(list)
      setPagination({
        totalItems: Number(data.pagination?.totalItems) || list.length,
        totalPages: Math.max(1, Number(data.pagination?.totalPages) || 1),
      })
    } catch (error) {
      toast({
        title: "Unable to load collections",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, search, sortBy, status, toast])

  useEffect(() => {
    const timer = window.setTimeout(() => void loadCollections(), 300)
    return () => window.clearTimeout(timer)
  }, [loadCollections])

  const loadProducts = useCallback(async () => {
    if (products.length) return
    setProductsLoading(true)
    try {
      const response = await apiFetch(`${API_ROUTES.products.base}/list`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(getErrorMessage(data, "Failed to load products"))
      const list = Array.isArray(data.products) ? data.products : []
      setProducts(
        list
          .map((product: any) => ({
            id: product.productId || product.id || product._id,
            name: product.productName || product.name || "Unnamed product",
            variants: Array.isArray(product.variants) ? product.variants : [],
          }))
          .filter((product: Product) => product.id),
      )
    } catch (error) {
      toast({
        title: "Unable to load products",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setProductsLoading(false)
    }
  }, [products.length, toast])

  const openCreate = () => {
    setEditing(null)
    setForm(EMPTY_FORM)
    setImageName("")
    setImageSizeKb(null)
    setImagePreview("")
    setImageUploading(false)
    setProductSearch("")
    setDialogOpen(true)
    void loadProducts()
  }

  const openEdit = (collection: Collection) => {
    setEditing(collection)
    setForm({
      name: collection.name,
      description: collection.description || "",
      metaTitle: collection.metaTitle || "",
      metaDescription: collection.metaDescription || "",
      imageUrl: collection.imageUrl || "",
      mediaId: collection.mediaId || null,
      status: collection.status,
      productIds: [],
      focusKeywords: normalizeCollectionKeywords(collection.focusKeywords),
    })
    setImageName("")
    setImageSizeKb(null)
    setImagePreview("")
    setImageUploading(false)
    setDialogOpen(true)
  }

  const handleImageChange = async (file: File | null) => {
    if (!file) return
    const allowedTypes = ["image/png", "image/jpeg", "image/webp"]

    if (!allowedTypes.includes(file.type)) {
      toast({
        title: "Unsupported image",
        description: "Please select a PNG, JPEG, or WebP image.",
        variant: "destructive",
      })
      return
    }

    setImageUploading(true)
    let nextPreviewUrl = ""
    try {
      const uploadFile = await compressImageToWebP(file)
      if (imagePreview.startsWith("blob:")) URL.revokeObjectURL(imagePreview)
      nextPreviewUrl = URL.createObjectURL(uploadFile)
      setImagePreview(nextPreviewUrl)
      setImageName(uploadFile.name)
      setImageSizeKb(Math.round((uploadFile.size / 1024) * 10) / 10)

      const completed = await uploadMediaFile(uploadFile)

      setForm((current) => ({
        ...current,
        mediaId: completed.mediaId,
        imageUrl: completed.publicUrl,
      }))
      toast({ title: "Image uploaded", description: "The collection image is ready to attach." })
    } catch (error) {
      setImageName("")
      setImageSizeKb(null)
      if (nextPreviewUrl) URL.revokeObjectURL(nextPreviewUrl)
      if (imagePreview.startsWith("blob:")) URL.revokeObjectURL(imagePreview)
      setImagePreview("")
      toast({
        title: "Unable to upload image",
        description: error instanceof Error ? error.message : "Please choose the image again.",
        variant: "destructive",
      })
    } finally {
      setImageUploading(false)
    }
  }

  const removeCollectionImage = () => {
    if (imagePreview.startsWith("blob:")) URL.revokeObjectURL(imagePreview)
    setImagePreview("")
    setImageName("")
    setImageSizeKb(null)
    setForm((current) => ({ ...current, imageUrl: "", mediaId: null }))
  }

  const saveCollection = async (event: React.FormEvent) => {
    event.preventDefault()
    if (imageUploading) {
      toast({
        title: "Image upload in progress",
        description: "Wait for the image upload to finish before saving.",
      })
      return
    }
    if (!editing && !form.productIds.length) {
      toast({ title: "Select at least one product", description: "A new collection must contain a product.", variant: "destructive" })
      return
    }

    setSaving(true)
    try {
      let payload: Record<string, unknown>

      if (editing) {
        payload = {}
        const nextDescription = form.description.trim() || null
        const nextMetaTitle = form.metaTitle.trim() || null
        const nextMetaDescription = form.metaDescription.trim() || null

        if (nextDescription !== (editing.description || null)) payload.description = nextDescription
        if (nextMetaTitle !== (editing.metaTitle || null)) payload.metaTitle = nextMetaTitle
        if (nextMetaDescription !== (editing.metaDescription || null)) payload.metaDescription = nextMetaDescription
        if (form.mediaId !== (editing.mediaId || null) || (!form.imageUrl && editing.imageUrl)) {
          payload.mediaId = form.mediaId
        }
        if (form.status !== editing.status) payload.status = form.status

        const currentKeywords = normalizeCollectionKeywords(editing.focusKeywords)
        const nextKeywords = parseCollectionKeywords(form.focusKeywords).join(", ")
        if (nextKeywords !== currentKeywords) payload.focusKeywords = parseCollectionKeywords(form.focusKeywords)

        if (Object.keys(payload).length === 0) {
          toast({ title: "No changes to save", description: "Update a collection field before saving." })
          setSaving(false)
          return
        }
      } else {
        payload = {
            name: form.name.trim(),
            description: form.description.trim() || undefined,
            metaTitle: form.metaTitle.trim() || undefined,
            metaDescription: form.metaDescription.trim() || undefined,
            mediaId: form.mediaId || undefined,
            status: form.status,
            products: form.productIds.map((productId) => ({ productId })),
            focusKeywords: parseCollectionKeywords(form.focusKeywords),
        }
      }

      const url = editing ? `${API_ROUTES.collections.base}/${encodeURIComponent(editing.id)}` : API_ROUTES.collections.base
      const response = await apiFetch(url, { method: editing ? "PATCH" : "POST", body: JSON.stringify(payload) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(getErrorMessage(data, "Failed to save collection"))

      toast({ title: editing ? "Collection updated" : "Collection created", description: data.message || "Your changes were saved successfully." })
      setDialogOpen(false)
      await loadCollections()
    } catch (error) {
      toast({
        title: "Unable to save collection",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setSaving(false)
    }
  }

  const toggleStatus = async (collection: Collection) => {
    const nextStatus: CollectionStatus = collection.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"
    try {
      const response = await apiFetch(`${API_ROUTES.collections.base}/${encodeURIComponent(collection.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(getErrorMessage(data, "Failed to update status"))
      setCollections((current) => current.map((item) => item.id === collection.id ? { ...item, status: nextStatus } : item))
      toast({ title: "Status updated", description: `${collection.name} is now ${nextStatus.toLowerCase()}.` })
    } catch (error) {
      toast({ title: "Unable to update status", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" })
    }
  }

  const deleteCollection = async () => {
    if (!selected) return
    setSaving(true)
    try {
      const response = await apiFetch(`${API_ROUTES.collections.base}/${encodeURIComponent(selected.id)}`, { method: "DELETE" })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(getErrorMessage(data, "Failed to delete collection"))
      toast({ title: "Collection deleted", description: `${selected.name} was removed from the catalogue.` })
      setDeleteOpen(false)
      await loadCollections()
    } catch (error) {
      toast({ title: "Unable to delete collection", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" })
    } finally {
      setSaving(false)
    }
  }

  const toggleProduct = (productId: string) => {
    setForm((current) => ({
      ...current,
      productIds: current.productIds.includes(productId)
        ? current.productIds.filter((id) => id !== productId)
        : [...current.productIds, productId],
    }))
  }

  const filteredProducts = useMemo(() => {
    const query = productSearch.trim().toLowerCase()
    if (!query) return products
    return products.filter((product) => product.name.toLowerCase().includes(query))
  }, [productSearch, products])

  return (
    <div className="container mx-auto py-6">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Collections</h1>
          <p className="text-muted-foreground">Curate products into customer-facing catalogue collections.</p>
        </div>
        <Button asChild><Link href="/collections/add"><Plus className="mr-2 h-4 w-4" />Add Collection</Link></Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} className="pl-9" />
            </div>
            <Select value={status} onValueChange={(value) => { setStatus(value); setPage(1) }}>
              <SelectTrigger className="w-full lg:w-40"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">All statuses</SelectItem><SelectItem value="active">Active</SelectItem><SelectItem value="inactive">Inactive</SelectItem></SelectContent>
            </Select>
            <Select value={sortBy} onValueChange={(value) => { setSortBy(value); setPage(1) }}>
              <SelectTrigger className="w-full lg:w-44"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="new_to_old">Newest first</SelectItem><SelectItem value="old_to_new">Oldest first</SelectItem><SelectItem value="a_to_z">Name A–Z</SelectItem><SelectItem value="z_to_a">Name Z–A</SelectItem></SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Collection</TableHead><TableHead>Description</TableHead><TableHead>Products</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={5} className="h-32 text-center"><Loader2 className="mx-auto h-7 w-7 animate-spin text-primary" /><span className="sr-only">Loading collections</span></TableCell></TableRow>
              ) : collections.length ? collections.map((collection) => (
                <TableRow key={collection.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      {collection.imageUrl ? <img src={collection.imageUrl} alt="" className="h-12 w-12 rounded-lg border object-cover" /> : <div className="flex h-12 w-12 items-center justify-center rounded-lg border bg-muted"><GalleryVerticalEnd className="h-5 w-5 text-muted-foreground" /></div>}
                      <div><p className="font-medium">{collection.name}</p><p className="text-xs text-muted-foreground">{collection.slug}</p></div>
                    </div>
                  </TableCell>
                  <TableCell className="max-w-xs truncate text-muted-foreground">{collection.description || "No description"}</TableCell>
                  <TableCell>{collection.productCount}</TableCell>
                  <TableCell><Badge variant={collection.status === "ACTIVE" ? "default" : "secondary"}>{collection.status === "ACTIVE" ? "Active" : "Inactive"}</Badge></TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" asChild>
                        <Link href={`/collections/${encodeURIComponent(collection.slug)}`} aria-label={`View ${collection.name}`}>
                          <Eye className="h-4 w-4" />
                        </Link>
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Actions for ${collection.name}`}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => openEdit(collection)}><Pencil className="h-4 w-4" />Edit details</DropdownMenuItem>
                          <DropdownMenuItem onClick={() => void toggleStatus(collection)}>{collection.status === "ACTIVE" ? <XCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}{collection.status === "ACTIVE" ? "Mark inactive" : "Mark active"}</DropdownMenuItem>
                          <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => { setSelected(collection); setDeleteOpen(true) }}><Trash2 className="h-4 w-4" />Delete</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </TableCell>
                </TableRow>
              )) : (
                <TableRow><TableCell colSpan={5} className="h-32 text-center text-muted-foreground"><GalleryVerticalEnd className="mx-auto mb-2 h-8 w-8 opacity-50" />No collections found.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
          {!loading && <TablePagination page={page} totalItems={pagination.totalItems} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} itemLabel="collections" />}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className={editing ? "max-h-[90vh] overflow-y-auto sm:max-w-2xl" : "h-screen w-screen max-w-none overflow-y-auto rounded-none border-0 p-0 sm:max-w-none"}>
          <form onSubmit={saveCollection}>
            <div className={editing ? "" : "sticky top-0 z-10 border-b bg-background px-6 py-5"}>
              <DialogHeader><DialogTitle>{editing ? "Edit Collection" : "Add Collection"}</DialogTitle><DialogDescription>{editing ? "Update the collection details and visibility." : "Create a collection and choose the products it should contain."}</DialogDescription></DialogHeader>
            </div>
            <div className={editing ? "grid gap-5 py-5" : "grid gap-6 p-6 lg:grid-cols-[minmax(0,1fr)_minmax(420px,0.9fr)]"}>
              <div className="grid content-start gap-5">
              <div className="grid gap-2"><Label htmlFor="collection-name">Name *</Label><Input id="collection-name" value={form.name} disabled={Boolean(editing)} required onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />{editing && <p className="text-xs text-muted-foreground">Collection names and slugs cannot be changed after creation.</p>}</div>
              <div className="grid gap-2"><Label htmlFor="collection-description">Description</Label><Textarea id="collection-description" value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} /></div>
              <div className="grid gap-2"><Label htmlFor="collection-meta-title">Meta Title</Label><Input id="collection-meta-title" value={form.metaTitle} onChange={(event) => setForm((current) => ({ ...current, metaTitle: event.target.value }))} /></div>
              <div className="grid gap-2"><Label htmlFor="collection-meta-description">Meta Description</Label><Textarea id="collection-meta-description" value={form.metaDescription} onChange={(event) => setForm((current) => ({ ...current, metaDescription: event.target.value }))} /></div>
              <div className="grid gap-2"><Label htmlFor="collection-focus-keywords">Focus Keywords</Label><Input id="collection-focus-keywords" value={form.focusKeywords} placeholder="e.g. bridal pearls, wedding jewellery" onChange={(event) => setForm((current) => ({ ...current, focusKeywords: event.target.value }))} /><p className="text-xs text-muted-foreground">Separate keywords with commas.</p></div>
              <div className="grid gap-2">
                <Label>Collection image</Label>
                <div className="flex items-center gap-3 rounded-lg border p-3">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
                    {imagePreview || form.imageUrl ? <img src={imagePreview || form.imageUrl} alt="Collection preview" className="h-full w-full object-cover" /> : <ImageIcon className="h-5 w-5 text-muted-foreground" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Button type="button" variant="outline" size="sm" asChild disabled={imageUploading}>
                      <label htmlFor="collection-image" className="cursor-pointer">{imageUploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}{imageUploading ? "Uploading..." : "Choose image"}</label>
                    </Button>
                    <input id="collection-image" type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={imageUploading} onChange={(event) => { void handleImageChange(event.target.files?.[0] || null); event.target.value = "" }} />
                    <p className="mt-1 truncate text-xs text-muted-foreground">{imageName ? `${imageName}${imageSizeKb !== null ? ` · ${imageSizeKb} KB` : ""}` : (form.imageUrl ? "Current collection image" : "PNG, JPEG or WebP. Large images are compressed automatically.")}</p>
                  </div>
                  {(imagePreview || form.imageUrl) && <Button type="button" variant="ghost" size="icon" disabled={imageUploading} onClick={removeCollectionImage} aria-label="Remove collection image"><X className="h-4 w-4" /></Button>}
                </div>
              </div>
              <div className="grid gap-2"><Label>Status</Label><Select value={form.status} onValueChange={(value: CollectionStatus) => setForm((current) => ({ ...current, status: value }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ACTIVE">Active</SelectItem><SelectItem value="INACTIVE">Inactive</SelectItem></SelectContent></Select></div>
              </div>
              {!editing && <div className="grid content-start gap-3 rounded-xl border bg-muted/20 p-4">
                <div className="flex items-center justify-between"><Label>Products *</Label><Badge variant="secondary">{form.productIds.length} selected</Badge></div>
                <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={productSearch} onChange={(event) => setProductSearch(event.target.value)} className="bg-background pl-9" aria-label="Search products" /></div>
                {productsLoading && <p className="text-xs text-muted-foreground">Loading products from the catalogue...</p>}
                {!productsLoading && products.length === 0 && <p className="text-xs text-muted-foreground">No products are available.</p>}
                {!productsLoading && products.length > 0 && <div className="max-h-[calc(100vh-260px)] space-y-2 overflow-y-auto pr-1">
                  {filteredProducts.map((product) => {
                    const selected = form.productIds.includes(product.id)
                    return <button key={product.id} type="button" onClick={() => toggleProduct(product.id)} className={`flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors ${selected ? "border-primary bg-primary/5" : "bg-background hover:bg-muted"}`}>
                      <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${selected ? "border-primary bg-primary text-primary-foreground" : "border-input"}`}>{selected && <CheckCircle2 className="h-4 w-4" />}</span>
                      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{product.name}</span>{product.variants?.length ? <span className="block text-xs text-muted-foreground">{product.variants.length} variants</span> : null}</span>
                    </button>
                  })}
                  {!filteredProducts.length && <p className="py-8 text-center text-sm text-muted-foreground">No matching products found.</p>}
                </div>}
              </div>}
            </div>
            <DialogFooter className={editing ? "" : "sticky bottom-0 border-t bg-background px-6 py-4"}><Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button><Button type="submit" disabled={saving || imageUploading}>{(saving || imageUploading) && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{imageUploading ? "Uploading Image" : editing ? "Save Changes" : "Create Collection"}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent><DialogHeader><DialogTitle>Delete Collection</DialogTitle><DialogDescription>Delete “{selected?.name}”? The collection will be removed from catalogue views, but its products will not be deleted.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setDeleteOpen(false)}>Cancel</Button><Button variant="destructive" disabled={saving} onClick={() => void deleteCollection()}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Delete Collection</Button></DialogFooter></DialogContent>
      </Dialog>
    </div>
  )
}
