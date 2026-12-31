"use client"

import Link from "next/link"
import { type ReactNode, useEffect, useState } from "react"
import { useParams } from "next/navigation"
import { ArrowLeft, Download, Loader2, Package, Pencil, Printer } from "lucide-react"

import AddProductPage from "../add/page"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { EmbeddedHtmlPreview, decodeRichTextEntities, isEmbeddedRichText, sanitizeEmbeddedRichTextHtml, sanitizeRichTextHtml } from "@/components/ui/rich-text-editor"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useApi } from "@/hooks/use-api"
import { apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { BRAND_NAME } from "@/lib/brand"
import { printBarcodeLabel } from "@/lib/barcode-print"
import { formatProductTags, formatVariantDimensions, formatVariantUnit, formatVariantWeight } from "@/lib/product-detail-display"

interface ProductDetail {
  id?: string
  name?: string
  slug?: string
  details?: string
  shortDescription?: string
  description?: string
  status?: string
  salesChannels?: string[]
  metaTitle?: string
  metaDescription?: string
  HSN?: string | null
  hsn?: string | null
  category?: { id?: string; name?: string }
  categories?: Array<{ id?: string; name?: string }>
  subCategory?: { id?: string; name?: string }
  subCategories?: Array<{ id?: string; name?: string }>
  productCategories?: Array<{ category?: { id?: string; name?: string } }>
  productSubCategories?: Array<{ subCategory?: { id?: string; name?: string } }>
  productTags?: Array<{ id?: string; name?: string }>
  tags?: Array<{ id?: string; name?: string }>
  gst?: { id?: string; name?: string; gstPercentage?: number | string } | null
  images?: Array<{ mediaUrl?: string; imageUrl?: string; sortOrder?: number; altText?: string; type?: string }>
  media?: Array<{ id?: string; mediaUrl?: string; imageUrl?: string; sortOrder?: number; altText?: string; type?: string; extension?: string; isThumbnail?: boolean }>
  focusKeywords?: string[]
  variants?: Array<{
    id?: string
    name?: string
    value?: string
    sku?: string
    barcode?: string
    barcodeMode?: string
    costPrice?: string | number
    sellingPrice?: string | number
    compareAtPrice?: string | number
    weight?: string | number
    length?: string | number
    width?: string | number
    height?: string | number
    unitType?: string
    unit?: string
    image?: string
    imageUrls?: string[]
    mediaIds?: string[]
    mediaVarient?: Array<{ id?: string; mediaUrl?: string; altText?: string; type?: string; extension?: string }>
    inventory?: { availableQuantity?: number; reservedQuantity?: number; reorderLevel?: number }
  }>
}

export default function ProductDetailsPage() {
  const params = useParams<{ id: string }>()
  const productId = Array.isArray(params.id) ? params.id[0] : params.id

  if (productId === "add-product") {
    return <AddProductPage />
  }

  return <ProductDetailsContent productId={productId} />
}

function ProductDetailsContent({ productId }: { productId: string }) {
  const [barcodeVariant, setBarcodeVariant] = useState<{ id: string; name: string; value: string; sku?: string; price?: string | number; barcodeMode?: string } | null>(null)
  const { data, loading, error, refetch } = useApi<ProductDetail | { product?: ProductDetail; data?: ProductDetail }>(
    `${API_ROUTES.products.base}/${encodeURIComponent(productId)}`
  )
  const response = data as { product?: ProductDetail; data?: ProductDetail } | null
  const product: ProductDetail | null = data ? response?.product || response?.data || (data as ProductDetail) : null
  const media = [...(product?.media || product?.images || [])]
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
    .map((item) => ({ url: item.mediaUrl || item.imageUrl || "", altText: item.altText || "", type: item.type || (item.mediaUrl?.toLowerCase().includes(".mp4") ? "VIDEO" : "IMAGE") }))
    .filter((item) => Boolean(item.url))
  const categoryNames = Array.from(new Set([
    product?.category?.name,
    ...(product?.categories || []).map((category) => category.name),
    ...(product?.productCategories || []).map((mapping) => mapping.category?.name),
  ].filter((name): name is string => Boolean(name))))
  const subCategoryNames = Array.from(new Set([
    product?.subCategory?.name,
    ...(product?.subCategories || []).map((subcategory) => subcategory.name),
    ...(product?.productSubCategories || []).map((mapping) => mapping.subCategory?.name),
  ].filter((name): name is string => Boolean(name))))
  const productTagNames = formatProductTags([...(product?.productTags || []), ...(product?.tags || [])])
  // Every variant normally shares one barcode mode, so it is shown once in the
  // column header. If a product ever mixes modes, list them rather than
  // implying a single one applies to the whole column.
  const barcodeModes = Array.from(new Set(
    (product?.variants || []).map((variant) => variant.barcodeMode).filter((mode): mode is string => Boolean(mode))
  ))

  if (loading) return <div className="flex min-h-[420px] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>

  if (error || !product) return <Card className="mx-auto mt-12 max-w-md text-center"><CardContent className="p-8"><Package className="mx-auto h-10 w-10 text-muted-foreground" /><h2 className="mt-3 text-lg font-semibold">Unable to load product</h2><p className="mt-1 text-sm text-muted-foreground">{error || "Product details were not found."}</p><Button className="mt-4" onClick={refetch}>Retry</Button></CardContent></Card>

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3"><Button size="icon" variant="outline" asChild><Link href="/products" aria-label="Back to products"><ArrowLeft className="h-4 w-4" /></Link></Button><div><h1 className="text-3xl font-bold tracking-tight">{product.name || "Product Details"}</h1><p className="text-muted-foreground">Product information and variants</p></div></div>
        <Button asChild><Link href={`/products/${encodeURIComponent(productId)}/edit`}><Pencil className="h-4 w-4" />Edit Product</Link></Button>
      </div>

      <Card>
        <CardHeader className="border-b pb-4"><CardTitle className="text-base">Product information</CardTitle></CardHeader>
        <CardContent className="space-y-6 pt-5">
          <section>
            <p className="mb-3 text-sm font-semibold">Overview</p>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Detail label="Product Name" value={product.name} />
              <Detail label="Slug" value={product.slug} />
              <Detail label={`Product Tags (${productTagNames.length})`} values={productTagNames} />
              <Detail label="Product Details" value={product.details} />
              <Detail label={`Categories (${categoryNames.length})`} values={categoryNames} />
              <Detail label={`Subcategories (${subCategoryNames.length})`} values={subCategoryNames} />
              <Detail label="Status" value={product.status?.replaceAll("_", " ")} />
              <Detail label="Sales Channels" value={product.salesChannels?.map(formatSalesChannel).join(", ")} />
              <Detail label="GST" value={product.gst ? `${product.gst.name || "GST"}${product.gst.gstPercentage !== undefined ? ` (${product.gst.gstPercentage}%)` : ""}` : "Not assigned"} />
              <Detail label="HSN" value={product.HSN ?? product.hsn ?? "Not assigned"} />
            </div>
          </section>

          <section className="border-t pt-5">
            <p className="mb-3 text-sm font-semibold">Description</p>
            <div className="grid gap-3 lg:grid-cols-2">
              <Detail label="Short Description" className="h-full"><RichDescription value={product.shortDescription} /></Detail>
              <Detail label="Description" className="h-full"><RichDescription value={product.description} /></Detail>
            </div>
          </section>

          <section className="border-t pt-5">
            <p className="mb-3 text-sm font-semibold">Search visibility</p>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              <Detail label="Focus Keywords" value={product.focusKeywords?.join(", ")} />
              <Detail label="Meta Title" value={product.metaTitle} />
              <Detail label="Meta Description" value={product.metaDescription} className="md:col-span-2 xl:col-span-1" />
            </div>
          </section>
        </CardContent>
      </Card>
      <Card className="overflow-hidden"><CardHeader><CardTitle>Product Variants</CardTitle></CardHeader><div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Image</TableHead><TableHead>Variant</TableHead><TableHead>Value</TableHead><TableHead>SKU</TableHead><TableHead>Unit</TableHead><TableHead>Weight</TableHead><TableHead>Dimensions</TableHead><TableHead className="text-right">Cost Price</TableHead><TableHead className="text-right">Selling Price</TableHead><TableHead className="text-right">Compare-at Price</TableHead><TableHead className="text-center">Available</TableHead><TableHead className="text-center">Reserved</TableHead><TableHead className="text-center">Low Stock</TableHead><TableHead className="text-right"><span className="inline-flex items-center gap-1.5">{barcodeModes.length ? <Badge className="shrink-0 font-semibold tracking-wide">{barcodeModes.join(" / ")}</Badge> : null}Barcodes</span></TableHead></TableRow></TableHeader><TableBody>
        {product.variants?.length ? product.variants.map((variant, index) => <TableRow key={variant.id || index}><TableCell><VariantMediaPreview name={`${variant.name || "Variant"} ${variant.value || ""}`} media={variant.mediaVarient || (variant.imageUrls?.length ? variant.imageUrls.map((mediaUrl) => ({ mediaUrl })) : variant.image ? [{ mediaUrl: variant.image }] : [])} /></TableCell><TableCell className="font-medium">{variant.name || "N/A"}</TableCell><TableCell>{variant.value || "N/A"}</TableCell><TableCell className="font-mono text-xs">{variant.sku || "N/A"}</TableCell><TableCell>{formatVariantUnit(variant)}</TableCell><TableCell>{formatVariantWeight(variant.weight)}</TableCell><TableCell className="whitespace-nowrap">{formatVariantDimensions(variant)}</TableCell><TableCell className="text-right">{formatMoney(variant.costPrice)}</TableCell><TableCell className="text-right">{formatMoney(variant.sellingPrice)}</TableCell><TableCell className="text-right">{formatMoney(variant.compareAtPrice)}</TableCell><TableCell className="text-center">{variant.inventory?.availableQuantity ?? 0}</TableCell><TableCell className="text-center">{variant.inventory?.reservedQuantity ?? 0}</TableCell><TableCell className="text-center">{variant.inventory?.reorderLevel ?? 0}</TableCell><TableCell className="text-right"><Button type="button" size="sm" variant="outline" onClick={() => variant.id && setBarcodeVariant({ id: variant.id, name: variant.name || "Variant", value: variant.value || "", sku: variant.sku, price: variant.sellingPrice, barcodeMode: variant.barcodeMode })} disabled={!variant.id}>Show barcodes</Button></TableCell></TableRow>) : <TableRow><TableCell colSpan={14} className="py-10 text-center text-muted-foreground">No variants found.</TableCell></TableRow>}
      </TableBody></Table></div></Card>

      <ProductMediaGrid productName={product.name || "Product"} media={media} />
      <VariantMediaGallery productName={product.name || "Product"} variants={product.variants || []} />

      <BarcodeSheet open={Boolean(barcodeVariant)} onOpenChange={(open) => !open && setBarcodeVariant(null)} variant={barcodeVariant} productName={product.name || "Product"} productDetails={product.details || product.shortDescription || ""} />
    </div>
  )
}

