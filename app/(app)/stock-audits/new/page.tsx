"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Check, ChevronDown, ClipboardCheck, Eye, FileText, Loader2, Package, RotateCcw, Search, ScanLine } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Progress } from "@/components/ui/progress"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { apiCall } from "@/hooks/use-api"
import { useToast } from "@/hooks/use-toast"
import { API_ROUTES } from "@/lib/api-routes"
import { fetchAllPages } from "@/lib/fetch-all-pages"
import { cn } from "@/lib/utils"
import { AuditItem, StockAudit, buildAuditItem, createAuditId, demoAuditItems, upsertAudit } from "../audit-data"

interface SubcategoryOption {
  id: string
  name: string
  categoryId: string
  categoryName: string
}

interface CreateAuditResponse {
  id?: string
  message?: string
  data?: { id?: string }
}

interface SubcategoriesResponse {
  message?: string
  subCategories?: Array<{
    subCategoryId?: string
    subCategoryName?: string
    categoryId?: string
    categoryName?: string
  }>
  pages?: number
  currentPage?: number
  itemPerPage?: number
}

export default function NewStockAuditPage() {
  const router = useRouter()
  const { toast } = useToast()
  const [auditName, setAuditName] = useState("")
  const [scope, setScope] = useState<"ALL" | "SELECTED">("SELECTED")
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([])
  const [selectedSubcategoryIds, setSelectedSubcategoryIds] = useState<string[]>([])
  const [pendingCategoryIds, setPendingCategoryIds] = useState<string[]>([])
  const [pendingSubcategoryIds, setPendingSubcategoryIds] = useState<string[]>([])
  const [remarks, setRemarks] = useState("")
  const [subcategoryOpen, setSubcategoryOpen] = useState(false)
  const [subcategorySearch, setSubcategorySearch] = useState("")
  const [subcategories, setSubcategories] = useState<SubcategoryOption[]>([])
  const [subcategoriesLoading, setSubcategoriesLoading] = useState(true)
  const [subcategoriesError, setSubcategoriesError] = useState("")
  const [isSaving, setIsSaving] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [startedAudit, setStartedAudit] = useState<StockAudit | null>(null)
  const [productSearch, setProductSearch] = useState("")
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null)

  const loadSubcategories = useCallback(async () => {
    setSubcategoriesLoading(true)
    setSubcategoriesError("")

    try {
      const allSubcategories = await fetchAllPages<SubcategoryOption>(async (page) => {
        const params = new URLSearchParams({ page: String(page), itemPerPage: "100", sortBy: "createdAt", order: "desc" })
        const { data, error } = await apiCall<SubcategoriesResponse>(
          `${API_ROUTES.categories.base}/subcategories?${params.toString()}`,
        )
        if (error) throw new Error(error)

        const items = (data?.subCategories || [])
          .filter((subcategory) => Boolean(subcategory.subCategoryId))
          .map((subcategory) => ({
            id: subcategory.subCategoryId || "",
            name: subcategory.subCategoryName?.trim() || "Unnamed subcategory",
            categoryId: subcategory.categoryId || "",
            categoryName: subcategory.categoryName?.trim() || "Unnamed category",
          }))
        return { items, pages: Math.max(1, Number(data?.pages) || 1) }
      })

      setSubcategories(Array.from(new Map(allSubcategories.map((item) => [item.id, item])).values()))
    } catch (error) {
      setSubcategories([])
      setSubcategoriesError(error instanceof Error ? error.message : "Failed to load subcategories")
    } finally {
      setSubcategoriesLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadSubcategories()
  }, [loadSubcategories])

  const loading = subcategoriesLoading
  const categoryGroupMap = new Map<string, { id: string; name: string; subcategories: SubcategoryOption[] }>()
  subcategories.forEach((subcategory) => {
    const id = subcategory.categoryId || subcategory.categoryName || "uncategorized"
    const existing = categoryGroupMap.get(id) || {
      id,
      name: subcategory.categoryName || "Uncategorized",
      subcategories: [],
    }
    existing.subcategories.push(subcategory)
    categoryGroupMap.set(id, existing)
  })
  const categoryGroups = Array.from(categoryGroupMap.values())
  const visibleCategoryGroups = categoryGroups.map((category) => ({ ...category, subcategories: category.subcategories.filter((subcategory) => !subcategorySearch.trim() || category.name.toLowerCase().includes(subcategorySearch.trim().toLowerCase()) || subcategory.name.toLowerCase().includes(subcategorySearch.trim().toLowerCase())) })).filter((category) => !subcategorySearch.trim() || category.name.toLowerCase().includes(subcategorySearch.trim().toLowerCase()) || category.subcategories.length)

  const toggleSubcategory = (subcategoryId: string, categoryId: string) => {
    setPendingSubcategoryIds((current) =>
      current.includes(subcategoryId)
        ? current.filter((id) => id !== subcategoryId)
        : [...current, subcategoryId]
    )
    setPendingCategoryIds((current) => current.includes(categoryId) ? current : [...current, categoryId])
  }

  const toggleCategory = (categoryId: string, subcategoryIds: string[]) => {
    setPendingCategoryIds((current) => current.includes(categoryId) ? current.filter((id) => id !== categoryId) : [...current, categoryId])
    if (pendingCategoryIds.includes(categoryId)) {
      setPendingSubcategoryIds((current) => current.filter((id) => !subcategoryIds.includes(id)))
    }
  }

  const validate = () => {
    const nextErrors: Record<string, string> = {}
    if (!auditName.trim()) nextErrors.auditName = "Audit Name is required."
    if (scope === "SELECTED" && !selectedCategoryIds.length && !selectedSubcategoryIds.length) {
      nextErrors.subcategories = "Select at least one category or subcategory, or choose All."
    }
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const createDemoAudit = (id: string): StockAudit => ({
    id,
    auditCode: id,
    auditName: auditName.trim(),
    status: "IN_PROGRESS",
    createdBy: "Demo Admin",
    createdAt: new Date().toISOString(),
    auditDate: new Date().toISOString(),
    scope,
    categoryIds: scope === "ALL" ? [] : selectedCategoryIds,
    subCategoryIds: scope === "ALL" ? [] : selectedSubcategoryIds,
    subCategoryNames: [],
    completedAt: null,
    remarks: remarks.trim(),
    items: demoAuditItems,
    totalItems: demoAuditItems.length,
    totalProductCount: demoAuditItems.length,
  })

  const startAudit = async () => {
    if (!validate()) return

    setIsSaving(true)
    const { data, error } = await apiCall<CreateAuditResponse>(`${API_ROUTES.stockAudits.base}/start`, {
      method: "POST",
      body: JSON.stringify({
        name: auditName.trim(),
        scope,
        categoryIds: scope === "ALL" ? [] : selectedCategoryIds,
        subCategoryIds: scope === "ALL" ? [] : selectedSubcategoryIds,
        remarks: remarks.trim(),
      }),
    })
    setIsSaving(false)

    if (error) {
      toast({ title: "Unable to start audit", description: error, variant: "destructive" })
      return
    }

    const auditId = data?.data?.id || data?.id
    if (!auditId) {
      toast({ title: "Unable to start audit", description: "The API did not return an audit ID.", variant: "destructive" })
      return
    }

    toast({
      title: "Audit started",
      description: "Stock snapshots are ready for scanning.",
    })
    router.push(`/stock-audits/${encodeURIComponent(auditId)}/scan`)
  }

  const productRows = startedAudit?.items.filter((item) => {
    const query = productSearch.trim().toLowerCase()
    if (!query) return true
    return [item.productName, item.sku, item.barcode, item.variantName, item.variantValue]
      .some((value) => String(value || "").toLowerCase().includes(query))
  }) || []
  const totalScannedQty = startedAudit?.items.reduce((sum, item) => sum + item.scannedStock, 0) || 0
  const totalRemainingQty = startedAudit?.items.reduce((sum, item) => sum + Math.max(0, item.systemStock - item.scannedStock), 0) || 0
  const selectedItem = startedAudit?.items.find((item) => item.productId === selectedProductId) || null
  const selectedScannedRows = selectedItem ? Math.min(selectedItem.scannedStock, 4) : 0
  const selectedScanRows = selectedItem ? Array.from({ length: 5 }, (_, index) => ({
    id: `${selectedItem.productId}-${index}`,
    barcode: selectedItem.barcode || "-",
    scanned: index < selectedScannedRows,
  })) : []

  const updateStartedAuditItems = (items: AuditItem[]) => {
    if (!startedAudit) return
    const nextAudit = { ...startedAudit, items }
    setStartedAudit(nextAudit)
    upsertAudit(nextAudit)
  }

  const removeScannedInput = (productId: string) => {
    if (!startedAudit) return
    updateStartedAuditItems(startedAudit.items.map((item) =>
      item.productId === productId
        ? buildAuditItem({ ...item, scannedStock: Math.max(0, item.scannedStock - 1) })
        : item
    ))
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Button asChild variant="ghost" size="sm" className="-ml-3">
            <Link href="/stock-audits">
              <ArrowLeft className="h-4 w-4" />
              Back to Stock Audits
            </Link>
          </Button>
          <h1 className="text-2xl font-bold tracking-tight">New Stock Audit</h1>
        </div>
      </div>

      <Card className="rounded-xl border-slate-200 shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5" />
            Audit Setup
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="audit-name">Audit Name *</Label>
            <Input
              id="audit-name"
              value={auditName}
              onChange={(event) => {
                setAuditName(event.target.value)
                setErrors((current) => ({ ...current, auditName: "" }))
              }}
              className={errors.auditName ? "border-destructive" : ""}
            />
            {errors.auditName && <p className="text-xs font-medium text-destructive">{errors.auditName}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="subcategories">Categories / Subcategories *</Label>
            <Popover
              open={subcategoryOpen}
              onOpenChange={(open) => {
                if (open) {
                  setPendingCategoryIds(selectedCategoryIds)
                  setPendingSubcategoryIds(selectedSubcategoryIds)
                }
                setSubcategoryOpen(open)
              }}
            >
              <PopoverTrigger asChild>
                <Button
                  id="subcategories"
                  type="button"
                  variant="outline"
                  role="combobox"
                  disabled={subcategoriesLoading}
                  className={cn("w-full justify-between border-slate-300 bg-white font-normal shadow-sm hover:bg-slate-50", errors.subcategories && "border-destructive")}
                >
                  {subcategoriesLoading
                    ? "Loading subcategories..."
                    : scope === "ALL"
                      ? "All categories"
                      : selectedCategoryIds.length || selectedSubcategoryIds.length
                        ? `${selectedCategoryIds.length + selectedSubcategoryIds.length} selection${selectedCategoryIds.length + selectedSubcategoryIds.length === 1 ? "" : "s"}`
                        : "Select categories or subcategories"}
                  <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>

              <PopoverContent align="start" className="w-[min(440px,calc(100vw-2rem))] border-slate-300 bg-white p-0 shadow-lg">
                <div className="border-b p-2"><Input value={subcategorySearch} onChange={(event) => setSubcategorySearch(event.target.value)} placeholder="Search categories or subcategories" className="h-8" /></div>
                <div className="max-h-72 space-y-1 overflow-y-auto p-2">
                  {subcategoriesError ? (
                    <p className="px-3 py-2 text-sm text-destructive">Unable to load subcategories: {subcategoriesError}</p>
                  ) : visibleCategoryGroups.length > 0 ? (
                    visibleCategoryGroups.map((category) => {
                      const subcategoryIds = category.subcategories.map((subcategory) => subcategory.id)
                      const categorySelected = pendingCategoryIds.includes(category.id)
                      const hasSelectedChildren = subcategoryIds.some((id) => pendingSubcategoryIds.includes(id))
                      return (
                        <div key={category.id} className="rounded-lg border bg-slate-50/60 p-2">
                          <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm font-semibold hover:bg-white">
                            <Checkbox
                              checked={categorySelected ? true : hasSelectedChildren ? "indeterminate" : false}
                              onCheckedChange={() => toggleCategory(category.id, subcategoryIds)}
                            />
                            {category.name}
                          </label>
                          <div className="ml-5 mt-1 space-y-1 border-l pl-3">
                            {category.subcategories.map((subcategory) => (
                              <label key={subcategory.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-white">
                                <Checkbox
                                  checked={pendingSubcategoryIds.includes(subcategory.id)}
                                  onCheckedChange={() => toggleSubcategory(subcategory.id, category.id)}
                                />
                                {subcategory.name}
                              </label>
                            ))}
                          </div>
                        </div>
                      )
                    })
                  ) : (
                    <p className="px-3 py-2 text-sm text-muted-foreground">No categories found.</p>
                  )}
                </div>

                <div className="sticky bottom-0 flex gap-2 border-t bg-white p-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => {
                      setScope("ALL")
                      setSelectedCategoryIds([])
                      setSelectedSubcategoryIds([])
                      setPendingCategoryIds([])
                      setPendingSubcategoryIds([])
                      setErrors((current) => ({ ...current, subcategories: "" }))
                      setSubcategoryOpen(false)
                    }}
                  >
                    All categories
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="flex-1"
                    disabled={!pendingCategoryIds.length && !pendingSubcategoryIds.length}
                    onClick={() => {
                      setScope("SELECTED")
                      setSelectedCategoryIds(pendingCategoryIds)
                      setSelectedSubcategoryIds(pendingSubcategoryIds)
                      setErrors((current) => ({ ...current, subcategories: "" }))
                      setSubcategoryOpen(false)
                    }}
                  >
                    Add selected
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
            {errors.subcategories && <p className="text-xs font-medium text-destructive">{errors.subcategories}</p>}
          </div>

          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="remarks">Remarks</Label>
            <Textarea id="remarks" value={remarks} onChange={(event) => setRemarks(event.target.value)} />
          </div>
        </CardContent>
        <CardFooter className="justify-end border-t px-5 py-4">
          <Button type="button" onClick={startAudit} disabled={loading || isSaving}>
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <ClipboardCheck className="h-4 w-4" />}
            Start Audit
          </Button>
        </CardFooter>
      </Card>

      {startedAudit && (
        <Card className="overflow-hidden rounded-xl border-slate-200 shadow-sm">
          <CardHeader className="gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2">
                <ScanLine className="h-5 w-5" />
                Products to Scan
              </CardTitle>
              <p className="text-sm text-muted-foreground">{startedAudit.auditName}</p>
            </div>
            <div className="relative w-full sm:max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={productSearch}
                onChange={(event) => setProductSearch(event.target.value)}
                placeholder="Search product, SKU, or barcode..."
                className="pr-24 pl-9"
              />
              <Button
                type="button"
                size="sm"
                className="absolute right-1 top-1/2 h-8 -translate-y-1/2"
              >
                <ScanLine className="h-4 w-4" />
                Scan
              </Button>
            </div>
          </CardHeader>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>Barcode</TableHead>
                  <TableHead>Scanned</TableHead>
                  <TableHead>Remaining</TableHead>
                  <TableHead>Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {productRows.length > 0 ? productRows.map((item) => {
                  const requiredQty = Math.max(0, item.systemStock)
                  const scannedQty = Math.max(0, item.scannedStock)
                  const remainingQty = Math.max(0, requiredQty - scannedQty)
                  const progressValue = requiredQty > 0 ? Math.min(100, Math.round((scannedQty / requiredQty) * 100)) : 100
                  const showViewItem = item.barcode !== "23432413"
                  return (
                    <TableRow key={item.productId}>
                      <TableCell>
                        <div className="flex min-w-56 items-center gap-3">
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
                            {item.productImage ? <img src={item.productImage} alt={item.productName} className="h-full w-full object-cover" /> : <Package className="h-5 w-5 text-muted-foreground" />}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-medium">{item.productName}</p>
                            {(item.variantName || item.variantValue) && (
                              <p className="truncate text-xs text-muted-foreground">{[item.variantName, item.variantValue].filter(Boolean).join(" - ")}</p>
                            )}
                            <p className="truncate text-xs text-muted-foreground">{item.sku || item.barcode}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="font-medium">
                        {item.barcode === "Unique" ? (
                          <span className="inline-flex rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                            Unique
                          </span>
                        ) : item.barcode || "-"}
                      </TableCell>
                      <TableCell>
                        <div className="min-w-48 space-y-2">
                          <p className="text-sm font-medium">{scannedQty} / {requiredQty}</p>
                          <Progress value={progressValue} className={cn("h-1.5 bg-slate-200", remainingQty === 0 ? "[&>div]:bg-emerald-600" : "[&>div]:bg-slate-700")} />
                        </div>
                      </TableCell>
                      <TableCell className="font-medium">{remainingQty}</TableCell>
                      <TableCell>
                        {showViewItem ? (
                          <Button type="button" size="sm" variant="outline" onClick={() => setSelectedProductId(item.productId)}>
                            <Eye className="h-4 w-4" />
                            View Item
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  )
                }) : (
                  <TableRow>
                    <TableCell colSpan={5} className="py-12 text-center text-muted-foreground">
                      No products match this search.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {startedAudit && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="rounded-xl border-slate-200 shadow-sm">
            <CardContent className="flex items-center gap-4 p-5">
              <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <ScanLine className="h-7 w-7" />
              </div>
              <div>
                <p className="text-sm font-medium text-muted-foreground">Scanned Qty</p>
                <p className="text-2xl font-bold">{totalScannedQty}</p>
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-xl border-slate-200 shadow-sm">
            <CardContent className="flex items-center gap-4 p-5">
              <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-orange-50 text-orange-600">
                <FileText className="h-7 w-7" />
              </div>
              <div>
                <p className="text-sm font-medium text-muted-foreground">Remaining Qty</p>
                <p className="text-2xl font-bold">{totalRemainingQty}</p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <Dialog open={Boolean(selectedItem)} onOpenChange={(open) => !open && setSelectedProductId(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{selectedItem?.productName || "Scanned Item"}</DialogTitle>
            <DialogDescription>{[selectedItem?.variantName, selectedItem?.variantValue].filter(Boolean).join(" - ") || selectedItem?.sku || "Audit product details"}</DialogDescription>
          </DialogHeader>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Barcode</TableHead>
                  <TableHead className="w-32 text-center">Status</TableHead>
                  <TableHead className="w-32 text-center">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {selectedScanRows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium">{row.barcode}</TableCell>
                    <TableCell className="w-32 text-center">
                      <span className="mx-auto flex h-9 w-9 items-center justify-center">
                        {row.scanned ? <Check className="h-4 w-4 text-emerald-600" /> : "-"}
                      </span>
                    </TableCell>
                    <TableCell className="w-32 text-center">
                      {row.scanned && selectedItem ? (
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          className="h-8 w-8 border-red-200 bg-red-50 text-red-600 hover:border-red-300 hover:bg-red-100 hover:text-red-700"
                          aria-label="Remove scanned input"
                          onClick={() => removeScannedInput(selectedItem.productId)}
                        >
                          <RotateCcw className="h-4 w-4" />
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
