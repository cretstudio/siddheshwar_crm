"use client"

import { useCallback, useEffect, useState, useRef } from "react"
import type React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Checkbox } from "@/components/ui/checkbox"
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Plus,
  Search,
  Package,
  Play,
  UploadCloud,
  Loader2,
  RefreshCw,
  Eye,
  MoreHorizontal,
  Pencil,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  RotateCcw,
} from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { apiFetch, apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { TablePagination } from "@/components/table-pagination"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
import { EmbeddedHtmlPreview, decodeRichTextEntities, isEmbeddedRichText, sanitizeEmbeddedRichTextHtml, sanitizeRichTextHtml } from "@/components/ui/rich-text-editor"
import { isVideoMedia } from "@/lib/media"
import { fetchAllPages } from "@/lib/fetch-all-pages"

interface Product {
  _id: string
  name: string
  shortDescription?: string
  description?: string
  HSN?: string | null
  sku: string
  barcode: string
  category: { _id: string; name: string }
  brand: string
  costPrice: number
  sellingPrice: number
  compareAtPrice?: number
  tax?: number
  discountPrice?: number
  batchNumber?: string
  currentStock: number
  reservedStock?: number
  minStockLevel: number
  variantCount: number
  totalStock: number
  isActive: boolean
  status?: string
  createdAt: string
  image?: string
  imageUrl?: string
  imageType?: string
  images?: string[]
  salesChannels?: {
    website?: boolean
    app?: boolean
    pos?: boolean
  }
  visibility?: {
    website?: boolean
    pos?: boolean
  }
  variants?: Array<{
    id?: string
    name?: string
    optionValue?: string
    sku?: string
    barcode?: string
    compareAtPrice?: number
    costPrice?: number
    lowStockAlert?: number
    price?: number
    stock?: number
    color?: string
    size?: string
    length?: string
    weight?: string
    qualityGrade?: string
    image?: string
  }>
  seo?: {
    metaTitle?: string
    pageTitle?: string
    metaDescription?: string
    slug?: string
  }
}

interface ApiProduct {
  id?: string
  imageUrl?: string | null
  categoryId?: string
  sku?: string
  name?: string
  shortDescription?: string
  description?: string
  salesChannels?: string[]
  metaTitle?: string
  metaDescription?: string
  HSN?: string | null
  slug?: string
  costPrice?: string | number
  sellingPrice?: string | number
  discountPrice?: string | number
  tax?: string | number
  batchNumber?: string
  barcode?: string
  status?: string
  createdAt?: string
  categoryName?: string
  category?: { id?: string; name?: string }
  subCategory?: { id?: string; name?: string }
  media?: Array<{ mediaUrl?: string; imageUrl?: string; sortOrder?: number; type?: string; mediaType?: string; mimeType?: string }>
  images?: Array<{ imageUrl?: string; mediaUrl?: string; sortOrder?: number; type?: string; mediaType?: string; mimeType?: string }>
  variants?: Array<{
    id?: string
    name?: string
    value?: string
    variantName?: string
    sku?: string
    barcode?: string
    price?: string | number
    sellingPrice?: string | number
    discountPrice?: string | number
    compareAtPrice?: string | number
    costPrice?: string | number
    stock?: number
    lowStockAlert?: number
    color?: string
    size?: string
    length?: string
    weight?: string
    qualityGrade?: string
    image?: string
    mediaVarient?: Array<{ mediaUrl?: string; type?: string }>
    inventory?: {
      availableQuantity?: number
      reservedQuantity?: number
      reorderLevel?: number
    }
  }>
  inventory?: {
    availableQuantity?: number
    reservedQuantity?: number
    reorderLevel?: number
  }
  variantCount?: number
  totalStock?: number
}

interface CategoryOption {
  id: string
  name: string
  categoryId: string
  categoryName: string
}

const productStatusMeta = (status?: string) => {
  const normalizedStatus = status || "INACTIVE"

  if (normalizedStatus === "ACTIVE") {
    return {
      label: "Active",
      className: "border-emerald-200 bg-emerald-50 text-emerald-700",
      dotClassName: "bg-emerald-500",
    }
  }

  if (normalizedStatus === "DRAFT") {
    return {
      label: "Drafted",
      className: "border-amber-200 bg-amber-50 text-amber-700",
      dotClassName: "bg-amber-500",
    }
  }

  if (normalizedStatus === "OUT_OF_STOCK") {
    return {
      label: "Out of Stock",
      className: "border-red-200 bg-red-50 text-red-700",
      dotClassName: "bg-red-500",
    }
  }

  return {
    label: normalizedStatus.replaceAll("_", " ").toLowerCase().replace(/^./, (letter) => letter.toUpperCase()),
    className: "border-slate-200 bg-slate-50 text-slate-600",
    dotClassName: "bg-slate-400",
  }
}

const normalizeProduct = (product: ApiProduct, index: number): Product => {
  const productMedia = [...(product.media || product.images || [])]
    .sort((first, second) => (first.sortOrder || 0) - (second.sortOrder || 0))
  const productImages = productMedia
    .map((image) => image.mediaUrl || image.imageUrl || "")
    .filter(Boolean)
  const firstProductMedia = productMedia.find((media) => Boolean(media.mediaUrl || media.imageUrl))

  return {
    _id: product.id || `product-${index + 1}`,
    name: product.name?.trim() || `Product ${index + 1}`,
    shortDescription: product.shortDescription || "",
    description: product.description || "",
    HSN: product.HSN || null,
    sku: product.sku || "",
    barcode: product.barcode || "",
    category: {
      _id: product.categoryId || product.subCategory?.id || product.category?.id || "",
      name: product.categoryName || product.subCategory?.name || product.category?.name || "N/A",
    },
    brand: "",
    costPrice: Number(product.costPrice) || 0,
    sellingPrice: Number(product.sellingPrice) || 0,
    compareAtPrice: Number(product.discountPrice) || 0,
    tax: Number(product.tax) || 0,
    discountPrice: Number(product.discountPrice) || 0,
    batchNumber: product.batchNumber || "",
    currentStock: Number(product.totalStock ?? product.inventory?.availableQuantity) || 0,
    reservedStock: product.inventory?.reservedQuantity || 0,
    minStockLevel: product.inventory?.reorderLevel || 0,
    isActive: product.status === "ACTIVE",
    status: product.status || "INACTIVE",
    createdAt: product.createdAt || new Date().toISOString(),
    imageUrl: product.imageUrl || productImages[0],
    imageType: product.imageUrl ? undefined : firstProductMedia?.type || firstProductMedia?.mediaType || firstProductMedia?.mimeType,
    images: product.imageUrl ? [product.imageUrl, ...productImages.filter((image) => image !== product.imageUrl)] : productImages,
    salesChannels: {
      website: product.salesChannels?.includes("website") || false,
      pos: product.salesChannels?.includes("pos") || false,
    },
    seo: {
      metaTitle: product.metaTitle || "",
      metaDescription: product.metaDescription || "",
      slug: product.slug || "",
    },
    variantCount: Number(product.variantCount) || (product.variants?.length || 0),
    totalStock: Number(product.totalStock) || product.inventory?.availableQuantity || 0,
    variants: (product.variants || []).map((variant) => ({
      id: variant.id,
      name: variant.name || variant.variantName,
      optionValue: variant.value || variant.variantName,
      sku: variant.sku,
      barcode: variant.barcode || "",
      price: Number(variant.sellingPrice ?? variant.price) || 0,
      compareAtPrice: Number(variant.compareAtPrice ?? variant.discountPrice) || 0,
      costPrice: Number(variant.costPrice) || 0,
      stock: Number(variant.inventory?.availableQuantity ?? variant.stock) || 0,
      lowStockAlert: Number(variant.inventory?.reorderLevel ?? variant.lowStockAlert) || 0,
      color: variant.color,
      size: variant.size,
      length: variant.length,
      weight: variant.weight,
      qualityGrade: variant.qualityGrade,
      image: variant.mediaVarient?.[0]?.mediaUrl || variant.image,
    })),
  }
}

export default function ProductsPage() {
  const route = "/products"
  const [searchTerm, setSearchTerm] = useFilterPrefs(route, "searchTerm", "")
  const [searchQuery, setSearchQuery] = useFilterPrefs(route, "searchQuery", "")
  const [selectedCategoryIds, setSelectedCategoryIds] = useFilterPrefs(route, "selectedCategoryIds", [] as string[])
  const [selectedSubCategoryIds, setSelectedSubCategoryIds] = useFilterPrefs(route, "selectedSubCategoryIds", [] as string[])
  const [pendingCategoryIds, setPendingCategoryIds] = useState<string[]>([])
  const [pendingSubCategoryIds, setPendingSubCategoryIds] = useState<string[]>([])
  const [selectedStatus, setSelectedStatus] = useFilterPrefs(route, "selectedStatus", "all")
  const [selectedStock, setSelectedStock] = useFilterPrefs(route, "selectedStock", "all")
  const [selectedSalesChannels, setSelectedSalesChannels] = useFilterPrefs(route, "selectedSalesChannels", [] as string[])
  const [pendingSalesChannels, setPendingSalesChannels] = useState<string[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [productsLoading, setProductsLoading] = useState(true)
  const [productsError, setProductsError] = useState("")
  const [categories, setCategories] = useState<CategoryOption[]>([])
  const [categoriesLoading, setCategoriesLoading] = useState(true)
  const [subcategoryPickerOpen, setSubcategoryPickerOpen] = useState(false)
  const [categorySearchInput, setCategorySearchInput] = useState("")
  const [categorySearch, setCategorySearch] = useState("")
  const [currentPage, setCurrentPage] = useFilterPrefs(route, "currentPage", 1)
  const [pageSize, setPageSize] = useFilterPrefs(route, "pageSize", 10)
  const [totalPages, setTotalPages] = useState(1)
  const [totalProducts, setTotalProducts] = useState(0)
  const [lowStockItemsCount, setLowStockItemsCount] = useState(0)
  const [outOfStockCount, setOutOfStockCount] = useState(0)
  const [viewingProduct, setViewingProduct] = useState<Product | null>(null)
  const [viewingProductLoading, setViewingProductLoading] = useState(false)
  const [viewingProductError, setViewingProductError] = useState("")
  const [deleteTarget, setDeleteTarget] = useState<{ ids: string[]; label: string } | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [statusUpdatingIds, setStatusUpdatingIds] = useState<string[]>([])

  const { toast } = useToast()
  const router = useRouter()
  const viewRequestIdRef = useRef(0)

  const loadCategories = useCallback(async (query = categorySearch) => {
    setCategoriesLoading(true)

    try {
      const allCategories = await fetchAllPages<CategoryOption>(async (page) => {
        const params = new URLSearchParams({ page: String(page), itemPerPage: "100", sortBy: "createdAt", order: "desc" })
        if (query.trim()) params.set("search", query.trim())
        const response = await apiFetchDeduped(`${API_ROUTES.categories.base}/subcategories?${params.toString()}`)
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data?.message || data?.error || "Failed to load subcategories")

        const items = (Array.isArray(data.subCategories) ? data.subCategories : [])
          .filter((subcategory: { subCategoryId?: string }) => Boolean(subcategory.subCategoryId))
          .map((subcategory: { subCategoryId: string; subCategoryName?: string; categoryId?: string; categoryName?: string }) => ({
            id: subcategory.subCategoryId,
            name: subcategory.subCategoryName?.trim() || "Unnamed subcategory",
            categoryId: subcategory.categoryId || "",
            categoryName: subcategory.categoryName?.trim() || "Unnamed category",
          }))
        return { items, pages: Math.max(1, Number(data.pages) || 1) }
      })

      setCategories(Array.from(new Map(allCategories.map((item) => [item.id, item])).values()))
    } catch {
      setCategories([])
    } finally {
      setCategoriesLoading(false)
    }
  }, [categorySearch])

  const resetFilters = () => {
    setSearchTerm("")
    setSearchQuery("")
    setSelectedCategoryIds([])
    setSelectedSubCategoryIds([])
    setPendingCategoryIds([])
    setPendingSubCategoryIds([])
    setSelectedStatus("all")
    setSelectedStock("all")
    setSelectedSalesChannels([])
    setPendingSalesChannels([])
    setCurrentPage(1)
    setSubcategoryPickerOpen(false)
  }

  const applySubcategoryFilter = () => {
    setSelectedCategoryIds(pendingCategoryIds)
    setSelectedSubCategoryIds(pendingSubCategoryIds)
    setCurrentPage(1)
    setSubcategoryPickerOpen(false)
  }

  const applyCategorySearch = () => {
    setCategorySearch(categorySearchInput.trim())
  }

  const openSubcategoryPicker = (open: boolean) => {
    if (open) {
      setPendingCategoryIds(selectedCategoryIds)
      setPendingSubCategoryIds(selectedSubCategoryIds)
    }
    setSubcategoryPickerOpen(open)
  }

  const togglePendingCategory = (categoryId: string) => {
    setPendingCategoryIds((current) =>
      !categoryId
        ? current
        : current.includes(categoryId)
          ? current.filter((id) => id !== categoryId)
          : [...current, categoryId]
    )
  }

  const togglePendingSubcategory = (subcategoryId: string) => {
    setPendingSubCategoryIds((current) =>
      current.includes(subcategoryId)
        ? current.filter((id) => id !== subcategoryId)
        : [...current, subcategoryId]
    )
  }

  const hasActiveFilters = Boolean(
    searchTerm ||
    searchQuery ||
    selectedCategoryIds.length ||
    selectedSubCategoryIds.length ||
    selectedStatus !== "all" ||
    selectedStock !== "all" ||
    selectedSalesChannels.length > 0,
  )

  const formatIndianCurrency = (amount: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount)

  const refetchProducts = useCallback(async (showPageLoader = true) => {
    if (showPageLoader) setProductsLoading(true)
    setProductsError("")

    try {
      const params = new URLSearchParams({
        page: String(currentPage),
        itemPerPage: String(pageSize),
        sortBy: "createdAt",
        order: "desc",
      })

      if (searchQuery.trim()) params.set("search", searchQuery.trim())
      if (selectedCategoryIds.length) params.set("categoryIds", selectedCategoryIds.join(","))
      if (selectedSubCategoryIds.length) params.set("subCategoryIds", selectedSubCategoryIds.join(","))
      if (selectedStatus !== "all") params.set("status", selectedStatus)
      if (selectedStock !== "all") {
        params.set(
          "stock",
          selectedStock === "in-stock"
            ? "IN_STOCK"
            : selectedStock === "low-stock"
              ? "LOW_STOCK"
              : "OUT_OF_STOCK"
        )
      }
      if (selectedSalesChannels.length > 0) {
        params.set("salesChannels", selectedSalesChannels.join(","))
      }

      const response = await apiFetchDeduped(`${API_ROUTES.products.base}?${params.toString()}`)
      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(data?.message || data?.error || "Failed to load products")
      }

      const nextProducts = (Array.isArray(data.products) ? data.products : []).map(normalizeProduct)
      setProducts(nextProducts)
      setTotalProducts(Number(data.total) || nextProducts.length)
      setTotalPages(Math.max(1, Number(data.pages) || 1))
      setLowStockItemsCount(Number(data.lowStockItemsCount) || 0)
      setOutOfStockCount(Number(data.outOfStockCount) || 0)
    } catch (error) {
      setProducts([])
      setTotalProducts(0)
      setTotalPages(1)
      setLowStockItemsCount(0)
      setOutOfStockCount(0)
      setProductsError(error instanceof Error ? error.message : "Failed to load products")
    } finally {
      if (showPageLoader) setProductsLoading(false)
    }
  }, [currentPage, pageSize, searchQuery, selectedCategoryIds, selectedSubCategoryIds, selectedStatus, selectedStock, selectedSalesChannels])

  useEffect(() => {
    void refetchProducts()
  }, [refetchProducts])

  useEffect(() => { void loadCategories() }, [loadCategories])

  // Stock filtering is handled by the API; list responses may omit reorder levels.
  const handleEditProduct = (product: Product) => {
    router.push(`/products/${product._id}/edit`)
  }

  const handleViewProduct = async (product: Product) => {
    const requestId = ++viewRequestIdRef.current
    setViewingProduct(product)
    setViewingProductLoading(true)
    setViewingProductError("")

    try {
      const response = await apiFetchDeduped(
        `${API_ROUTES.products.base}/${encodeURIComponent(product._id)}`
      )
      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(data?.message || data?.error || "Failed to load product details")
      }

      if (viewRequestIdRef.current === requestId) {
        setViewingProduct(normalizeProduct(data.product || data.data || data, 0))
      }
    } catch (error) {
      if (viewRequestIdRef.current === requestId) {
        setViewingProductError(error instanceof Error ? error.message : "Failed to load product details")
      }
    } finally {
      if (viewRequestIdRef.current === requestId) {
        setViewingProductLoading(false)
      }
    }
  }

  const handleDeleteProduct = (product: Product) => {
    setDeleteTarget({ ids: [product._id], label: product.name })
  }

  const handleToggleProductStatus = async (product: Product) => {
    if (statusUpdatingIds.includes(product._id)) return
    setStatusUpdatingIds((current) => [...current, product._id])
    try {
      const nextStatus = product.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"
      const response = await apiFetch(`${API_ROUTES.products.base}/${encodeURIComponent(product._id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      })
      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(data?.message || data?.error || "Failed to update product status")
      }

      toast({
        title: "Success",
        description: `Product marked as ${product.isActive ? "inactive" : "active"}.`,
      })

      setProducts((current) => current.map((item) => item._id === product._id ? { ...item, status: nextStatus, isActive: nextStatus === "ACTIVE" } : item))
      void refetchProducts(false)
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to update product status",
        variant: "destructive",
      })
    } finally { setStatusUpdatingIds((current) => current.filter((id) => id !== product._id)) }
  }

  const confirmDelete = async () => {
    if (!deleteTarget || isDeleting) return
    setIsDeleting(true)
    try {
      const results = await Promise.all(
        deleteTarget.ids.map((id) =>
          apiFetch(`${API_ROUTES.products.base}/${encodeURIComponent(id)}`, {
            method: "DELETE",
          })
        )
      )

      const failedResult = results.find((result) => !result.ok)
      if (failedResult) {
        const data = await failedResult.json().catch(() => ({}))
        throw new Error(data?.message || data?.error || "Failed to delete product")
      }

      toast({
        title: "Success",
        description: deleteTarget.ids.length === 1 ? "Product deleted successfully." : `${deleteTarget.ids.length} products deleted.`,
      })

      setDeleteTarget(null)
      refetchProducts()
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to delete product",
        variant: "destructive",
      })
    } finally {
      setIsDeleting(false)
    }
  }

  const getProductImageSrc = (product: Product) => product.imageUrl || product.image || product.images?.[0]
  if (productsLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-muted-foreground">Loading products...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Products</h1>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline">
            <Link href="/products/bulk-upload">
              <UploadCloud className="mr-2 h-4 w-4" />
              Bulk Upload
            </Link>
          </Button>
          <Button asChild>
            <Link href="/products/add">
              <Plus className="h-4 w-4 mr-2" />
              Add Product
            </Link>
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Products</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalProducts}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Low Stock Items</CardTitle>
            <Package className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {lowStockItemsCount}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Out of Stock</CardTitle>
            <Package className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{outOfStockCount}</div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle>Product Catalog</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-6 grid w-full grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-[minmax(280px,1.6fr)_minmax(240px,1fr)_140px_140px_auto_auto]">
            <div className="relative flex min-w-0 w-full">
              <div className="relative flex-1 group">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), setCurrentPage(1), setSearchQuery(searchTerm))}
                  className="pl-10 pr-4 py-2 h-10 rounded-r-none border-r-0 focus-visible:ring-1 focus-visible:ring-ring"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm('')
                      setSearchQuery('')
                      setCurrentPage(1)
                      // Search state is now handled by productsLoading
                    }}
                    className="absolute right-12 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-x">
                      <path d="M18 6 6 18" />
                      <path d="m6 6 12 12" />
                    </svg>
                  </button>
                )}
              </div>
              <Button
                type="button"
                variant="default"
                size="default"
                className="rounded-l-none px-4 gap-2"
                onClick={() => {
                  setCurrentPage(1)
                  setSearchQuery(searchTerm)
                }}
                disabled={productsLoading || !searchTerm.trim()}
              >
                {productsLoading && searchQuery === searchTerm ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {/*<span>Searching</span>*/}
                  </>
                ) : (
                  <>
                    <Search className="h-4 w-4" />
                    {/*<span>Search</span>*/}
                  </>
                )}
              </Button>
            </div>
            <Popover open={subcategoryPickerOpen} onOpenChange={openSubcategoryPicker}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  role="combobox"
                  className="min-w-0 w-full justify-between font-normal"
                  disabled={categoriesLoading}
                >
                  <span className="truncate">
                    {selectedCategoryIds.length || selectedSubCategoryIds.length
                      ? `${selectedCategoryIds.length} categor${selectedCategoryIds.length === 1 ? "y" : "ies"}, ${selectedSubCategoryIds.length} subcategor${selectedSubCategoryIds.length === 1 ? "y" : "ies"}`
                      : "All subcategories"}
                  </span>
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-[min(400px,calc(100vw-2rem))] p-0">
                <div className="flex gap-2 border-b p-2">
                  <Input
                    value={categorySearchInput}
                    onChange={(event) => setCategorySearchInput(event.target.value)}
                    onKeyDown={(event) => { if (event.key === 'Enter') applyCategorySearch() }}
                    placeholder="Search categories or subcategories"
                    className="h-8 flex-1"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 px-3"
                    onClick={applyCategorySearch}
                  >
                    <Search className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <div className="max-h-60 overflow-y-auto p-2">
                  {Array.from(new Map(categories.map((subcategory) => [subcategory.categoryId || subcategory.categoryName, { id: subcategory.categoryId, name: subcategory.categoryName, subcategories: categories.filter((item) => item.categoryId === subcategory.categoryId) }])).values()).map((category) => {
                    const categorySelected = pendingCategoryIds.includes(category.id || "")
                    const subcategoryIds = category.subcategories.map((subcategory) => subcategory.id)
                    const hasSelectedChildren = subcategoryIds.some((id) => pendingSubCategoryIds.includes(id))
                    return (
                      <div key={category.id || category.name} className="mb-1 rounded-lg border bg-slate-50/60 p-2">
                        <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm font-semibold hover:bg-accent/60">
                          <Checkbox
                            checked={categorySelected ? true : hasSelectedChildren ? "indeterminate" : false}
                            onCheckedChange={() => togglePendingCategory(category.id || "")}
                          />
                          {category.name}
                        </label>
                        <div className="ml-3 border-l pl-2">
                          {category.subcategories.map((subcategory) => (
                            <label key={subcategory.id} className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent/60">
                              <Checkbox
                                checked={pendingSubCategoryIds.includes(subcategory.id)}
                                onCheckedChange={() => togglePendingSubcategory(subcategory.id)}
                              />
                              {subcategory.name}
                            </label>
                          ))}
                        </div>
                      </div>
                    )
                  })}
                  {!categoriesLoading && categories.length === 0 && (
                    <p className="px-3 py-2 text-sm text-muted-foreground">No subcategories found.</p>
                  )}
                </div>
                <div className="sticky bottom-0 flex gap-2 border-t bg-popover p-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    disabled={!pendingCategoryIds.length && !pendingSubCategoryIds.length}
                    onClick={() => {
                      setPendingCategoryIds([])
                      setPendingSubCategoryIds([])
                      setSelectedCategoryIds([])
                      setSelectedSubCategoryIds([])
                      setCurrentPage(1)
                      setSubcategoryPickerOpen(false)
                    }}
                  >
                    All
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="flex-1"
                    disabled={!pendingCategoryIds.length && !pendingSubCategoryIds.length}
                    onClick={applySubcategoryFilter}
                  >
                    {categoriesLoading ? <><Loader2 className="h-3.5 w-3.5 animate-spin" />Applying...</> : "Apply"}
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
            <Select value={selectedStatus} onValueChange={(value) => { setSelectedStatus(value); setCurrentPage(1) }}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="DRAFT">Drafted</SelectItem>
                <SelectItem value="INACTIVE">Inactive</SelectItem>
              </SelectContent>
            </Select>
            <Select value={selectedStock} onValueChange={(value) => { setSelectedStock(value); setCurrentPage(1) }}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Stocks</SelectItem>
                <SelectItem value="in-stock">In Stock</SelectItem>
                <SelectItem value="low-stock">Low Stock</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={selectedSalesChannels.length === 0 ? "" : selectedSalesChannels.length === 2 ? "both" : selectedSalesChannels[0]}
              onValueChange={(value) => {
                setSelectedSalesChannels(value === "both" ? ["website", "pos"] : [value])
                setCurrentPage(1)
              }}
            >
              <SelectTrigger className="w-full" aria-label="Sales channel">
                <SelectValue placeholder="All channels" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="website">Only Website</SelectItem>
                <SelectItem value="pos">Only Offline</SelectItem>
                <SelectItem value="both">Both</SelectItem>
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={resetFilters}
              disabled={!hasActiveFilters}
            >
              <RotateCcw className="h-4 w-4" />
            </Button>
          </div>

          {/* Products Table */}
          {productsError && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
              <span>{productsError}</span>
              <Button type="button" variant="outline" size="sm" onClick={() => void refetchProducts()}>
                Try Again
              </Button>
            </div>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Image</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Category</TableHead>
                <TableHead className="text-center">Variants</TableHead>
                <TableHead className="text-center">Stock</TableHead>
                <TableHead className="text-center">Status</TableHead>
                <TableHead className="text-center">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.length > 0 ? (
                products.map((product) => {
                  const productImageSrc = getProductImageSrc(product)
                  const productImageIsVideo = isVideoMedia(productImageSrc, product.imageType)
                  const isStatusUpdating = statusUpdatingIds.includes(product._id)
                  const statusMeta = productStatusMeta(product.status)
                  return (
                    <TableRow key={product._id}>
                      <TableCell>
                        <div className="relative flex h-12 w-12 items-center justify-center overflow-hidden rounded-md border bg-muted">
                          {productImageSrc ? (
                            productImageIsVideo ? <><video src={productImageSrc} aria-label={`${product.name} video`} className="h-full w-full object-cover" muted playsInline preload="metadata" /><span className="pointer-events-none absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/65 text-white"><Play className="h-3 w-3 fill-current" /></span></> : <img src={productImageSrc} alt={product.name} className="h-full w-full object-cover" />
                          ) : (
                            <Package className="h-5 w-5 text-muted-foreground" />
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div>
                          <div className="font-medium">{product.name}</div>
                          <div className="text-sm text-muted-foreground">{product.barcode}</div>
                        </div>
                      </TableCell>
                      <TableCell>{product.category?.name || "N/A"}</TableCell>
                      <TableCell className="text-center">{product.variantCount}</TableCell>
                      <TableCell className="text-center">
                        <div
                          className={`inline-flex min-w-24 items-center justify-center rounded-md border px-2.5 py-1 text-sm font-medium ${
                            product.currentStock === 0
                              ? "border-red-200 bg-red-50 text-red-700"
                              : product.currentStock <= product.minStockLevel
                                ? "border-amber-200 bg-amber-50 text-amber-700"
                                : "border-transparent bg-transparent text-foreground"
                          }`}
                        >
                          {product.currentStock}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-center">
                          <span
                            className={`inline-flex min-w-20 items-center justify-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${statusMeta.className}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClassName}`} />
                            {statusMeta.label}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8"
                            asChild
                            aria-label={`View ${product.name}`}
                            title="View"
                          >
                            <Link href={`/products/${encodeURIComponent(product._id)}`}>
                              <Eye className="h-4 w-4" />
                            </Link>
                          </Button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8"
                                aria-label={`More actions for ${product.name}`}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-44">
                              <DropdownMenuItem onClick={() => handleEditProduct(product)}>
                                <Pencil className="h-4 w-4" />
                                <span>Edit</span>
                              </DropdownMenuItem>
                              <DropdownMenuItem disabled={isStatusUpdating} onClick={() => void handleToggleProductStatus(product)}>
                                {isStatusUpdating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                                <span>{product.isActive ? "Deactivate" : "Activate"}</span>
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onClick={() => handleDeleteProduct(product)}
                              >
                                <Trash2 className="h-4 w-4" />
                                <span>Delete</span>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8">
                    <Package className="h-12 w-12 text-gray-400 mx-auto mb-2" />
                    <p className="text-muted-foreground">No products found</p>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          <TablePagination
            page={currentPage}
            totalItems={totalProducts}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            itemLabel="products"
          />
        </CardContent>
      </Card>

      {/* View Product Dialog */}
      <Dialog
        open={!!viewingProduct}
        onOpenChange={(open) => {
          if (!open) {
            viewRequestIdRef.current += 1
            setViewingProduct(null)
            setViewingProductError("")
          }
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-5xl overflow-y-auto">
          {viewingProduct && (
            <>
              <DialogHeader>
                <DialogTitle>{viewingProduct.name}</DialogTitle>
                <DialogDescription>Complete product details</DialogDescription>
              </DialogHeader>

              {viewingProductLoading && (
                <div className="flex items-center gap-2 rounded-lg border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading latest product details...
                </div>
              )}

              {viewingProductError && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
                  {viewingProductError}
                </div>
              )}

              <div className="min-w-0 space-y-4">
                  <ProductImageCarousel product={viewingProduct} />

                  <DetailSection title="Basic Information">
                    <DetailGrid>
                      <DetailRow label="Product name" value={viewingProduct.name} />
                      <DetailRow label="Category" value={viewingProduct.category?.name || "N/A"} />
                      <DetailRow
                        label="Status"
                        value={viewingProduct.status || (viewingProduct.isActive ? "Active" : "Inactive")}
                      />
                      <DetailRow label="HSN" value={viewingProduct.HSN || "Not assigned"} />
                      <RichTextDetail label="Short description" html={viewingProduct.shortDescription} />
                      <RichTextDetail label="Description" html={viewingProduct.description} />
                    </DetailGrid>
                  </DetailSection>

                  <DetailSection title="Sales Channels">
                    <DetailGrid>
                      <DetailRow
                        label="Website"
                        value={(viewingProduct.salesChannels?.website ?? viewingProduct.visibility?.website) ? "Accessible" : "Not accessible"}
                      />
                      <DetailRow
                        label="POS"
                        value={(viewingProduct.salesChannels?.pos ?? viewingProduct.visibility?.pos) ? "Accessible" : "Not accessible"}
                      />
                    </DetailGrid>
                  </DetailSection>

                  <DetailSection title="Variants">
                    {viewingProduct.variants && viewingProduct.variants.length > 0 ? (
                      <div className="w-full max-w-full overflow-x-auto rounded-xl border">
                        <Table className="min-w-max">
                          <TableHeader>
                            <TableRow>
                              <TableHead>Image</TableHead>
                              <TableHead>Name</TableHead>
                              <TableHead>Value</TableHead>
                              <TableHead className="min-w-60">SKU</TableHead>
                              <TableHead>Barcode</TableHead>
                              <TableHead>Original price</TableHead>
                              <TableHead>Selling Price</TableHead>
                              <TableHead>Cost</TableHead>
                              <TableHead>Stock</TableHead>
                              <TableHead>Low Alert</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {viewingProduct.variants.map((variant, index) => (
                              <TableRow key={variant.id || `${variant.sku}-${index}`}>
                                <TableCell>
                                  {variant.image ? (
                                    <img src={variant.image} alt={variant.optionValue || variant.name || `Variant ${index + 1}`} className="h-10 w-10 rounded-md border object-cover" />
                                  ) : (
                                    <div className="flex h-10 w-10 items-center justify-center rounded-md border bg-muted">
                                      <Package className="h-4 w-4 text-muted-foreground" />
                                    </div>
                                  )}
                                </TableCell>
                                <TableCell className="font-medium">{variant.name || "standard"}</TableCell>
                                <TableCell>{variant.optionValue || "standard"}</TableCell>
                                <TableCell className="whitespace-nowrap font-mono text-xs">{variant.sku || "N/A"}</TableCell>
                                <TableCell><Barcode value={variant.barcode} /></TableCell>
                                <TableCell>{formatIndianCurrency(variant.compareAtPrice || 0)}</TableCell>
                                <TableCell>{formatIndianCurrency(variant.price || 0)}</TableCell>
                                <TableCell>{formatIndianCurrency(variant.costPrice || 0)}</TableCell>
                                <TableCell>{String(variant.stock ?? 0)}</TableCell>
                                <TableCell>{String(variant.lowStockAlert ?? 0)}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">No variants configured.</p>
                    )}
                  </DetailSection>

                  <DetailSection title="SEO">
                    <DetailGrid>
                      <DetailRow label="Meta title" value={viewingProduct.seo?.metaTitle || viewingProduct.seo?.pageTitle || "Not added"} />
                      <DetailRow label="Meta description" value={viewingProduct.seo?.metaDescription || "Not added"} wide />
                    </DetailGrid>
                  </DetailSection>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setViewingProduct(null)}>
                  Close
                </Button>
                <Button
                  onClick={() => {
                    handleEditProduct(viewingProduct)
                    setViewingProduct(null)
                  }}
                >
                  Edit Product
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Product Confirmation */}
      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && !isDeleting && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete product{deleteTarget?.ids.length === 1 ? "" : "s"}?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget ? `${deleteTarget.label} will be permanently removed. This action cannot be undone.` : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={isDeleting} onClick={(event) => { event.preventDefault(); void confirmDelete() }}>
              {isDeleting && <Loader2 className="h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  )
}

function ProductImageCarousel({ product }: { product: Product }) {
  // Deliberately keep every response entry, including repeated variant URLs.
  // Category images are not part of Product and are therefore excluded here.
  const images = [
    ...(product.images?.length ? product.images : [product.imageUrl || product.image]),
    ...(product.variants || []).map((variant) => variant.image),
  ].filter((image): image is string => Boolean(image))
  const [activeIndex, setActiveIndex] = useState(0)

  useEffect(() => {
    setActiveIndex(0)
  }, [product._id])

  const showPrevious = () => setActiveIndex((current) => (current - 1 + images.length) % images.length)
  const showNext = () => setActiveIndex((current) => (current + 1) % images.length)

  return (
    <div className="relative mx-auto flex h-72 w-72 items-center justify-center overflow-hidden rounded-xl border bg-muted sm:h-96 sm:w-96">
      {images.length > 0 ? (
        <img
          src={images[activeIndex]}
          alt={`${product.name} image ${activeIndex + 1}`}
          className="h-full w-full object-contain"
        />
      ) : (
        <div className="flex flex-col items-center gap-2 text-muted-foreground">
          <Package className="h-12 w-12" />
          <span className="text-sm">No image added</span>
        </div>
      )}

      {images.length > 1 && (
        <>
          <Button
            type="button"
            size="icon"
            variant="secondary"
            className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full shadow-md"
            onClick={showPrevious}
            aria-label="Previous product image"
          >
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="secondary"
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full shadow-md"
            onClick={showNext}
            aria-label="Next product image"
          >
            <ChevronRight className="h-5 w-5" />
          </Button>
          <span className="absolute bottom-3 rounded-full bg-black/65 px-2.5 py-1 text-xs font-medium text-white">
            {activeIndex + 1} / {images.length}
          </span>
        </>
      )}
    </div>
  )
}

function DetailSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border bg-white p-4">
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      {children}
    </div>
  )
}

function RichTextDetail({ label, html }: { label: string; html?: string }) {
  const raw = html || ""
  return (
    <div className="md:col-span-2">
      <p className="text-xs font-medium uppercase text-muted-foreground">{label}</p>
      {isEmbeddedRichText(raw) ? (
        <div className="mt-1"><EmbeddedHtmlPreview value={sanitizeEmbeddedRichTextHtml(decodeRichTextEntities(raw))} /></div>
      ) : raw ? (
        <div
          className="mt-1 break-words text-sm leading-6 [&_a]:text-blue-600 [&_a]:underline [&_blockquote]:my-3 [&_blockquote]:border-l-4 [&_blockquote]:pl-4 [&_blockquote]:italic [&_h1]:my-4 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:my-3 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:my-3 [&_h3]:text-lg [&_h3]:font-semibold [&_h4]:my-2 [&_h4]:font-semibold [&_hr]:my-4 [&_img]:my-3 [&_img]:max-w-full [&_img]:rounded-lg [&_ol]:ml-6 [&_ol]:list-decimal [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-slate-950 [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-slate-50 [&_ul]:ml-6 [&_ul]:list-disc [&_table]:my-4 [&_table]:w-full [&_table]:border-collapse [&_caption]:my-2 [&_caption]:text-sm [&_caption]:text-muted-foreground [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-100 [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-semibold [&_td]:border [&_td]:border-slate-300 [&_td]:px-2 [&_td]:py-1.5 [&_td]:align-top"
          dangerouslySetInnerHTML={{ __html: sanitizeRichTextHtml(raw) }}
        />
      ) : (
        <p className="mt-1 text-sm font-medium">Not added</p>
      )}
    </div>
  )
}

const eanLeftOdd = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"]
const eanLeftEven = ["0100111", "0110011", "0011011", "0100001", "0011101", "0111001", "0000101", "0010001", "0001001", "0010111"]
const eanRight = ["1110010", "1100110", "1101100", "1000010", "1011100", "1001110", "1010000", "1000100", "1001000", "1110100"]
const eanParity = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"]

function Barcode({ value }: { value?: string }) {
  if (!value) return <span>N/A</span>
  if (!/^\d{13}$/.test(value)) return <span className="font-mono text-xs">{value}</span>

  const digits = value.split("").map(Number)
  const parity = eanParity[digits[0]]
  const left = digits.slice(1, 7).map((digit, index) => parity[index] === "L" ? eanLeftOdd[digit] : eanLeftEven[digit]).join("")
  const right = digits.slice(7).map((digit) => eanRight[digit]).join("")
  const pattern = `101${left}01010${right}101`

  return (
    <div className="min-w-32" title={value}>
      <svg viewBox={`0 0 ${pattern.length} 34`} className="h-9 w-32" role="img" aria-label={`Barcode ${value}`}>
        {pattern.split("").map((bar, index) => bar === "1" ? <rect key={index} x={index} y="0" width="1" height="34" fill="currentColor" /> : null)}
      </svg>
      <p className="mt-0.5 text-center font-mono text-[10px] tracking-wider">{value}</p>
    </div>
  )
}

function DetailGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-3 md:grid-cols-2">{children}</div>
}

function DetailRow({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={wide ? "md:col-span-2" : ""}>
      <p className="text-xs font-medium uppercase text-muted-foreground">{label}</p>
      <p className="mt-1 break-words text-sm font-medium">{value || "N/A"}</p>
    </div>
  )
}