type ViewMedia = { url: string; altText?: string; type?: string }
type ProductVariant = NonNullable<ProductDetail["variants"]>[number]

function formatSalesChannel(value: string) {
  const normalized = value.trim().toLowerCase()
  if (normalized === "pos") return "POS"
  if (normalized === "website") return "Website"
  return value
}

function ProductMediaGrid({ productName, media }: { productName: string; media: ViewMedia[] }) {
  return <Card><CardHeader><CardTitle>Product Media</CardTitle></CardHeader><CardContent>{media.length ? <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8">{media.map((item, index) => <div key={`${item.url}-${index}`} className="overflow-hidden rounded-lg border bg-muted"><div className="aspect-[4/3] bg-slate-100">{item.type?.toUpperCase() === "VIDEO" ? <video src={item.url} controls className="h-full w-full object-cover" preload="metadata" /> : <img src={item.url} alt={item.altText || `${productName} media ${index + 1}`} className="h-full w-full object-cover" />}</div>{item.altText && <p className="truncate border-t px-2 py-1.5 text-xs text-muted-foreground">{item.altText}</p>}</div>)}</div> : <div className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-xl border border-dashed text-muted-foreground"><Package className="h-8 w-8" /><span className="text-sm">No media added</span></div>}</CardContent></Card>
}

