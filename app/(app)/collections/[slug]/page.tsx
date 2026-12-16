"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import {
  ArrowLeft,
  Check,
  ChevronDown,
  GalleryVerticalEnd,
  ImageIcon,
  Loader2,
  Package,
  Pencil,
  Trash2,
  X,
} from "lucide-react"
import { apiFetch, apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { formatDisplayDate } from "@/lib/date"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useToast } from "@/components/ui/use-toast"

type ProductImage = {
  id?: string
  imageUrl?: string
  isThumbnail?: boolean
  sortOrder?: number
}

type CollectionProduct = {
  id: string
  name: string
  shortDescription?: string | null
  description?: string | null
  status?: string
  salesChannels?: string
  category?: {
    id?: string
    name?: string
    slug?: string
  } | null
  images?: ProductImage[]
}

type CollectionDetail = {
  id: string
  name: string
  slug: string
  description?: string | null
  metaTitle?: string | null
  metaDescription?: string | null
  focusKeywords?: string[] | string | null
  imageUrl?: string | null
  media?: Array<{
    publicUrl?: string | null
  }> | null
  status: "ACTIVE" | "INACTIVE"
  productCount: number
  products: CollectionProduct[]
  createdAt?: string
  updatedAt?: string
  createdBy?: { fullName?: string; phone?: string } | null
  updatedBy?: { fullName?: string; phone?: string } | null
}

type DropdownProduct = {
  id: string
  name: string
  variants: Array<{
    variantId: string
    name: string
    value: string
    availableQuantity: number
    reservedQuantity: number
  }>
}

const getMessage = (data: any, fallback: string) => data?.message || data?.error || fallback

