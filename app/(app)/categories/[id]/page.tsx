"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, Eye, ImageIcon, Loader2, Package, Tag } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useToast } from "@/components/ui/use-toast"
import { apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { formatDisplayDate } from "@/lib/date"
import { CategoryFormPage } from "@/components/categories/category-form-page"

type SubCategory = { id: string; name: string; slug?: string; metaTitle?: string; metaDescription?: string; imageUrl?: string }
type Category = { id: string; name: string; slug?: string; description?: string; metaTitle?: string; metaDescription?: string; status?: string; createdAt?: string; updatedAt?: string; imageUrl?: string; focusKeywords?: string[]; subCategories?: SubCategory[]; products?: unknown[] }
type Product = { id: string; name: string; imageUrl?: string; status?: string; variantCount?: number; totalStock?: number }

const normalizeProduct = (product: any): Product => ({
  id: product.id || product._id || product.productId || "",
  name: product.name || product.productName || "Unnamed product",
  imageUrl: product.imageUrl || product.images?.[0]?.imageUrl,
  status: product.status,
  variantCount: Number(product.variantCount) || product.variants?.length || 0,
  totalStock: Number(product.totalStock ?? product.inventory?.availableQuantity) || 0,
})

export default function CategoryDetailsPage() {
  const params = useParams<{ id: string }>()
  const categoryId = Array.isArray(params.id) ? params.id[0] : params.id
  const isCreateRoute = categoryId === "new-category"
  const { toast } = useToast()
  const [category, setCategory] = useState<Category | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const loadCategory = useCallback(async () => {
    if (!categoryId || isCreateRoute) return
    setLoading(true)
    setError("")
    try {
      const response = await apiFetchDeduped(`${API_ROUTES.categories.base}/${encodeURIComponent(categoryId)}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data?.message || data?.error || "Failed to load category")
      const result = data.category || data.data || data
      setCategory({ ...result, id: result.id || categoryId, imageUrl: result.imageUrl || result.mediaUrl || "", focusKeywords: parseFocusKeywords(result.focusKeywords ?? result.seo?.focusKeywords), subCategories: Array.isArray(result.subCategories) ? result.subCategories.map((sub: Record<string, unknown>) => ({ id: sub.id as string || sub._id as string, name: (sub.name as string) || "", slug: sub.slug as string | undefined, metaTitle: sub.metaTitle as string | undefined, metaDescription: sub.metaDescription as string | undefined, imageUrl: (sub.imageUrl as string) || (sub.mediaUrl as string) || "" })) : [], products: Array.isArray(result.products) ? result.products : [] })
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : "Failed to load category"
      setError(message)
      toast({ title: "Unable to load category", description: message, variant: "destructive" })
    } finally {
      setLoading(false)
    }
  }, [categoryId, isCreateRoute, toast])

  useEffect(() => {
    void loadCategory()
  }, [loadCategory])

  if (isCreateRoute) return <CategoryFormPage mode="create" />

  if (loading) return <div className="flex min-h-[420px] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
  if (error || !category) return <Card className="mx-auto mt-12 max-w-md text-center"><CardContent className="p-8"><Tag className="mx-auto h-10 w-10 text-muted-foreground" /><h1 className="mt-3 text-lg font-semibold">Category not found</h1><p className="mt-1 text-sm text-muted-foreground">{error || "The selected category was not found."}</p><Button className="mt-4" asChild variant="outline"><Link href="/categories">Back to Categories</Link></Button></CardContent></Card>

  const products = (category.products || []).map(normalizeProduct).filter((product) => product.id)

  return <div className="space-y-6 pb-10">
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><Button size="icon" variant="outline" asChild><Link href="/categories" aria-label="Back to categories"><ArrowLeft className="h-4 w-4" /></Link></Button>{category.imageUrl && <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted"><img src={category.imageUrl} alt={category.name} className="h-full w-full object-cover" /></div>}<div><div className="flex flex-wrap items-center gap-2"><h1 className="text-3xl font-bold tracking-tight">{category.name}</h1><Badge variant={category.status === "ACTIVE" ? "default" : "secondary"}>{category.status || "INACTIVE"}</Badge></div><p className="text-muted-foreground">Category details, subcategories, and products.</p></div></div></div>

    <Card><CardContent className="grid content-start gap-5 p-6 sm:grid-cols-2 xl:grid-cols-3"><Detail label="Category Name" value={category.name} /><Detail label="Slug" value={category.slug || "-"} /><Detail label="Subcategories" value={String(category.subCategories?.length || 0)} /><Detail label="Products" value={String(products.length)} /><Detail label="Created" value={formatDate(category.createdAt)} /><Detail label="Last Updated" value={formatDate(category.updatedAt)} /><Detail label="Description" value={category.description || "No description"} wide /><Detail label="Meta Title" value={category.metaTitle || "-"} wide /><Detail label="Meta Description" value={category.metaDescription || "-"} wide />{category.focusKeywords?.length ? <Detail label="Focus Keywords" value={category.focusKeywords.join(", ")} wide /> : null}</CardContent></Card>

    <Card><CardHeader><CardTitle>Subcategories ({category.subCategories?.length || 0})</CardTitle></CardHeader><CardContent>{category.subCategories?.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{category.subCategories.map((subcategory) => <div key={subcategory.id} className="rounded-lg border p-3"><div className="flex items-center gap-3"><div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">{subcategory.imageUrl ? <img src={subcategory.imageUrl} alt={subcategory.name} className="h-full w-full object-cover" /> : <ImageIcon className="h-5 w-5 text-muted-foreground" />}</div><div className="min-w-0"><p className="truncate font-medium">{subcategory.name}</p><p className="truncate text-xs text-muted-foreground">{subcategory.slug || "No slug"}</p></div></div>{(subcategory.metaTitle || subcategory.metaDescription) ? <div className="mt-2 space-y-1 border-t pt-2"><p className="text-xs text-muted-foreground"><span className="font-medium">Meta Title:</span> {subcategory.metaTitle || "-"}</p><p className="text-xs text-muted-foreground"><span className="font-medium">Meta Description:</span> {subcategory.metaDescription || "-"}</p></div> : null}</div>)}</div> : <EmptySection icon={<Tag className="h-8 w-8" />} text="No subcategories added under this category." />}</CardContent></Card>

    <Card className="overflow-hidden"><CardHeader><CardTitle>Products ({products.length})</CardTitle></CardHeader>{products.length ? <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Image</TableHead><TableHead>Product</TableHead><TableHead className="text-center">Variants</TableHead><TableHead className="text-center">Stock</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Action</TableHead></TableRow></TableHeader><TableBody>{products.map((product) => <TableRow key={product.id}><TableCell><div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-md border bg-muted">{product.imageUrl ? <img src={product.imageUrl} alt={product.name} className="h-full w-full object-cover" /> : <Package className="h-5 w-5 text-muted-foreground" />}</div></TableCell><TableCell className="font-medium">{product.name}</TableCell><TableCell className="text-center">{product.variantCount || 0}</TableCell><TableCell className="text-center">{product.totalStock || 0}</TableCell><TableCell><Badge variant="outline">{product.status || "N/A"}</Badge></TableCell><TableCell className="text-right"><Button size="sm" variant="ghost" asChild><Link href={`/products/${encodeURIComponent(product.id)}`}><Eye className="h-4 w-4" />View</Link></Button></TableCell></TableRow>)}</TableBody></Table></div> : <CardContent><EmptySection icon={<Package className="h-8 w-8" />} text="No products found in this category." /></CardContent>}</Card>
  </div>
}

function Detail({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return <div className={wide ? "sm:col-span-2 xl:col-span-3" : ""}><p className="text-xs font-medium uppercase text-muted-foreground">{label}</p><p className="mt-1 break-words text-sm font-medium">{value}</p></div>
}

function EmptySection({ icon, text }: { icon: React.ReactNode; text: string }) {
  return <div className="flex min-h-36 flex-col items-center justify-center rounded-lg border border-dashed text-center text-muted-foreground">{icon}<p className="mt-2 text-sm">{text}</p></div>
}

function formatDate(value?: string) {
  return formatDisplayDate(value, "-")
}

function parseFocusKeywords(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((keyword) => String(keyword).trim()).filter(Boolean)
  }
  if (typeof value === "string") {
    return value.split(",").map((keyword) => keyword.trim()).filter(Boolean)
  }
  return []
}