function getVariantMedia(variant: ProductVariant): ViewMedia[] {
  const attachedMedia = variant.mediaVarient || []
  if (attachedMedia.length) return attachedMedia.map((item) => ({ url: item.mediaUrl || "", altText: item.altText || "", type: item.type || (item.mediaUrl?.toLowerCase().includes(".mp4") ? "VIDEO" : "IMAGE") })).filter((item) => Boolean(item.url))
  if (variant.imageUrls?.length) return variant.imageUrls.map((url) => ({ url, type: url.toLowerCase().includes(".mp4") ? "VIDEO" : "IMAGE" }))
  return variant.image ? [{ url: variant.image, type: variant.image.toLowerCase().includes(".mp4") ? "VIDEO" : "IMAGE" }] : []
}

function VariantMediaGallery({ productName, variants }: { productName: string; variants: ProductVariant[] }) {
  const variantsWithMedia = variants.map((variant) => ({ variant, media: getVariantMedia(variant) })).filter(({ media }) => media.length)
  if (!variantsWithMedia.length) return null

  return <Card><CardHeader><CardTitle>Variant Media</CardTitle></CardHeader><CardContent><div className="grid gap-4 lg:grid-cols-2">{variantsWithMedia.map(({ variant, media }, variantIndex) => <div key={variant.id || `${variant.name}-${variant.value}-${variantIndex}`} className="rounded-xl border bg-muted/20 p-3"><div className="mb-3 flex flex-wrap items-center gap-2"><p className="font-semibold">{variant.name || "Variant"}</p>{variant.value && <span className="rounded-full border bg-background px-2 py-0.5 text-xs font-medium">{variant.value}</span>}</div><div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">{media.map((item, mediaIndex) => <div key={`${item.url}-${mediaIndex}`} className="overflow-hidden rounded-md border bg-background"><div className="aspect-square bg-slate-100">{item.type?.toUpperCase() === "VIDEO" ? <video src={item.url} controls className="h-full w-full object-cover" preload="metadata" /> : <img src={item.url} alt={item.altText || `${productName} ${variant.name || "variant"} ${variant.value || ""} media ${mediaIndex + 1}`} className="h-full w-full object-cover" />}</div>{item.altText && <p className="truncate border-t px-2 py-1 text-xs text-muted-foreground">{item.altText}</p>}</div>)}</div></div>)}</div></CardContent></Card>
}

function VariantMediaPreview({ name, media }: { name: string; media: Array<{ mediaUrl?: string; altText?: string; type?: string }> }) {
  const current = media.find((item) => item.mediaUrl)
  if (!current?.mediaUrl) return <div className="flex h-14 w-14 items-center justify-center rounded-md border bg-muted text-muted-foreground"><Package className="h-5 w-5" /></div>
  return <div className="relative h-14 w-14">{current.type?.toUpperCase() === "VIDEO" ? <video src={current.mediaUrl} className="h-full w-full rounded-md border object-cover" muted /> : <img src={current.mediaUrl} alt={current.altText || `${name.trim()} image`} className="h-full w-full rounded-md border object-cover" />}{media.length > 1 && <span className="absolute -bottom-1 -right-1 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-medium text-primary-foreground">+{media.length - 1}</span>}</div>
}

type BarcodeRecord = { id?: string; value?: string; barcode?: string }
type BarcodeResponse = { barcodes?: BarcodeRecord[]; data?: BarcodeRecord[] | { barcodes?: BarcodeRecord[]; pagination?: { total?: number; pages?: number; totalPages?: number; currentPage?: number } }; total?: number; pages?: number; totalPages?: number; pagination?: { total?: number; pages?: number; totalPages?: number; currentPage?: number } }

function BarcodeSheet({ open, onOpenChange, variant, productName, productDetails }: { open: boolean; onOpenChange: (open: boolean) => void; variant: { id: string; name: string; value: string; sku?: string; price?: string | number; barcodeMode?: string } | null; productName: string; productDetails: string }) {
  const [page, setPage] = useState(1)
  const [barcodes, setBarcodes] = useState<BarcodeRecord[]>([])
  const [total, setTotal] = useState(0)
  const [pages, setPages] = useState(1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [searchInput, setSearchInput] = useState("")
  const [search, setSearch] = useState("")
  const [searchRequest, setSearchRequest] = useState(0)

  useEffect(() => { if (open) setPage(1) }, [open, variant?.id])
  useEffect(() => {
    if (!open || !variant?.id) return
    let active = true
    const loadBarcodes = async () => {
      setLoading(true); setError("")
      try {
        const query = new URLSearchParams({ page: String(page), itemPerPage: "20", productVariantId: variant.id })
        if (search) query.set("search", search)
        const response = await apiFetchDeduped(`${API_ROUTES.barcodes.base}?${query.toString()}`)
        const data: BarcodeResponse = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error((data as any)?.message || "Failed to load barcodes")
        const nested = data.data && !Array.isArray(data.data) ? data.data : undefined
        const rows = Array.isArray(data.barcodes) ? data.barcodes : Array.isArray(nested?.barcodes) ? nested.barcodes : Array.isArray(data.data) ? data.data : []
        const pagination = data.pagination || nested?.pagination || data
        if (!active) return
        setBarcodes(rows)
        setTotal(Number(pagination.total) || rows.length)
        setPages(Math.max(1, Number(pagination.pages || pagination.totalPages) || 1))
      } catch (requestError) {
        if (!active) return
        setBarcodes([]); setTotal(0); setPages(1)
        setError(requestError instanceof Error ? requestError.message : "Failed to load barcodes")
      } finally { if (active) setLoading(false) }
    }
    void loadBarcodes()
    return () => { active = false }
  }, [open, page, search, searchRequest, variant?.id])

  return <Sheet open={open} onOpenChange={onOpenChange}><SheetContent side="right" className="w-full overflow-y-auto sm:max-w-2xl"><SheetHeader><SheetTitle>Barcodes</SheetTitle><SheetDescription>{variant ? `${productName} · ${variant.name}${variant.value ? `: ${variant.value}` : ""}${variant.sku ? ` (${variant.sku})` : ""}` : "Product barcode labels"}</SheetDescription></SheetHeader><div className="mt-5 space-y-5"><div className="flex flex-wrap justify-end gap-2"><Input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { setPage(1); setSearch(searchInput.trim()); setSearchRequest((current) => current + 1) } }} placeholder="Search barcode number" className="w-full sm:w-64" /><Button type="button" size="sm" onClick={() => { setPage(1); setSearch(searchInput.trim()); setSearchRequest((current) => current + 1) }}>Search</Button>{searchInput && <Button type="button" size="sm" variant="outline" onClick={() => { setSearchInput(""); setSearch(""); setPage(1); setSearchRequest((current) => current + 1) }}>Reset</Button>}</div>{loading ? <div className="flex min-h-52 items-center justify-center text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin" />Loading barcodes…</div> : error ? <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div> : barcodes.length ? <div className="overflow-hidden rounded-lg border"><Table><TableHeader><TableRow><TableHead className="w-20">S. No.</TableHead><TableHead>Barcode number</TableHead><TableHead className="w-28 text-right">Actions</TableHead></TableRow></TableHeader><TableBody>{barcodes.map((barcode, index) => { const value = barcode.value || barcode.barcode; return <TableRow key={barcode.id || value || index}><TableCell>{(page - 1) * 20 + index + 1}</TableCell><TableCell className="font-mono text-sm">{value || "N/A"}</TableCell><TableCell><BarcodeGraphic value={value} productName={productName} productDetails={productDetails} price={variant?.price} /></TableCell></TableRow> })}</TableBody></Table></div> : <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">No barcodes found for this variant.</div>}</div>{!loading && !error && total > 0 && <SheetFooter className="mt-6 border-t pt-4"><p className="mr-auto text-sm text-muted-foreground">Page {page} of {pages}</p><Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</Button><Button type="button" variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage((current) => current + 1)}>Next</Button></SheetFooter>}</SheetContent></Sheet>
}

function BarcodeGraphic({ value, productName, productDetails, price }: { value?: string; productName: string; productDetails: string; price?: string | number }) {
  if (!value) return <span className="text-muted-foreground">N/A</span>
  const labelSvg = createBarcodeLabelSvg(value, productName, productDetails, price)

  const printBarcode = () => printBarcodeLabel({ value, labelSvg })

  const downloadPng = async () => {
    const image = new Image()
    const url = URL.createObjectURL(new Blob([labelSvg], { type: "image/svg+xml" }))
    image.onload = () => {
      const canvas = document.createElement("canvas")
      canvas.width = 1000
      canvas.height = 500
      const context = canvas.getContext("2d")
      if (!context) return
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      canvas.toBlob((blob) => blob && downloadBlob(blob, `${safeFileName(value)}-barcode.png`), "image/png")
    }
    image.src = url
  }

  return <div className="flex justify-end gap-1"><Button type="button" size="icon" variant="ghost" className="h-8 w-8" onClick={printBarcode} aria-label={`Print barcode ${value}`} title="Print barcode"><Printer className="h-4 w-4" /></Button><Button type="button" size="icon" variant="ghost" className="h-8 w-8" onClick={downloadPng} aria-label={`Download barcode ${value} as PNG`} title="Download PNG"><Download className="h-4 w-4" /></Button></div>
}

function createBarcodeLabelSvg(value: string, productName: string, productDetails: string, price?: string | number) {
  const bits = encodeCode128B(value)
  const labelWidth = 240
  const barWidth = 216 / bits.length
  const bars = bits.split("").map((bar, index) => bar === "1" ? `<rect x="${12 + index * barWidth}" y="52" width="${barWidth}" height="44" fill="#0f172a"/>` : "").join("")
  const labelName = escapeHtml(toTitleCase(productName).slice(0, 34))
  const labelDetails = escapeHtml(stripHtml(productDetails).replace(/\s+/g, " ").slice(0, 44))
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${labelWidth} 120" width="192" height="96" role="img" aria-label="Barcode label ${escapeHtml(value)}" style="display:block"><rect width="100%" height="100%" fill="white"/><text x="${labelWidth / 2}" y="13" text-anchor="middle" font-family="Georgia,'Times New Roman',serif" font-size="9" font-weight="700" fill="#000000">${BRAND_NAME}</text><text x="${labelWidth / 2}" y="29" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" font-weight="800" fill="#000000">${labelName}</text><text x="${labelWidth / 2}" y="43" text-anchor="middle" font-family="Arial,sans-serif" font-size="9.5" font-weight="700" fill="#000000">${labelDetails}</text>${bars}<text x="12" y="112" text-anchor="start" font-family="Arial,sans-serif" font-size="12" font-weight="700" fill="#000000" letter-spacing="1">${escapeHtml(value)}</text><text x="228" y="112" text-anchor="end" font-family="Arial,sans-serif" font-size="12" font-weight="700" fill="#000000">Price: ${escapeHtml(formatMoney(price))}</text></svg>`
}

function encodeCode128B(value: string) {
  const codes = Array.from(value).map((character) => character.charCodeAt(0))
  if (!codes.length || codes.some((code) => code < 32 || code > 126)) return ""

  const startCode = 104
  const dataCodes = codes.map((code) => code - 32)
  const checksum = (startCode + dataCodes.reduce((total, code, index) => total + code * (index + 1), 0)) % 103
  return [startCode, ...dataCodes, checksum, 106].map((code) => CODE128_PATTERNS[code]).join("")
}

const CODE128_PATTERNS = [
  "11011001100", "11001101100", "11001100110", "10010011000", "10010001100", "10001001100", "10011001000", "10011000100", "10001100100", "11001001000",
  "11001000100", "11000100100", "10110011100", "10011011100", "10011001110", "10111001100", "10011101100", "10011100110", "11001110010", "11001011100",
  "11001001110", "11011100100", "11001110100", "11101101110", "11101001100", "11100101100", "11100100110", "11101100100", "11100110100", "11100110010",
  "11011011000", "11011000110", "11000110110", "10100011000", "10001011000", "10001000110", "10110001000", "10001101000", "10001100010", "11010001000",
  "11000101000", "11000100010", "10110111000", "10110001110", "10001101110", "10111011000", "10111000110", "10001110110", "11101110110", "11010001110",
  "11000101110", "11011101000", "11011100010", "11011101110", "11101011000", "11101000110", "11100010110", "11101101000", "11101100010", "11100011010",
  "11101111010", "11001000010", "11110001010", "10100110000", "10100001100", "10010110000", "10010000110", "10000101100", "10000100110", "10110010000",
  "10110000100", "10011010000", "10011000010", "10000110100", "10000110010", "11000010010", "11001010000", "11110111010", "11000010100", "10001111010",
  "10100111100", "10010111100", "10010011110", "10111100100", "10011110100", "10011110010", "11110100100", "11110010100", "11110010010", "11011011110",
  "11011110110", "11110110110", "10101111000", "10100011110", "10001011110", "10111101000", "10111100010", "11110101000", "11110100010", "10111011110",
  "10111101110", "11101011110", "11110101110", "11010000100", "11010010000", "11010011100", "1100011101011",
]

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

const safeFileName = (value: string) => value.replace(/[^a-z0-9_-]+/gi, "-")
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[character] || character)
const toTitleCase = (value: string) => value.toLocaleLowerCase("en-IN").replace(/\b[\p{L}\p{N}]/gu, (character) => character.toLocaleUpperCase("en-IN"))

function RichDescription({ value }: { value?: string }) {
  const raw = value || ""
  if (isEmbeddedRichText(raw)) {
    return <div className="mt-2"><EmbeddedHtmlPreview value={sanitizeEmbeddedRichTextHtml(decodeRichTextEntities(raw))} /></div>
  }
  const html = sanitizeRichTextHtml(raw)
  if (!html) return <p className="mt-1 text-sm font-medium">N/A</p>

  return <div className="mt-2 max-h-80 overflow-y-auto pr-2 text-sm leading-6 [&_a]:text-blue-600 [&_a]:underline [&_blockquote]:my-3 [&_blockquote]:border-l-4 [&_blockquote]:pl-4 [&_blockquote]:italic [&_h1]:my-4 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:my-3 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:my-3 [&_h3]:text-lg [&_h3]:font-semibold [&_h4]:my-2 [&_h4]:font-semibold [&_hr]:my-4 [&_img]:my-3 [&_img]:max-w-full [&_img]:rounded-lg [&_ol]:ml-6 [&_ol]:list-decimal [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-slate-950 [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-slate-50 [&_ul]:ml-6 [&_ul]:list-disc [&_table]:my-4 [&_table]:w-full [&_table]:border-collapse [&_caption]:my-2 [&_caption]:text-sm [&_caption]:text-muted-foreground [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-100 [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-semibold [&_td]:border [&_td]:border-slate-300 [&_td]:px-2 [&_td]:py-1.5 [&_td]:align-top" dangerouslySetInnerHTML={{ __html: html }} />
}

function Detail({ label, value, values, children, className = "", valueClassName = "" }: { label: string; value?: string; values?: string[]; children?: ReactNode; className?: string; valueClassName?: string }) {
  const displayValues = values?.filter(Boolean) || []

  return <div className={`min-w-0 rounded-lg border bg-muted/20 p-3 ${className}`}><p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>{children || (values ? displayValues.length ? <div className="mt-2 flex max-h-24 flex-wrap content-start gap-1.5 overflow-y-auto pr-1">{displayValues.map((item) => <span key={item} className="max-w-full truncate rounded-md border bg-background px-2 py-1 text-xs font-medium" title={item}>{item}</span>)}</div> : <p className="mt-1 text-sm font-medium">N/A</p> : <p className={`mt-1 whitespace-pre-wrap break-words text-sm font-medium leading-5 ${valueClassName}`}>{value || "N/A"}</p>)}</div>
}

function stripHtml(value?: string) {
  if (!value) return "N/A"

  let readableValue = value
  for (let index = 0; index < 2; index += 1) {
    const document = new DOMParser().parseFromString(readableValue, "text/html")
    document.querySelectorAll("br").forEach((element) => element.replaceWith("\n"))
    document.querySelectorAll("p, div, li, h1, h2, h3, h4, h5, h6").forEach((element) => element.append("\n"))
    const decodedValue = document.body.textContent || ""
    if (decodedValue === readableValue) break
    readableValue = decodedValue
  }

  return readableValue
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim() || "N/A"
}

function formatMoney(value?: string | number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(value) || 0)
}
