"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  AlertTriangle,
  Eye,
  Loader2,
  Package,
  Search,
  TrendingDown,
  TrendingUp,
} from "lucide-react"

import { TablePagination } from "@/components/table-pagination"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useApi } from "@/hooks/use-api"
import { apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { fetchAllPages } from "@/lib/fetch-all-pages"
import {
  resolveInventoryStockStatus,
  type ApiInventoryStockStatus,
} from "@/lib/inventory-stock-status"

const defaultInventoryPageSize = 10

interface InventoryItem {
  _id: string
  inventoryId: string
  productVariantId: string
  name: string
  sku?: string
  barcodeMode: "SHARED" | "UNIQUE"
  currentStock: number
  status?: ApiInventoryStockStatus
  totalVariantCount: number
  lowStockVariantCount: number
  outOfStockVariantCount: number
  minStockLevel: number
  maxStockLevel?: number
  costPrice: number
  sellingPrice: number
  category?: { name: string }
  updatedAt?: string
  image?: string
  imageUrl?: string
  images?: string[]
}

interface InventoryResponse {
  inventory?: ApiInventoryItem | ApiInventoryItem[]
  total?: number
  pages?: number
  currentPage?: number
  itemPerPage?: number
  inStockCount?: number
  lowStockCount?: number
  outOfStockCount?: number
}

interface ApiInventoryItem {
  id?: string
  productId?: string
  productImage?: string
  productName?: string
  barcodeMode?: "SHARED" | "UNIQUE"
  currentStock?: number
  status?: ApiInventoryStockStatus
  totalVariantCount?: number
  lowStockVariantCount?: number
  outOfStockVariantCount?: number
  productVariant?: ApiProductVariant[]
  productVariantId?: string
  availableQuantity?: number
  reservedQuantity?: number
  reorderLevel?: number
  product?: {
    id?: string
    name?: string
    category?: { name?: string }
    images?: Array<{ imageUrl?: string }>
    productVariant?: ApiProductVariant[]
  }
  transactions?: InventoryTransaction[]
  createdAt?: string
  updatedAt?: string
}

interface ApiProductVariant {
  id?: string
  inventoryId?: string
  availableQuantity?: number
  reservedQuantity?: number
  reorderLevel?: number
  barcodeMode?: "SHARED" | "UNIQUE"
  sku?: string
  name?: string
  value?: string
  slug?: string
}

interface InventoryTransaction {
  id?: string
  transactionType?: string
  changeQuantity?: number
  remarks?: string
  createdAt?: string
}

interface CategoryOption {
  id: string
  name: string
}

interface SubcategoryOption extends CategoryOption {
  categoryId: string
}

interface CategoryListResponse {
  categories?: Array<{ id?: string; _id?: string; name?: string }>
  data?: { categories?: Array<{ id?: string; _id?: string; name?: string }> }
}

interface SubcategoryListResponse {
  subCategories?: Array<{
    subCategoryId?: string
    subCategoryName?: string
    categoryId?: string
  }>
}

const isVideoUrl = (url?: string) => Boolean(url && /\.(?:mp4|webm|mov|m4v)(?:[?#]|$)/i.test(url))

export default function InventoryPage() {
  const route = "/inventory"
  const [searchInput, setSearchInput] = useFilterPrefs(route, "searchInput", "")
  const [searchTerm, setSearchTerm] = useFilterPrefs(route, "searchTerm", "")
  const [categoryFilter, setCategoryFilter] = useFilterPrefs(route, "categoryFilter", "all")
  const [subcategoryFilter, setSubcategoryFilter] = useFilterPrefs(route, "subcategoryFilter", "all")
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false)
  const [categorySearchInput, setCategorySearchInput] = useState("")
  const [categorySearch, setCategorySearch] = useState("")
  const [categories, setCategories] = useState<CategoryOption[]>([])
  const [subcategories, setSubcategories] = useState<SubcategoryOption[]>([])
  const [categoryOptionsStatus, setCategoryOptionsStatus] = useState<"loading" | "loaded" | "error">("loading")
  const [categoryOptionsRetry, setCategoryOptionsRetry] = useState(0)
  const [stockStatusFilter, setStockStatusFilter] = useFilterPrefs(route, "stockStatusFilter", "all")
  const [page, setPage] = useFilterPrefs(route, "page", 1)
  const [pageSize, setPageSize] = useFilterPrefs(route, "pageSize", defaultInventoryPageSize)

  const inventoryQuery = new URLSearchParams({
    page: String(page),
    itemPerPage: String(pageSize),
    sortBy: "createdAt",
    order: "desc",
  })
  if (searchTerm) inventoryQuery.set("search", searchTerm)
  if (categoryFilter !== "all") inventoryQuery.set("categoryId", categoryFilter)
  if (subcategoryFilter !== "all") inventoryQuery.set("subCategoryId", subcategoryFilter)
  if (stockStatusFilter !== "all") {
    inventoryQuery.set("stock", stockStatusFilter.replace(/-/g, "_").toUpperCase())
  }

  const {
    data: inventoryData,
    loading: inventoryLoading,
    error: inventoryError,
    refetch: refetchInventory,
  } = useApi<InventoryResponse>(
    `${API_ROUTES.inventory.base}?${inventoryQuery.toString()}`
  )
  useEffect(() => {
    let active = true
    const loadCategoryOptions = async () => {
      setCategoryOptionsStatus("loading")
      try {
        const [allCategories, allSubcategories] = await Promise.all([
          fetchAllPages<CategoryOption>(async (page) => {
            const response = await apiFetchDeduped(`${API_ROUTES.categories.base}?page=${page}&itemPerPage=100&sortBy=createdAt&order=desc`)
            const data = (await response.json().catch(() => ({}))) as CategoryListResponse & { pages?: number }
            if (!response.ok) throw new Error("Failed to load categories")
            const values = data.categories || data.data?.categories || []
            return {
              items: values.map((category) => ({ id: category.id || category._id || "", name: category.name?.trim() || "Unnamed category" })).filter((category) => Boolean(category.id)),
              pages: Math.max(1, Number(data.pages) || 1),
            }
          }),
          fetchAllPages<SubcategoryOption>(async (page) => {
            const response = await apiFetchDeduped(`${API_ROUTES.categories.base}/subcategories?page=${page}&itemPerPage=100&sortBy=createdAt&order=desc`)
            const data = (await response.json().catch(() => ({}))) as SubcategoryListResponse & { pages?: number }
            if (!response.ok) throw new Error("Failed to load subcategories")
            return {
              items: (data.subCategories || []).map((subcategory) => ({ id: subcategory.subCategoryId || "", name: subcategory.subCategoryName?.trim() || "Unnamed subcategory", categoryId: subcategory.categoryId || "" })).filter((subcategory) => Boolean(subcategory.id)),
              pages: Math.max(1, Number(data.pages) || 1),
            }
          }),
        ])
        if (active) {
          setCategories(Array.from(new Map(allCategories.map((item) => [item.id, item])).values()))
          setSubcategories(Array.from(new Map(allSubcategories.map((item) => [item.id, item])).values()))
          setCategoryOptionsStatus("loaded")
        }
      } catch {
        if (active) {
          setCategories([])
          setSubcategories([])
          setCategoryOptionsStatus("error")
        }
      }
    }
    void loadCategoryOptions()
    return () => { active = false }
  }, [categoryOptionsRetry])
  const inventory = useMemo<InventoryItem[]>(
    () => {
      const inventoryItems = inventoryData?.inventory
      const list = Array.isArray(inventoryItems) ? inventoryItems : inventoryItems ? [inventoryItems] : []
      return list.map((item, index) => {
        const product = item.product
        const variants = item.productVariant ?? product?.productVariant ?? []
        const currentStock = Number(item.currentStock ?? item.availableQuantity ?? variants.reduce((sum, variant) => sum + Number(variant.availableQuantity || 0), 0))
        const totalVariantCount = Number(item.totalVariantCount ?? variants.length)
        const barcodeMode = item.barcodeMode ?? (variants.some((variant) => variant.barcodeMode === "UNIQUE") ? "UNIQUE" : "SHARED")
        return {
          _id: item.productId || item.id || item.productVariantId || `inventory-${index + 1}`,
          inventoryId: item.id || "",
          productVariantId: item.productVariantId || "",
          name: item.productName?.trim() || product?.name?.trim() || `Product ${index + 1}`,
          sku: variants[0]?.sku || undefined,
          barcodeMode,
          currentStock,
          status: item.status,
          totalVariantCount,
          lowStockVariantCount: Number(item.lowStockVariantCount) || 0,
          outOfStockVariantCount: Number(item.outOfStockVariantCount) || 0,
          minStockLevel: Number(item.reorderLevel) || Math.min(...variants.map((variant) => Number(variant.reorderLevel || 0))) || 0,
          costPrice: 0,
          sellingPrice: 0,
          category: { name: product?.category?.name || "N/A" },
          updatedAt: item.updatedAt,
          imageUrl: item.productImage || product?.images?.[0]?.imageUrl || "",
          images: item.productImage ? [item.productImage] : product?.images?.[0]?.imageUrl ? [product.images?.[0].imageUrl || ""] : [],
        }
      })
    },
    [inventoryData]
  )

  const getBarcodeModeLabel = (mode: InventoryItem["barcodeMode"]) => mode === "UNIQUE" ? "Unique" : "Shared"

  const getProductImageSrc = (item: InventoryItem) => item.imageUrl || item.image || item.images?.[0]

  const categoryGroups = useMemo(
    () => categories.map((category) => ({
      ...category,
      subcategories: subcategories.filter((subcategory) => subcategory.categoryId === category.id),
    })),
    [categories, subcategories]
  )
  const visibleCategoryGroups = useMemo(() => {
    const query = categorySearch.trim().toLowerCase()
    if (!query) return categoryGroups
    return categoryGroups.map((category) => ({ ...category, subcategories: category.subcategories.filter((subcategory) => category.name.toLowerCase().includes(query) || subcategory.name.toLowerCase().includes(query)) })).filter((category) => category.name.toLowerCase().includes(query) || category.subcategories.length)
  }, [categoryGroups, categorySearch])
  const totalPages = Math.max(1, inventoryData?.pages || Math.ceil((inventoryData?.total || inventory.length) / pageSize))
  const paginatedInventory = inventory

  useEffect(() => {
    if (categoryOptionsStatus !== "loaded") return
    const missingCategory = categoryFilter !== "all" && !categories.some((category) => category.id === categoryFilter)
    const missingSubcategory = subcategoryFilter !== "all" && !subcategories.some((subcategory) => subcategory.id === subcategoryFilter)
    if (!missingCategory && !missingSubcategory) return
    setCategoryFilter("all")
    setSubcategoryFilter("all")
    setPage(1)
  }, [categories, categoryFilter, categoryOptionsStatus, setCategoryFilter, setPage, setSubcategoryFilter, subcategories, subcategoryFilter])

  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  const healthyProducts = inventoryData?.inStockCount ?? inventory.filter((item) => resolveInventoryStockStatus(item).value === "in-stock").length
  const lowStockProducts = inventoryData?.lowStockCount ?? inventory.filter((item) => resolveInventoryStockStatus(item).value === "low-stock").length
  const outOfStockProducts = inventoryData?.outOfStockCount ?? inventory.filter((item) => item.currentStock === 0).length
  const applySearch = () => {
    const nextSearchTerm = searchInput.trim()
    setPage(1)
    if (nextSearchTerm === searchTerm) {
      refetchInventory()
      return
    }
    setSearchTerm(nextSearchTerm)
  }
  const resetFilters = () => {
    setSearchInput("")
    setSearchTerm("")
    setCategoryFilter("all")
    setSubcategoryFilter("all")
    setStockStatusFilter("all")
    setPage(1)
  }
  const toggleCategoryFilter = (categoryId: string) => {
    setPage(1)
    if (categoryFilter === categoryId && subcategoryFilter === "all") {
      setCategoryFilter("all")
      return
    }
    setCategoryFilter(categoryId)
    setSubcategoryFilter("all")
  }
  const toggleSubcategoryFilter = (subcategory: SubcategoryOption) => {
    setPage(1)
    if (subcategoryFilter === subcategory.id) {
      setSubcategoryFilter("all")
      setCategoryFilter(subcategory.categoryId || "all")
      return
    }
    setCategoryFilter(subcategory.categoryId || "all")
    setSubcategoryFilter(subcategory.id)
  }

  if (inventoryLoading) {
    return (
      <div className="flex min-h-[420px] items-center justify-center">
        <div className="text-center">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
          <p className="mt-2 text-sm text-muted-foreground">Loading inventory...</p>
        </div>
      </div>
    )
  }

  if (inventoryError) {
    return (
      <div className="flex min-h-[420px] items-center justify-center">
        <Card className="max-w-md text-center">
          <CardContent className="pt-6">
            <AlertTriangle className="mx-auto h-10 w-10 text-destructive" />
            <h2 className="mt-3 text-lg font-semibold">Unable to load inventory</h2>
            <p className="mt-1 text-sm text-muted-foreground">{inventoryError}</p>
            <Button className="mt-4" onClick={refetchInventory}>
              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-20 md:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Inventory Management</h1>
          <p className="text-muted-foreground">Track stock health, adjust inventory, and manage product availability.</p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="rounded-xl border-slate-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Products In Stock</CardTitle>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{healthyProducts}</div>
            <p className="text-xs text-muted-foreground">Above minimum stock</p>
          </CardContent>
        </Card>
        <Card className="rounded-xl border-slate-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Low Stock Products</CardTitle>
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{lowStockProducts}</div>
            <p className="text-xs text-muted-foreground">At or below minimum</p>
          </CardContent>
        </Card>
        <Card className="rounded-xl border-slate-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Out of Stock Products</CardTitle>
            <TrendingDown className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{outOfStockProducts}</div>
            <p className="text-xs text-muted-foreground">Need replenishment</p>
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-xl border-slate-200 shadow-sm">
        <CardContent className="pt-6">
          <form
            className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto_300px_220px_auto]"
            onSubmit={(event) => {
              event.preventDefault()
              applySearch()
            }}
          >
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                className="pl-10"
                placeholder="Search product or barcode"
              />
            </div>
            <Button type="submit">Search</Button>
            <Popover open={categoryPickerOpen} onOpenChange={setCategoryPickerOpen}>
              <PopoverTrigger asChild>
                <Button type="button" variant="outline" role="combobox" className="w-full justify-between border-slate-300 bg-white font-normal shadow-sm hover:bg-slate-50">
                  {subcategoryFilter !== "all"
                    ? subcategories.find((subcategory) => subcategory.id === subcategoryFilter)?.name || "Select category or subcategory"
                    : categoryFilter !== "all"
                      ? categories.find((category) => category.id === categoryFilter)?.name || "Select category or subcategory"
                      : "Select category or subcategory"}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-[min(440px,calc(100vw-2rem))] border-slate-300 bg-white p-0 shadow-lg">
                <div className="border-b p-2"><Input value={categorySearchInput} onChange={(event) => { const value = event.target.value; setCategorySearchInput(value); setCategorySearch(value) }} placeholder="Search categories or subcategories" className="h-8" /></div>
                <div className="max-h-72 space-y-1 overflow-y-auto p-2">
                  {categoryOptionsStatus === "loading" && (
                    <p className="px-3 py-2 text-sm text-muted-foreground">Loading categories and subcategories...</p>
                  )}
                  {categoryOptionsStatus === "error" && (
                    <div className="space-y-2 px-3 py-2 text-sm text-destructive">
                      <p>Unable to load categories and subcategories.</p>
                      <Button type="button" size="sm" variant="outline" onClick={() => setCategoryOptionsRetry((value) => value + 1)}>
                        Retry
                      </Button>
                    </div>
                  )}
                  {visibleCategoryGroups.map((category) => (
                    <div key={category.id} className="rounded-lg border bg-slate-50/60 p-2">
                      <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm font-semibold hover:bg-white">
                        <Checkbox checked={categoryFilter === category.id} onCheckedChange={() => toggleCategoryFilter(category.id)} />
                        {category.name}
                      </label>
                      <div className="ml-5 mt-1 space-y-1 border-l pl-3">
                        {category.subcategories.map((subcategory) => (
                          <label key={subcategory.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-white">
                            <Checkbox checked={subcategoryFilter === subcategory.id} onCheckedChange={() => toggleSubcategoryFilter(subcategory)} />
                            {subcategory.name}
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                  {categoryOptionsStatus === "loaded" && visibleCategoryGroups.length === 0 && <p className="px-3 py-2 text-sm text-muted-foreground">No categories or subcategories found.</p>}
                </div>
                <div className="sticky bottom-0 flex gap-2 border-t bg-white p-2">
                  <Button type="button" size="sm" className="flex-1" onClick={() => setCategoryPickerOpen(false)}>
                    Apply selection
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
            <Select value={stockStatusFilter} onValueChange={(value) => {
              setStockStatusFilter(value)
              setPage(1)
            }}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="in-stock">In Stock</SelectItem>
                <SelectItem value="low-stock">Low Stock</SelectItem>
                <SelectItem value="out-of-stock">Out of Stock</SelectItem>
              </SelectContent>
            </Select>
            <Button type="button" variant="outline" onClick={resetFilters}>
              Reset Filters
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="overflow-hidden rounded-xl border-slate-200 shadow-sm">
        <CardHeader>
          <CardTitle>Inventory</CardTitle>
        </CardHeader>

        <div className="hidden overflow-x-auto md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead className="text-center">Barcode Mode</TableHead>
                <TableHead className="text-center">Variants</TableHead>
                <TableHead className="text-center">Total Stock</TableHead>
                <TableHead className="text-center">Status</TableHead>
                <TableHead className="text-center">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {inventory.length > 0 ? (
                paginatedInventory.map((item) => {
                  const imageSrc = getProductImageSrc(item)
                  const stockStatus = resolveInventoryStockStatus(item)
                  return (
                    <TableRow key={item._id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
                            {imageSrc ? (
                              <ProductThumbnail src={imageSrc} name={item.name} className="h-full w-full object-cover" />
                            ) : (
                              <Package className="h-5 w-5 text-muted-foreground" />
                            )}
                          </div>
                          <Link
                            href={`/inventory/${encodeURIComponent(item._id)}`}
                            className="font-medium hover:underline"
                          >
                            {item.name}
                          </Link>
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline">{getBarcodeModeLabel(item.barcodeMode)}</Badge>
                      </TableCell>
                      <TableCell className="text-center">{item.totalVariantCount}</TableCell>
                      <TableCell className="text-center">{item.currentStock}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant={stockStatus.variant}>{stockStatus.label}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-center gap-1">
                          <Button size="icon" variant="ghost" asChild>
                            <Link href={`/inventory/${encodeURIComponent(item._id)}`} aria-label={`View inventory for ${item.name}`}>
                              <Eye className="h-4 w-4" />
                            </Link>
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="py-14 text-center">
                    <Package className="mx-auto h-12 w-12 text-muted-foreground" />
                    <h3 className="mt-3 text-lg font-semibold">No Products Found</h3>
                    <div className="mt-4 flex justify-center gap-2">
                      <Button variant="outline" onClick={resetFilters}>
                        Reset Filters
                      </Button>
                      <Button onClick={resetFilters}>Clear Search</Button>
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        <div className="space-y-3 p-4 md:hidden">
          {inventory.length > 0 ? (
            paginatedInventory.map((item) => {
              const imageSrc = getProductImageSrc(item)
              const stockStatus = resolveInventoryStockStatus(item)
              return (
                <Card key={item._id} className="rounded-xl border-slate-200 shadow-sm">
                  <CardContent className="p-4">
                    <div className="flex gap-3">
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
                        {imageSrc ? (
                          <ProductThumbnail src={imageSrc} name={item.name} className="h-full w-full object-cover" />
                        ) : (
                          <Package className="h-6 w-6 text-muted-foreground" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-medium">{item.name}</p>
                          </div>
                          <Badge variant={stockStatus.variant}>{stockStatus.label}</Badge>
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                          <div>
                            Barcode Mode: <span className="font-medium">{getBarcodeModeLabel(item.barcodeMode)}</span>
                          </div>
                          <div>
                            Variants: <span className="font-medium">{item.totalVariantCount}</span>
                          </div>
                          <div>
                            Total Stock: <span className="font-medium">{item.currentStock}</span>
                          </div>
                        </div>
                        <div className="mt-3 flex gap-2">
                          <Button className="flex-1" variant="outline" asChild>
                            <Link href={`/inventory/${encodeURIComponent(item._id)}`}><Eye className="h-4 w-4" />View</Link>
                          </Button>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )
            })
          ) : (
            <div className="py-10 text-center">
              <Package className="mx-auto h-12 w-12 text-muted-foreground" />
              <h3 className="mt-3 text-lg font-semibold">No Products Found</h3>
              <div className="mt-4 flex justify-center gap-2">
                <Button variant="outline" onClick={resetFilters}>
                  Reset Filters
                </Button>
                <Button onClick={resetFilters}>Clear Search</Button>
              </div>
            </div>
          )}
        </div>
        {inventory.length > 0 && (
          <TablePagination
            page={page}
            totalItems={inventoryData?.total ?? inventory.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="products"
          />
        )}
      </Card>


    </div>
  )
}

function ProductThumbnail({ src, name, className }: { src: string; name: string; className: string }) {
  return isVideoUrl(src) ? (
    <video src={src} title={name} className={className} muted playsInline preload="metadata" />
  ) : (
    <img src={src} alt={name} className={className} />
  )
}