export default function CollectionDetailsPage() {
  const params = useParams<{ slug: string }>()
  const slug = Array.isArray(params.slug) ? params.slug[0] : params.slug
  const [collection, setCollection] = useState<CollectionDetail | null>(null)
  const [availableProducts, setAvailableProducts] = useState<DropdownProduct[]>([])
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [productsLoading, setProductsLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [removeOpen, setRemoveOpen] = useState(false)
  const [productMenuOpen, setProductMenuOpen] = useState(false)
  const [removeMenuOpen, setRemoveMenuOpen] = useState(false)
  const [removeSelectedIds, setRemoveSelectedIds] = useState<string[]>([])
  const [removing, setRemoving] = useState(false)
  const { toast } = useToast()

  const loadCollection = useCallback(async () => {
    if (!slug) return
    setLoading(true)
    try {
      const response = await apiFetchDeduped(`${API_ROUTES.collections.base}/${encodeURIComponent(slug)}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(getMessage(data, "Failed to load collection"))
      const detail = data.collection || data.data || data
      setCollection({ ...detail, products: Array.isArray(detail.products) ? detail.products : [] })
    } catch (error) {
      toast({
        title: "Unable to load collection",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }, [slug, toast])

  useEffect(() => {
    void loadCollection()
  }, [loadCollection])

  const loadAvailableProducts = useCallback(async () => {
    setProductsLoading(true)
    try {
      const response = await apiFetch(`${API_ROUTES.products.base}/list`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(getMessage(data, "Failed to load products"))
      const products = Array.isArray(data.products) ? data.products : []
      setAvailableProducts(products.map((product: any) => ({
        id: product.productId || product.id || product._id,
        name: product.productName || product.name || "Unnamed product",
        variants: Array.isArray(product.variants) ? product.variants : [],
      })).filter((product: DropdownProduct) => product.id))
    } catch (error) {
      toast({
        title: "Unable to load products",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setProductsLoading(false)
    }
  }, [toast])

  const openProductEditor = () => {
    setSelectedIds([])
    setProductMenuOpen(false)
    setEditOpen(true)
    void loadAvailableProducts()
  }

  const openProductRemover = () => {
    setRemoveSelectedIds([])
    setRemoveMenuOpen(false)
    setRemoveOpen(true)
  }

  const allProducts = useMemo(() => {
    const existingIds = new Set(collection?.products.map((product) => product.id) || [])
    return availableProducts.filter((product) => !existingIds.has(product.id))
  }, [availableProducts, collection])

  const toggleProduct = (productId: string) => {
    setSelectedIds((current) => current.includes(productId)
      ? current.filter((id) => id !== productId)
      : [...current, productId])
  }

  const toggleRemovalProduct = (productId: string) => {
    setRemoveSelectedIds((current) => current.includes(productId)
      ? current.filter((id) => id !== productId)
      : [...current, productId])
  }

  const saveProducts = async () => {
    if (!collection) return
    const existingIds = collection.products.map((product) => product.id)
    const added = [...new Set(selectedIds)].filter((id) => !existingIds.includes(id))

    if (!added.length) {
      toast({ title: "No products selected", description: "Select at least one new product to add." })
      return
    }

    setSaving(true)
    try {
      const endpoint = `${API_ROUTES.collections.base}/${encodeURIComponent(collection.id)}/product`
      const response = await apiFetch(endpoint, { method: "POST", body: JSON.stringify({ product: added }) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(getMessage(data, "Failed to update collection products"))
      }
      toast({
        title: "Products added to collection",
        description: `${added.length} product${added.length === 1 ? "" : "s"} added.`,
      })
      setEditOpen(false)
      await loadCollection()
    } catch (error) {
      toast({
        title: "Unable to update products",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setSaving(false)
    }
  }

  const removeProducts = async () => {
    if (!collection || !removeSelectedIds.length) return
    const existingIds = new Set(collection.products.map((product) => product.id))
    const product = [...new Set(removeSelectedIds)].filter((id) => existingIds.has(id))
    if (!product.length) return

    setRemoving(true)
    try {
      const endpoint = `${API_ROUTES.collections.base}/${encodeURIComponent(collection.id)}/product`
      const response = await apiFetch(endpoint, { method: "DELETE", body: JSON.stringify({ product }) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(getMessage(data, "Failed to remove collection products"))
      toast({ title: "Products removed from collection", description: `${product.length} product${product.length === 1 ? "" : "s"} removed.` })
      setRemoveOpen(false)
      await loadCollection()
    } catch (error) {
      toast({ title: "Unable to remove products", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" })
    } finally {
      setRemoving(false)
    }
  }

  if (loading) {
    return <div className="flex min-h-[50vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
  }

  if (!collection) {
    return <div className="container mx-auto py-8"><Card><CardContent className="flex min-h-56 flex-col items-center justify-center gap-3 text-center"><GalleryVerticalEnd className="h-10 w-10 text-muted-foreground" /><h1 className="text-lg font-semibold">Collection not found</h1><Button asChild variant="outline"><Link href="/collections">Back to Collections</Link></Button></CardContent></Card></div>
  }

  const collectionImageUrl = collection.media?.find((item) => item.publicUrl)?.publicUrl || collection.imageUrl

  return (
    <div className="container mx-auto space-y-6 py-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Button asChild variant="ghost" size="sm" className="-ml-3 mb-2"><Link href="/collections"><ArrowLeft className="h-4 w-4" />Back to Collections</Link></Button>
          <div className="flex items-center gap-3"><h1 className="text-2xl font-bold">{collection.name}</h1><Badge variant={collection.status === "ACTIVE" ? "default" : "secondary"}>{collection.status === "ACTIVE" ? "Active" : "Inactive"}</Badge></div>
          <p className="mt-1 text-sm text-muted-foreground">{collection.slug}</p>
        </div>
        <div className="flex gap-2"><Button variant="outline" className="text-destructive hover:text-destructive" disabled={!collection.products.length} onClick={openProductRemover}><Trash2 className="mr-2 h-4 w-4" />Remove Products</Button><Button onClick={openProductEditor}><Pencil className="mr-2 h-4 w-4" />Add Products</Button></div>
      </div>

      <Card>
        <CardContent className="grid gap-6 p-6 md:grid-cols-[160px_1fr]">
          <div className="flex h-40 w-40 items-center justify-center overflow-hidden rounded-xl border bg-muted">
            {collectionImageUrl ? <img src={collectionImageUrl} alt={collection.name} className="h-full w-full object-cover" /> : <ImageIcon className="h-10 w-10 text-muted-foreground" />}
          </div>
          <div className="grid content-start gap-5 sm:grid-cols-2">
            <Detail label="Description" value={collection.description || "No description"} wide />
            <Detail label="Meta Title" value={collection.metaTitle || "-"} wide />
            <Detail label="Meta Description" value={collection.metaDescription || "-"} wide />
            {normalizeKeywords(collection.focusKeywords).length ? <Detail label="Focus Keywords" value={normalizeKeywords(collection.focusKeywords).join(", ")} wide /> : null}
            <Detail label="Products" value={String(collection.productCount ?? collection.products.length)} />
            <Detail label="Created by" value={collection.createdBy?.fullName || "N/A"} />
            <Detail label="Created" value={formatDate(collection.createdAt)} />
            <Detail label="Last updated" value={formatDate(collection.updatedAt)} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Products ({collection.products.length})</CardTitle></CardHeader>
        <CardContent>
          {collection.products.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{collection.products.map((product) => {
            const thumbnail = product.images?.find((image) => image.isThumbnail)?.imageUrl || product.images?.[0]?.imageUrl
            return <div key={product.id} className="flex gap-3 rounded-lg border p-3">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">{thumbnail ? <img src={thumbnail} alt={product.name} className="h-full w-full object-cover" /> : <Package className="h-5 w-5 text-muted-foreground" />}</div>
              <div className="min-w-0"><p className="truncate font-medium">{product.name}</p><p className="mt-1 truncate text-sm text-muted-foreground">{product.category?.name || "Uncategorized"}</p>{product.status && <Badge variant="outline" className="mt-2">{product.status}</Badge>}</div>
            </div>
          })}</div> : <div className="flex min-h-40 flex-col items-center justify-center text-center text-muted-foreground"><Package className="mb-2 h-8 w-8" /><p>No products in this collection.</p></div>}
        </CardContent>
      </Card>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader><DialogTitle>Add Products to Collection</DialogTitle><DialogDescription>Select products to add. Products already in this collection are excluded.</DialogDescription></DialogHeader>
          <div className="grid gap-3 py-4">
            <DropdownMenu open={productMenuOpen} onOpenChange={setProductMenuOpen}>
              <DropdownMenuTrigger asChild><Button type="button" variant="outline" className="w-full justify-between font-normal" disabled={productsLoading}>{productsLoading ? "Loading products..." : `${selectedIds.length} product${selectedIds.length === 1 ? "" : "s"} selected`}<ChevronDown className="h-4 w-4 opacity-50" /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-[var(--radix-dropdown-menu-trigger-width)] overflow-hidden p-0">
                <div className="max-h-64 overflow-y-auto p-1">
                  {allProducts.map((product) => <DropdownMenuCheckboxItem key={product.id} checked={selectedIds.includes(product.id)} onCheckedChange={() => toggleProduct(product.id)} onSelect={(event) => event.preventDefault()}><span className="min-w-0 flex-1 truncate">{product.name}</span>{selectedIds.includes(product.id) && <Check className="ml-2 h-4 w-4" />}</DropdownMenuCheckboxItem>)}
                  {!allProducts.length && <DropdownMenuItem disabled>No products available</DropdownMenuItem>}
                </div>
                <DropdownMenuSeparator className="m-0" />
                <div className="sticky bottom-0 bg-popover p-2"><Button type="button" size="sm" className="w-full" onClick={() => setProductMenuOpen(false)}>Select {selectedIds.length} product{selectedIds.length === 1 ? "" : "s"}</Button></div>
              </DropdownMenuContent>
            </DropdownMenu>
            {selectedIds.length > 0 && <div className="max-h-64 space-y-2 overflow-y-auto rounded-md border p-2"><p className="px-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Selected products</p>{selectedIds.map((productId) => {
              const product = allProducts.find((item) => item.id === productId)
              return <div key={productId} className="flex items-center justify-between rounded-md bg-muted/60 px-3 py-2"><div className="min-w-0"><p className="truncate text-sm font-medium">{product?.name || productId}</p><p className="text-xs text-muted-foreground">Will be added</p></div><Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={() => toggleProduct(productId)} aria-label={`Remove ${product?.name || "product"}`}><X className="h-4 w-4" /></Button></div>
            })}</div>}
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button><Button disabled={saving || selectedIds.length === 0} onClick={() => void saveProducts()}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Add Selected Products</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={removeOpen} onOpenChange={setRemoveOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader><DialogTitle>Remove Products from Collection</DialogTitle><DialogDescription>Select existing products to remove. Product records are not deleted.</DialogDescription></DialogHeader>
          <div className="grid gap-3 py-4">
            <DropdownMenu open={removeMenuOpen} onOpenChange={setRemoveMenuOpen}>
              <DropdownMenuTrigger asChild><Button type="button" variant="outline" className="w-full justify-between font-normal">{removeSelectedIds.length} product{removeSelectedIds.length === 1 ? "" : "s"} selected<ChevronDown className="h-4 w-4 opacity-50" /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-[var(--radix-dropdown-menu-trigger-width)] overflow-hidden p-0"><div className="max-h-64 overflow-y-auto p-1">{collection.products.map((product) => <DropdownMenuCheckboxItem key={product.id} checked={removeSelectedIds.includes(product.id)} onCheckedChange={() => toggleRemovalProduct(product.id)} onSelect={(event) => event.preventDefault()}><span className="min-w-0 flex-1 truncate">{product.name}</span>{removeSelectedIds.includes(product.id) && <Check className="ml-2 h-4 w-4" />}</DropdownMenuCheckboxItem>)}</div><DropdownMenuSeparator className="m-0" /><div className="sticky bottom-0 bg-popover p-2"><Button type="button" size="sm" className="w-full" onClick={() => setRemoveMenuOpen(false)}>Select {removeSelectedIds.length} product{removeSelectedIds.length === 1 ? "" : "s"}</Button></div></DropdownMenuContent>
            </DropdownMenu>
            {removeSelectedIds.length > 0 && <div className="max-h-64 space-y-2 overflow-y-auto rounded-md border p-2"><p className="px-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Products to remove</p>{removeSelectedIds.map((productId) => { const product = collection.products.find((item) => item.id === productId); return <div key={productId} className="flex items-center justify-between rounded-md bg-destructive/5 px-3 py-2"><p className="truncate text-sm font-medium">{product?.name || productId}</p><Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0 text-destructive hover:text-destructive" onClick={() => toggleRemovalProduct(productId)} aria-label={`Keep ${product?.name || "product"} in collection`}><X className="h-4 w-4" /></Button></div> })}</div>}
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setRemoveOpen(false)}>Cancel</Button><Button variant="destructive" disabled={removing || removeSelectedIds.length === 0} onClick={() => void removeProducts()}>{removing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Remove Selected Products</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Detail({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return <div className={wide ? "sm:col-span-2" : ""}><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p><p className="mt-1 text-sm">{value}</p></div>
}

function formatDate(value?: string) {
  return formatDisplayDate(value, "N/A")
}

function normalizeKeywords(value?: string[] | string | null) {
  if (Array.isArray(value)) return value.map((keyword) => String(keyword).trim()).filter(Boolean)
  return String(value || "").split(",").map((keyword) => keyword.trim()).filter(Boolean)
}
