"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Check, ImageIcon, Loader2, Plus, Search, Upload, X } from "lucide-react"
import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { uploadMediaFile } from "@/lib/media-upload"
import { compressImageToWebP } from "@/lib/image-compression"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/components/ui/use-toast"

type Product = { id: string; name: string; variants?: unknown[] }
type CollectionStatus = "ACTIVE" | "INACTIVE"

const messageOf = (data: any, fallback: string) => data?.message || data?.error || data?.details?.message || fallback

const parseFocusKeywords = (value: string) => value.split(",").map((keyword) => keyword.trim()).filter(Boolean)

export default function AddCollectionPage() {
  const router = useRouter()
  const { toast } = useToast()
  const [form, setForm] = useState({ name: "", description: "", metaTitle: "", metaDescription: "", mediaId: "", imageUrl: "", status: "ACTIVE" as CollectionStatus, productIds: [] as string[], focusKeywords: "" })
  const [products, setProducts] = useState<Product[]>([])
  const [productSearch, setProductSearch] = useState("")
  const [loadingProducts, setLoadingProducts] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [imageName, setImageName] = useState("")

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const response = await apiFetch(`${API_ROUTES.products.base}/list`)
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(messageOf(data, "Failed to load products"))
        const list = Array.isArray(data.products) ? data.products : []
        if (active) setProducts(list.map((product: any) => ({ id: product.productId || product.id || product._id, name: product.productName || product.name || "Unnamed product", variants: Array.isArray(product.variants) ? product.variants : [] })).filter((product: Product) => product.id))
      } catch (error) {
        toast({ title: "Unable to load products", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" })
      } finally {
        if (active) setLoadingProducts(false)
      }
    }
    void load()
    return () => { active = false }
  }, [toast])

  const filteredProducts = useMemo(() => {
    const query = productSearch.trim().toLowerCase()
    return query ? products.filter((product) => product.name.toLowerCase().includes(query)) : products
  }, [productSearch, products])

  const toggleProduct = (id: string) => setForm((current) => ({ ...current, productIds: current.productIds.includes(id) ? current.productIds.filter((item) => item !== id) : [...current.productIds, id] }))

  const uploadImage = async (file: File | null) => {
    if (!file) return
    setUploading(true)
    try {
      const uploaded = await uploadMediaFile(await compressImageToWebP(file))
      setForm((current) => ({ ...current, mediaId: uploaded.mediaId, imageUrl: uploaded.publicUrl }))
      setImageName(uploaded.file.name)
      toast({ title: "Image uploaded", description: "The collection image is ready." })
    } catch (error) {
      toast({ title: "Unable to upload image", description: error instanceof Error ? error.message : "Please choose the image again.", variant: "destructive" })
    } finally {
      setUploading(false)
    }
  }

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!form.name.trim()) return toast({ title: "Collection name is required", variant: "destructive" })
    if (!form.productIds.length) return toast({ title: "Select at least one product", variant: "destructive" })
    setSaving(true)
    try {
      const response = await apiFetch(API_ROUTES.collections.base, {
        method: "POST",
        body: JSON.stringify({ name: form.name.trim(), description: form.description.trim() || undefined, metaTitle: form.metaTitle.trim() || undefined, metaDescription: form.metaDescription.trim() || undefined, mediaId: form.mediaId || undefined, status: form.status, products: form.productIds.map((productId) => ({ productId })), focusKeywords: parseFocusKeywords(form.focusKeywords) }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(messageOf(data, "Failed to create collection"))
      toast({ title: "Collection created", description: data.message || "The collection was created successfully." })
      router.push("/collections")
    } catch (error) {
      toast({ title: "Unable to create collection", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" })
    } finally {
      setSaving(false)
    }
  }

  return <form onSubmit={save} className="container mx-auto space-y-6 py-6">
    <div className="flex flex-col gap-4 border-b pb-5 sm:flex-row sm:items-center sm:justify-between">
      <div><Button asChild variant="ghost" size="sm" className="-ml-3 mb-2"><Link href="/collections"><ArrowLeft className="h-4 w-4" />Back to Collections</Link></Button><h1 className="text-2xl font-bold">Add Collection</h1><p className="text-sm text-muted-foreground">Create a collection and choose its products.</p></div>
      <div className="flex gap-2"><Button asChild type="button" variant="outline"><Link href="/collections">Cancel</Link></Button><Button type="submit" disabled={saving || uploading}>{saving && <Loader2 className="h-4 w-4 animate-spin" />}Create Collection</Button></div>
    </div>

    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(420px,.9fr)]">
      <Card><CardHeader><CardTitle>Collection Details</CardTitle></CardHeader><CardContent className="grid gap-5">
        <div className="grid gap-2"><Label htmlFor="name">Name *</Label><Input id="name" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} /></div>
        <div className="grid gap-2"><Label htmlFor="description">Description</Label><Textarea id="description" value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} /></div>
        <div className="grid gap-2"><Label htmlFor="meta-title">Meta Title</Label><Input id="meta-title" value={form.metaTitle} onChange={(event) => setForm((current) => ({ ...current, metaTitle: event.target.value }))} /></div>
        <div className="grid gap-2"><Label htmlFor="meta-description">Meta Description</Label><Textarea id="meta-description" value={form.metaDescription} onChange={(event) => setForm((current) => ({ ...current, metaDescription: event.target.value }))} /></div>
        <div className="grid gap-2"><Label htmlFor="focus-keywords">Focus Keywords</Label><Input id="focus-keywords" value={form.focusKeywords} placeholder="e.g. bridal pearls, wedding jewellery" onChange={(event) => setForm((current) => ({ ...current, focusKeywords: event.target.value }))} /><p className="text-xs text-muted-foreground">Separate keywords with commas.</p></div>
        <div className="grid gap-2"><Label>Status</Label><Select value={form.status} onValueChange={(status: CollectionStatus) => setForm((current) => ({ ...current, status }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ACTIVE">Active</SelectItem><SelectItem value="INACTIVE">Inactive</SelectItem></SelectContent></Select></div>
        <div className="grid gap-2"><Label>Collection image</Label><div className="flex items-center gap-3 rounded-lg border p-3"><div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-md border bg-muted">{form.imageUrl ? <img src={form.imageUrl} alt="Collection preview" className="h-full w-full object-cover" /> : <ImageIcon className="h-6 w-6 text-muted-foreground" />}</div><div className="min-w-0 flex-1"><Button type="button" variant="outline" asChild disabled={uploading}><label htmlFor="image" className="cursor-pointer">{uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}{uploading ? "Uploading" : "Choose image"}</label></Button><input id="image" type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={uploading} onChange={(event) => { void uploadImage(event.target.files?.[0] || null); event.target.value = "" }} />{imageName && <p className="mt-1 truncate text-xs text-muted-foreground">{imageName}</p>}</div>{form.imageUrl && <Button type="button" variant="ghost" size="icon" onClick={() => { setForm((current) => ({ ...current, mediaId: "", imageUrl: "" })); setImageName("") }}><X className="h-4 w-4" /></Button>}</div></div>
      </CardContent></Card>

      <Card className="self-start"><CardHeader><div className="flex items-center justify-between"><CardTitle>Products</CardTitle><Badge variant="secondary">{form.productIds.length} selected</Badge></div></CardHeader><CardContent className="space-y-3">
        <div className="sticky top-0 z-10 space-y-3 bg-card pb-2"><div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={productSearch} onChange={(event) => setProductSearch(event.target.value)} className="pl-9" aria-label="Search products" /></div><Button type="button" className="w-full" disabled={!form.productIds.length} onClick={() => toast({ title: "Products added", description: `${form.productIds.length} products will be included in this collection.` })}><Plus className="h-4 w-4" />Add {form.productIds.length || "Selected"} Products</Button></div>
        {loadingProducts ? <div className="flex min-h-40 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin" /></div> : <div className="max-h-[60vh] space-y-2 overflow-y-auto pr-1">{filteredProducts.map((product) => { const selected = form.productIds.includes(product.id); return <button key={product.id} type="button" onClick={() => toggleProduct(product.id)} className={`flex w-full items-center gap-3 rounded-lg border p-3 text-left ${selected ? "border-primary bg-primary/5" : "hover:bg-muted"}`}><span className={`flex h-5 w-5 items-center justify-center rounded border ${selected ? "border-primary bg-primary text-primary-foreground" : "border-input"}`}>{selected && <Check className="h-4 w-4" />}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{product.name}</span>{product.variants?.length ? <span className="text-xs text-muted-foreground">{product.variants.length} variants</span> : null}</span></button>})}{!filteredProducts.length && <p className="py-8 text-center text-sm text-muted-foreground">No matching products found.</p>}</div>}
      </CardContent></Card>
    </div>
  </form>
}
