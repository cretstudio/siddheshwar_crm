"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowDownRight, ArrowLeft, ArrowRight, BarChart3, Barcode, Download, Eye, Loader2, Package, Printer, Search } from "lucide-react"

import { TablePagination } from "@/components/table-pagination"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { apiCall, useApi } from "@/hooks/use-api"
import { apiFetchDeduped } from "@/lib/api-client"
import { useToast } from "@/hooks/use-toast"
import { API_ROUTES } from "@/lib/api-routes"
import { BRAND_NAME } from "@/lib/brand"
import { printBarcodeLabel } from "@/lib/barcode-print"
import { getTransactionBeforeStock } from "@/lib/inventory-stock-change"
import { getProductPotentialSalesValue, getVariantPotentialSalesValue } from "@/lib/inventory-value"
import { cn } from "@/lib/utils"

interface Variant {
  id: string
  inventoryId?: string
  availableQuantity: number
  reservedQuantity: number
  reorderLevel: number
  potentialSalesValue?: number
  inventoryValue?: number
  costPrice?: string | number
  sellingPrice?: string | number
  barcode?: string
  barcodes?: Array<string | BarcodeRecord>
  barcodeMode?: "SHARED" | "UNIQUE"
  sku?: string
  name?: string
  value?: string
  slug?: string
}

interface NamedItem {
  id?: string
  name?: string
}

interface ProductCategory extends NamedItem {
  subcategory?: NamedItem
  parent?: NamedItem
}

interface InventoryDetailResponse {
  message?: string
  inventory?: {
    product?: {
      id?: string
      name?: string
      status?: string
      barcodeMode?: "SHARED" | "UNIQUE"
      costPrice?: string | number
      sellingPrice?: string | number
      category?: ProductCategory | ProductCategory[]
      categories?: ProductCategory[]
      subcategory?: NamedItem | NamedItem[]
      categoryName?: string | string[]
      subCategory?: NamedItem | NamedItem[]
      subCategories?: NamedItem[]
      subCategoryName?: string | string[]
      totalVariantCount?: number
      totalStock?: number
      totalPotentialSalesValue?: number
      totalInventoryValue?: number
      images?: Array<{ imageUrl?: string }>
      productVariant?: Variant[]
    }
    transactions?: InventoryTransaction[]
    createdAt?: string
    updatedAt?: string
  }
}

type NameSource = string | string[] | NamedItem | NamedItem[] | undefined

function getNames(...sources: NameSource[]) {
  const names = sources.flatMap((source) => {
    const values = Array.isArray(source) ? source : [source]
    return values.flatMap((value) => {
      if (typeof value === "string") return value.trim() ? [value.trim()] : []
      return value?.name?.trim() ? [value.name.trim()] : []
    })
  })
  return Array.from(new Set(names))
}

function getNestedSubcategories(category?: ProductCategory | ProductCategory[]) {
  const categories = Array.isArray(category) ? category : category ? [category] : []
  return categories.flatMap((item) => [item.subcategory, item.parent].filter(Boolean) as NamedItem[])
}

interface AdjustmentForm {
  variant: Variant
  adjustmentType: "STOCK_IN" | "STOCK_OUT" | "STOCK_ADJUSTMENT"
  quantity: string
  remarks: string
}

interface InventoryTransaction {
  id?: string
  transactionId?: string
  stockAdjustmentId?: string | null
  inventoryId?: string
  transactionType?: string
  type?: string
  changeQuantity?: number | string
  changedQuantity?: number | string
  totalAvailableQuantity?: number | string
  variantId?: string
  beforeStock?: number
  beforeQuantity?: number
  previousQuantity?: number
  afterStock?: number
  afterQuantity?: number
  currentQuantity?: number
  availableQuantityAfter?: number
  variantName?: string
  variantValue?: string
  barcode?: string
  barcodeNumber?: string
  barcodes?: Array<string | BarcodeRecord>
  barcodeNumbers?: string[]
  stockInBarcodes?: Array<string | BarcodeRecord>
  stockOutBarcodes?: Array<string | BarcodeRecord>
  inBarcodes?: Array<string | BarcodeRecord>
  outBarcodes?: Array<string | BarcodeRecord>
  productVariant?: { name?: string; value?: string; sku?: string; barcode?: string; barcodeMode?: "SHARED" | "UNIQUE" }
  orderId?: string
  orderNumber?: string
  order?: { id?: string; orderNumber?: string }
  sale?: { orderId?: string; orderNumber?: string; order?: { id?: string; orderNumber?: string } }
  return?: { orderId?: string; orderNumber?: string; order?: { id?: string; orderNumber?: string } }
  initiatedBy?: string | { type?: string; id?: string; fullName?: string; name?: string; email?: string }
  createdBy?: { fullName?: string; name?: string; email?: string }
  user?: { fullName?: string; name?: string; email?: string }
  remarks?: string
  createdAt: string
  updatedAt?: string
}

interface TransactionResponse {
  transactions?: InventoryTransaction[]
  total?: number
  pages?: number
  currentPage?: number
  itemPerPage?: number
}

/**
 * `GET /v1/inventory/transactions/{transactionId}` — the authoritative single
 * movement payload behind "View Transaction". The list rows omit barcode detail,
 * so this is where `barcodeMode` and the resolved `barcodes` come from.
 */
interface InventoryTransactionDetail {
  transactionId?: string
  stockAdjustmentId?: string | null
  createdAt?: string
  variantName?: string
  variantValue?: string
  variantId?: string
  type?: string
  changedQuantity?: number | string
  totalAvailableQuantity?: number | string
  remarks?: string
  initiatedBy?: InventoryTransaction["initiatedBy"]
  barcodeMode?: "SHARED" | "UNIQUE"
  barcodes?: BarcodeRecord[]
}

interface InventoryTransactionDetailResponse {
  message?: string
  data?: InventoryTransactionDetail
}

interface StockAdjustmentDetailUser {
  id?: string
  fullName?: string
  email?: string
  phone?: string
}

interface StockAdjustmentDetailItem {
  id?: string
  productVariantId?: string
  adjustmentType?: string
  quantity?: number
  reason?: string
  previousQuantity?: number
  resultingQuantity?: number
  barcodes?: Array<string | BarcodeRecord>
  barcodeNumbers?: string[]
  stockInBarcodes?: Array<string | BarcodeRecord>
  stockOutBarcodes?: Array<string | BarcodeRecord>
  inBarcodes?: Array<string | BarcodeRecord>
  outBarcodes?: Array<string | BarcodeRecord>
  productVariant?: {
    name?: string
    value?: string
    slug?: string
    sku?: string
    barcode?: string
    barcodeMode?: "SHARED" | "UNIQUE"
    barcodes?: Array<string | BarcodeRecord>
  }
}

interface StockAdjustmentDetailRecord {
  id: string
  createdAt?: string
  requestedBy?: StockAdjustmentDetailUser
  items?: StockAdjustmentDetailItem[]
}

interface StockAdjustmentDetailResponse {
  message?: string
  data?: StockAdjustmentDetailRecord
}

const defaultTransactionPageSize = 10
type MovementTypeFilter = "all" | "adjusted" | "sale" | "return"

export default function InventoryDetailPage() {
  const params = useParams<{ id: string }>()
  const productId = Array.isArray(params.id) ? params.id[0] : params.id
  const endpoint = `${API_ROUTES.inventory.base}/${encodeURIComponent(productId)}`
  const { data, loading, error, refetch } = useApi<InventoryDetailResponse>(endpoint)
  const { toast } = useToast()
  const [form, setForm] = useState<AdjustmentForm | null>(null)
  const [transactionPage, setTransactionPage] = useState(1)
  const [selectedTransactionInventoryId, setSelectedTransactionInventoryId] = useState("")
  const [transactionData, setTransactionData] = useState<TransactionResponse | null>(null)
  const [transactionsLoading, setTransactionsLoading] = useState(false)
  const [transactionsError, setTransactionsError] = useState<string | null>(null)
  const [barcodeSearchInput, setBarcodeSearchInput] = useState("")
  const [barcodeSearch, setBarcodeSearch] = useState("")
  const [movementTypeFilter, setMovementTypeFilter] = useState<MovementTypeFilter>("all")
  const [transactionRefresh, setTransactionRefresh] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [barcodeVariant, setBarcodeVariant] = useState<Variant | null>(null)
  const [stockMovement, setStockMovement] = useState<InventoryTransaction | null>(null)
  const [viewTransactionLoading, setViewTransactionLoading] = useState(false)
  const [viewTransactionError, setViewTransactionError] = useState<string | null>(null)
  const viewTransactionRequestRef = useRef(0)

  const product = data?.inventory?.product
  const variants = product?.productVariant || []
  const totalStock = Number(product?.totalStock ?? variants.reduce((sum, variant) => sum + Number(variant.availableQuantity || 0), 0))
  const variantCount = Number(product?.totalVariantCount ?? variants.length)
  const barcodeMode = product?.barcodeMode ?? (variants.some((variant) => variant.barcodeMode === "UNIQUE") ? "UNIQUE" : "SHARED")
  const potentialSalesValue = getProductPotentialSalesValue(product || {}, variants)
  const selectedTransactionVariant = variants.find((variant) => variant.inventoryId === selectedTransactionInventoryId)

  useEffect(() => {
    const inventoryIds = variants.map((variant) => variant.inventoryId).filter(Boolean) as string[]
    if (!inventoryIds.length) {
      setSelectedTransactionInventoryId("")
      setTransactionData(null)
      return
    }
    if (!inventoryIds.includes(selectedTransactionInventoryId)) {
      setSelectedTransactionInventoryId(inventoryIds[0])
      setTransactionPage(1)
    }
  }, [selectedTransactionInventoryId, variants])

  useEffect(() => {
    if (!selectedTransactionInventoryId) {
      setTransactionData(null)
      return
    }

    let active = true
    const loadTransactions = async () => {
      setTransactionsLoading(true)
      setTransactionsError(null)
      const query = new URLSearchParams({ page: String(transactionPage), itemPerPage: String(defaultTransactionPageSize), sortBy: "createdAt", order: "desc" })
      if (barcodeSearch) query.set("search", barcodeSearch)
      if (movementTypeFilter !== "all") {
        query.set("type", movementTypeFilter === "sale" ? "SALES" : movementTypeFilter.toUpperCase())
      }
      const url = `${API_ROUTES.inventory.base}/${encodeURIComponent(selectedTransactionInventoryId)}/transaction?${query.toString()}`
      const result = await apiCall<TransactionResponse>(url)
      if (!active) return
      const transactions = (result.data?.transactions || [])
        .map((transaction, index) => ({
          ...transaction,
          id: transaction.id || transaction.transactionId || `${transaction.variantId || transaction.inventoryId || "transaction"}-${transaction.createdAt}-${index}`,
          transactionType: transaction.transactionType || transaction.type || "",
          changeQuantity: Number(transaction.changeQuantity ?? transaction.changedQuantity) || 0,
          afterStock: toOptionalNumber(transaction.afterStock ?? transaction.totalAvailableQuantity),
        }))
        .sort((first, second) => new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime())
      setTransactionData(result.data ? { ...result.data, transactions, itemPerPage: defaultTransactionPageSize } : null)
      setTransactionsError(result.error)
      setTransactionsLoading(false)
    }
    loadTransactions()
    return () => { active = false }
  }, [barcodeSearch, movementTypeFilter, selectedTransactionInventoryId, transactionPage, transactionRefresh])

  const openStockMovement = async (transaction: InventoryTransaction) => {
    const requestId = ++viewTransactionRequestRef.current
    setStockMovement(transaction)
    setViewTransactionError(null)
    setViewTransactionLoading(true)

    // `id` falls back to a synthetic key built in the list normaliser, so only trust
    // it when it really looks like a transaction id — otherwise the lookup 404s.
    const transactionId = transaction.transactionId || (/^[0-9a-f-]{36}$/i.test(transaction.id || "") ? transaction.id : "")
    if (!transactionId) {
      setViewTransactionLoading(false)
      return
    }

    const { data, error } = await apiCall<InventoryTransactionDetailResponse>(
      `${API_ROUTES.inventory.transactions}/${encodeURIComponent(transactionId)}`
    )
    if (requestId !== viewTransactionRequestRef.current) return
    if (error || !data?.data) {
      setViewTransactionError(error || "Transaction details could not be loaded.")
      setViewTransactionLoading(false)
      return
    }

    const detail = applyTransactionDetail(transaction, data.data)
    // The transaction endpoint reports no "before" quantity, so only movements backed
    // by a stock adjustment can show a stock change; that still needs the adjustment record.
    if (detail.stockAdjustmentId) {
      const adjustment = await apiCall<StockAdjustmentDetailResponse>(
        `${API_ROUTES.stockAdjustments.base}/${encodeURIComponent(detail.stockAdjustmentId)}`
      )
      if (requestId !== viewTransactionRequestRef.current) return
      if (!adjustment.error && adjustment.data?.data) {
        setStockMovement(applyStockAdjustmentDetail(detail, adjustment.data.data))
        setViewTransactionLoading(false)
        return
      }
    }

    setStockMovement(detail)
    setViewTransactionLoading(false)
  }

  const closeStockMovement = () => {
    viewTransactionRequestRef.current += 1
    setViewTransactionLoading(false)
    setViewTransactionError(null)
    setStockMovement(null)
  }

  const applyTransactionSearch = () => {
    const nextSearch = barcodeSearchInput.trim()
    setTransactionPage(1)
    if (nextSearch === barcodeSearch) {
      setTransactionRefresh((value) => value + 1)
      return
    }
    setBarcodeSearch(nextSearch)
  }

  const openAdjustment = (variant: Variant) => {
    setForm({
      variant,
      adjustmentType: "STOCK_ADJUSTMENT",
      quantity: "",
      remarks: "",
    })
  }

  const submitAdjustment = async () => {
    if (!form) return
    if (!form.variant.inventoryId) {
      toast({ title: "Inventory ID missing", description: "This variant is not linked to an inventory record.", variant: "destructive" })
      return
    }
    const enteredQuantity = Number(form.quantity)
    if (!Number.isFinite(enteredQuantity) || enteredQuantity <= 0) {
      toast({ title: "Quantity required", description: "Please enter a quantity greater than zero.", variant: "destructive" })
      return
    }
    const currentQuantity = Number(form.variant.availableQuantity) || 0
    if (form.adjustmentType === "STOCK_OUT" && enteredQuantity > currentQuantity) {
      toast({ title: "Insufficient stock", description: "Stock Out quantity cannot exceed the current quantity.", variant: "destructive" })
      return
    }

    const transactionType = form.adjustmentType === "STOCK_IN"
      ? "STOCK_ADDED"
      : form.adjustmentType === "STOCK_OUT"
        ? "STOCK_REMOVED"
        : "STOCK_ADJUSTED"
    if (!form.remarks.trim()) {
      toast({ title: "Reason required", description: "Please enter a reason for this inventory update.", variant: "destructive" })
      return
    }

    setSubmitting(true)
    const inventoryId = form.variant.inventoryId
    const { error: patchError } = await apiCall(`${API_ROUTES.inventory.base}/${encodeURIComponent(inventoryId)}`, {
      method: "PATCH",
      body: JSON.stringify({
        availableQuantity: enteredQuantity,
        transactionType,
        remarks: form.remarks.trim(),
      }),
    })
    setSubmitting(false)

    if (patchError) {
      toast({ title: "Unable to update stock", description: patchError, variant: "destructive" })
      return
    }
    toast({ title: "Stock updated", description: `${form.variant.name || form.variant.sku || "Variant"} was updated successfully.` })
    setForm(null)
    setTransactionPage(1)
    setTransactionRefresh((value) => value + 1)
    refetch()
  }

  if (loading) return <div className="flex min-h-[420px] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>

  if (error || !product) {
    return (
      <Card className="mx-auto mt-12 max-w-md text-center"><CardContent className="p-8">
        <Package className="mx-auto h-10 w-10 text-muted-foreground" />
        <h2 className="mt-3 text-lg font-semibold">Unable to load inventory</h2>
        <p className="mt-1 text-sm text-muted-foreground">{error || "Inventory details were not found."}</p>
        <Button className="mt-4" onClick={refetch}>Retry</Button>
      </CardContent></Card>
    )
  }

  const imageUrl = product.images?.[0]?.imageUrl
  const categoryNames = getNames(product.categoryName, product.category, product.categories)
  const subcategoryNames = getNames(
    product.subCategoryName,
    product.subCategory,
    product.subCategories,
    product.subcategory,
    getNestedSubcategories(product.category),
  )
  const categoryPath = [categoryNames.join(", "), subcategoryNames.join(", ")].filter(Boolean).join(" / ") || "N/A"
  const productStatus = product.status?.replaceAll("_", " ") || "N/A"

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button size="icon" variant="outline" asChild><Link href="/inventory" aria-label="Back to inventory"><ArrowLeft className="h-4 w-4" /></Link></Button>
          <div><h1 className="text-3xl font-bold tracking-tight">Inventory Details</h1><p className="text-muted-foreground">Product stock and variants</p></div>
        </div>
      </div>

      <Card className="overflow-hidden border-slate-200 shadow-sm"><CardContent className="p-4">
        <div className="flex flex-col gap-4 lg:flex-row">
          <div className="flex items-start gap-4 rounded-lg border bg-slate-50/70 p-4 lg:w-[360px]">
              <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white">
                {imageUrl ? <img src={imageUrl} alt={product.name || "Product"} className="h-full w-full object-cover" /> : <Package className="h-10 w-10 text-muted-foreground" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium uppercase text-muted-foreground">Product</p>
                <h2 className="mt-1 text-xl font-semibold leading-snug text-slate-950">{product.name || "Unnamed product"}</h2>
              </div>
          </div>
          <div className="grid flex-1 content-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <SummaryTile label="Product Status" value={productStatus} badgeVariant={productStatus.toLowerCase() === "active" ? "default" : "secondary"} />
            <SummaryTile label="Barcode Mode" value={barcodeMode} badgeVariant="outline" />
            <SummaryTile label="Total Stock" value={totalStock.toLocaleString("en-IN")} emphasis />
            <SummaryTile label="Potential Sales Value" value={formatMoney(potentialSalesValue)} emphasis />
            <SummaryTile label="Variant Count" value={variantCount.toLocaleString("en-IN")} emphasis />
            <SummaryTile label="Categories" value={categoryNames.join(", ") || "N/A"} />
            <SummaryTile label="Subcategories" value={subcategoryNames.join(", ") || "N/A"} />
          </div>
        </div>
      </CardContent></Card>

      <Card className="overflow-hidden"><CardHeader><CardTitle>Variant Inventory</CardTitle></CardHeader><div className="overflow-x-auto">
        <Table><TableHeader><TableRow><TableHead>Variant</TableHead><TableHead>SKU</TableHead><TableHead className="text-center">Current Stock</TableHead><TableHead className="text-center">Stock Status</TableHead><TableHead className="text-right">Potential Sales Value</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
          <TableBody>{variants.length ? variants.map((variant) => (
            <TableRow key={variant.id}><TableCell className="font-medium">{formatVariantName(variant)}</TableCell><TableCell className="font-mono text-xs">{variant.sku || "N/A"}</TableCell><TableCell className="text-center">{Number(variant.availableQuantity || 0).toLocaleString("en-IN")}</TableCell><TableCell className="text-center"><StockStatusBadge current={variant.availableQuantity} reorder={variant.reorderLevel} /></TableCell><TableCell className="text-right">{formatMoney(getVariantPotentialSalesValue(variant, product))}</TableCell><TableCell className="text-right"><Button type="button" size="sm" variant="outline" onClick={() => setBarcodeVariant(variant)}><Barcode className="h-4 w-4" />View Barcode</Button></TableCell></TableRow>
          )) : <TableRow><TableCell colSpan={6} className="py-10 text-center text-muted-foreground">No product variants found.</TableCell></TableRow>}</TableBody>
        </Table>
      </div></Card>

      <Card className="overflow-hidden"><CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between"><CardTitle>Stock Transaction</CardTitle>
        <form
          className="grid w-full gap-3 sm:max-w-4xl sm:grid-cols-[minmax(0,1fr)_auto_180px]"
          onSubmit={(event) => {
            event.preventDefault()
            applyTransactionSearch()
          }}
        >
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={barcodeSearchInput} onChange={(event) => setBarcodeSearchInput(event.target.value)} className="pl-10" placeholder="Search barcode" />
          </div>
          <Button type="submit">Search</Button>
          <Select value={movementTypeFilter} onValueChange={(value: MovementTypeFilter) => { setMovementTypeFilter(value); setTransactionPage(1) }}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="adjusted">Adjusted</SelectItem>
              <SelectItem value="sale">Sales</SelectItem>
              <SelectItem value="return">Return</SelectItem>
            </SelectContent>
          </Select>
        </form>
      </CardHeader>
        <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Variant</TableHead><TableHead>Transaction Type</TableHead><TableHead className="text-center">Quantity</TableHead><TableHead className="text-center">Updated Stock</TableHead><TableHead>Reason</TableHead><TableHead>Initiated By</TableHead><TableHead className="text-right">Action</TableHead></TableRow></TableHeader><TableBody>
          {transactionsLoading ? <TableRow><TableCell colSpan={8} className="py-10 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-primary" /></TableCell></TableRow> : transactionsError ? <TableRow><TableCell colSpan={8} className="py-10 text-center text-destructive">{transactionsError}</TableCell></TableRow> : transactionData?.transactions?.length ? transactionData.transactions.map((transaction) => <TableRow key={transaction.id}><TableCell className="whitespace-nowrap">{formatTransactionDate(transaction.createdAt)}</TableCell><TableCell>{formatTransactionVariant(transaction, variants)}</TableCell><TableCell>{formatStockMovementType(transaction)}</TableCell><TableCell className="text-center">{formatSignedNumber(transaction.changeQuantity)}</TableCell><TableCell className="text-center">{formatOptionalNumber(getAfterStock(transaction))}</TableCell><TableCell><ReasonCell transaction={transaction} /></TableCell><TableCell>{formatInitiatedBy(transaction)}</TableCell><TableCell className="text-right"><Button size="sm" variant="outline" onClick={() => void openStockMovement(transaction)}><Eye className="h-4 w-4" />View Transaction</Button></TableCell></TableRow>) : <TableRow><TableCell colSpan={8} className="py-10 text-center text-muted-foreground">No stock transactions found.</TableCell></TableRow>}
        </TableBody></Table></div>
        {!transactionsLoading && !transactionsError && Boolean(transactionData?.total) && <TablePagination page={transactionPage} totalItems={transactionData?.total || 0} pageSize={defaultTransactionPageSize} onPageChange={setTransactionPage} itemLabel={selectedTransactionVariant ? `${formatVariantName(selectedTransactionVariant)} transactions` : "transactions"} />}
      </Card>

      <BarcodeSheet open={Boolean(barcodeVariant)} onOpenChange={(open) => !open && setBarcodeVariant(null)} variant={barcodeVariant} productName={product.name || "Product"} productDetails={categoryPath} />

      <StockMovementDialog transaction={stockMovement} variants={variants} loading={viewTransactionLoading} error={viewTransactionError} onClose={closeStockMovement} />

      <Dialog open={!!form} onOpenChange={(open) => !open && setForm(null)}><DialogContent className="sm:max-w-[480px]">
        <DialogHeader><DialogTitle>Adjust Stock</DialogTitle><DialogDescription>Update the stock quantity for the selected product variant.</DialogDescription></DialogHeader>
        {form && <div className="grid gap-4 py-2">
          <div className="space-y-2"><Label>Product Variant</Label><div className="flex items-center justify-between gap-4 text-sm"><span className="font-medium">{form.variant.name || "Unnamed variant"}{form.variant.value ? ` - ${form.variant.value}` : ""}</span><span className="whitespace-nowrap text-muted-foreground">Current quantity: <strong className="text-foreground">{form.variant.availableQuantity}</strong></span></div></div>
          <div className="space-y-2"><Label>Adjustment Type</Label><Select value={form.adjustmentType} onValueChange={(value: AdjustmentForm["adjustmentType"]) => setForm({ ...form, adjustmentType: value })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="STOCK_IN">Stock In</SelectItem><SelectItem value="STOCK_OUT">Stock Out</SelectItem><SelectItem value="STOCK_ADJUSTMENT">Stock Adjustment</SelectItem></SelectContent></Select></div>
          <Field label="Quantity" value={form.quantity} onChange={(value) => setForm({ ...form, quantity: value })} />
          <div className="space-y-2"><Label htmlFor="remarks">Reason</Label><Input id="remarks" value={form.remarks} onChange={(event) => setForm({ ...form, remarks: event.target.value })} /></div>
        </div>}
        <DialogFooter><Button variant="outline" onClick={() => setForm(null)}>Cancel</Button><Button onClick={submitAdjustment} disabled={submitting}>{submitting && <Loader2 className="h-4 w-4 animate-spin" />}{submitting ? "Saving..." : "Adjust Stock"}</Button></DialogFooter>
      </DialogContent></Dialog>
    </div>
  )
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <div className="space-y-2"><Label>{label}</Label><Input type="number" min={0} value={value} onChange={(event) => onChange(event.target.value)} /></div>
}

function formatTransactionDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "N/A" : date.toLocaleString("en-IN")
}

function formatStockMovementType(transaction: InventoryTransaction) {
  const movementType = getStockMovementType(transaction)
  if (movementType === "sale") return "Sale"
  if (movementType === "return") return "Return"
  return "Adjusted"
}

function SummaryTile({ label, value, emphasis = false, badgeVariant }: { label: string; value: string; emphasis?: boolean; badgeVariant?: "default" | "secondary" | "destructive" | "outline" }) {
  return (
    <div className="min-h-20 rounded-lg border border-slate-200 bg-white p-3">
      <p className="text-xs font-medium uppercase text-muted-foreground">{label}</p>
      {badgeVariant ? (
        <Badge className="mt-2" variant={badgeVariant}>{value}</Badge>
      ) : (
        <p className={`mt-2 leading-snug text-slate-950 ${emphasis ? "text-2xl font-semibold" : "text-sm font-medium"}`}>{value}</p>
      )}
    </div>
  )
}

function StockStatusBadge({ current, reorder }: { current: number; reorder: number }) {
  const stock = Number(current || 0)
  const status = stock === 0
    ? { label: "Out of Stock", variant: "destructive" as const }
    : stock <= Number(reorder || 0)
      ? { label: "Low", variant: "secondary" as const }
      : { label: "In Stock", variant: "default" as const }

  return <Badge variant={status.variant}>{status.label}</Badge>
}

function formatVariantName(variant: Variant) {
  return [variant.name || "Unnamed variant", variant.value].filter(Boolean).join(" - ")
}

function formatMoney(value?: string | number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(value) || 0)
}

/**
 * The transaction endpoint returns its quantities as JSON strings (`"740"`), and
 * `Number.isFinite` performs no coercion, so a numeric string has to be converted
 * before any finite check or it reads as a missing value.
 */
function toOptionalNumber(value?: number | string | null) {
  if (value === undefined || value === null || value === "") return undefined
  const number = Number(value)
  return Number.isFinite(number) ? number : undefined
}

function formatOptionalNumber(value?: number | string) {
  const number = toOptionalNumber(value)
  return number === undefined ? "N/A" : number.toLocaleString("en-IN")
}

function formatSignedNumber(value?: number | string) {
  const number = toOptionalNumber(value) ?? 0
  return `${number > 0 ? "+" : ""}${number.toLocaleString("en-IN")}`
}

function getAfterStock(transaction: InventoryTransaction) {
  return transaction.afterStock ?? transaction.afterQuantity ?? transaction.currentQuantity ?? transaction.availableQuantityAfter ?? transaction.totalAvailableQuantity
}

/**
 * Merges the dedicated transaction payload over the list row. Only fields the
 * detail endpoint actually returned win, so anything it omits (an order reference,
 * for instance, which it does not carry) keeps the list row's value.
 */
function applyTransactionDetail(transaction: InventoryTransaction, detail: InventoryTransactionDetail): InventoryTransaction {
  const changeQuantity = toOptionalNumber(detail.changedQuantity ?? transaction.changeQuantity ?? transaction.changedQuantity) ?? 0
  const type = detail.type || transaction.type
  return {
    ...transaction,
    id: transaction.id || detail.transactionId || transaction.transactionId,
    transactionId: detail.transactionId || transaction.transactionId,
    stockAdjustmentId: detail.stockAdjustmentId ?? transaction.stockAdjustmentId ?? undefined,
    createdAt: detail.createdAt || transaction.createdAt,
    variantName: detail.variantName || transaction.variantName,
    variantValue: detail.variantValue || transaction.variantValue,
    variantId: detail.variantId || transaction.variantId,
    type,
    transactionType: detail.type || transaction.transactionType || type,
    changeQuantity,
    changedQuantity: changeQuantity,
    afterStock: toOptionalNumber(detail.totalAvailableQuantity ?? transaction.afterStock ?? transaction.totalAvailableQuantity),
    remarks: detail.remarks || transaction.remarks,
    initiatedBy: detail.initiatedBy || transaction.initiatedBy,
    barcodes: detail.barcodes?.length ? detail.barcodes : transaction.barcodes,
    // `productVariant` is built here only to carry `barcodeMode`, which the transaction
    // endpoint returns on its own. It has to borrow the variant name from the response
    // too, otherwise formatTransactionVariant finds a nameless object and falls back to
    // "Unnamed variant" instead of using `variantName` / `variantValue`.
    productVariant: detail.barcodeMode
      ? {
          ...transaction.productVariant,
          name: transaction.productVariant?.name || detail.variantName,
          value: transaction.productVariant?.value || detail.variantValue,
          barcodeMode: detail.barcodeMode,
        }
      : transaction.productVariant,
  }
}

function applyStockAdjustmentDetail(transaction: InventoryTransaction, adjustment: StockAdjustmentDetailRecord): InventoryTransaction {
  const item = adjustment.items?.find((entry) => entry.id === transaction.variantId || entry.productVariantId === transaction.variantId) || adjustment.items?.[0]
  if (!item) {
    return {
      ...transaction,
      id: adjustment.id || transaction.id,
      createdAt: adjustment.createdAt || transaction.createdAt,
      initiatedBy: adjustment.requestedBy
        ? { type: "ADMIN", id: adjustment.requestedBy.id, fullName: adjustment.requestedBy.fullName, name: adjustment.requestedBy.fullName, email: adjustment.requestedBy.email }
        : transaction.initiatedBy,
    }
  }
  const previousQuantity = Number(item.previousQuantity)
  const resultingQuantity = Number(item.resultingQuantity)
  const rawQuantity = Number(item.quantity)
  const sign = ((toOptionalNumber(transaction.changeQuantity) ?? 0) < 0 && rawQuantity > 0) ? -1 : 1
  const quantity = Number.isFinite(rawQuantity) ? rawQuantity * sign : transaction.changeQuantity
  const isStockIn = item.adjustmentType === "STOCK_IN"
  const isStockOut = item.adjustmentType === "STOCK_OUT"
  const adjustmentBarcodes = Array.from(new Set([
    ...normalizeBarcodes(item.barcodes),
    ...normalizeBarcodes(item.barcodeNumbers),
    ...normalizeBarcodes(item.stockInBarcodes),
    ...normalizeBarcodes(item.stockOutBarcodes),
    ...normalizeBarcodes(item.inBarcodes),
    ...normalizeBarcodes(item.outBarcodes),
    ...normalizeBarcodes(item.productVariant?.barcodes),
  ]))
  return {
    ...transaction,
    id: adjustment.id || transaction.id,
    createdAt: adjustment.createdAt || transaction.createdAt,
    remarks: item.reason || transaction.remarks,
    changeQuantity: quantity,
    changedQuantity: transaction.changedQuantity ?? quantity,
    beforeStock: Number.isFinite(previousQuantity) ? previousQuantity : transaction.beforeStock,
    beforeQuantity: Number.isFinite(previousQuantity) ? previousQuantity : transaction.beforeQuantity,
    previousQuantity: Number.isFinite(previousQuantity) ? previousQuantity : transaction.previousQuantity,
    afterStock: Number.isFinite(resultingQuantity) ? resultingQuantity : transaction.afterStock,
    afterQuantity: Number.isFinite(resultingQuantity) ? resultingQuantity : transaction.afterQuantity,
    currentQuantity: Number.isFinite(resultingQuantity) ? resultingQuantity : transaction.currentQuantity,
    variantName: item.productVariant?.name || transaction.variantName,
    variantValue: item.productVariant?.value || transaction.variantValue,
    variantId: item.productVariantId || transaction.variantId,
    productVariant: item.productVariant
      ? { name: item.productVariant.name, value: item.productVariant.value, sku: item.productVariant.sku, barcode: item.productVariant.barcode, barcodeMode: item.productVariant.barcodeMode }
      : transaction.productVariant,
    barcodes: adjustmentBarcodes.length ? adjustmentBarcodes : transaction.barcodes,
    barcodeNumbers: item.barcodeNumbers || transaction.barcodeNumbers,
    stockInBarcodes: isStockIn && adjustmentBarcodes.length ? adjustmentBarcodes : item.stockInBarcodes || transaction.stockInBarcodes || undefined,
    stockOutBarcodes: isStockOut && adjustmentBarcodes.length ? adjustmentBarcodes : item.stockOutBarcodes || transaction.stockOutBarcodes || undefined,
    inBarcodes: isStockIn && adjustmentBarcodes.length ? adjustmentBarcodes : item.inBarcodes || transaction.inBarcodes || undefined,
    outBarcodes: isStockOut && adjustmentBarcodes.length ? adjustmentBarcodes : item.outBarcodes || transaction.outBarcodes || undefined,
    initiatedBy: adjustment.requestedBy
      ? { type: "ADMIN", id: adjustment.requestedBy.id, fullName: adjustment.requestedBy.fullName, name: adjustment.requestedBy.fullName, email: adjustment.requestedBy.email }
      : transaction.initiatedBy,
  }
}

function formatTransactionVariant(transaction: InventoryTransaction, variants: Variant[]) {
  const variant = variants.find((item) => item.inventoryId === transaction.inventoryId)
  // `productVariant` is not always a full object — it can be present only to carry
  // `barcodeMode`, and formatVariantName would print "Unnamed variant" for that. It
  // renders only `name` / `value`, so prefer it exactly when it has one of those and
  // otherwise let `variantName` / `variantValue` (or the variant lookup) answer.
  const productVariant = transaction.productVariant
  if (productVariant?.name || productVariant?.value) {
    return formatVariantName({ ...productVariant, id: transaction.inventoryId || "", availableQuantity: 0, reservedQuantity: 0, reorderLevel: 0 })
  }
  if (transaction.variantName || transaction.variantValue) return [transaction.variantName || "Variant", transaction.variantValue].filter(Boolean).join(" - ")
  return variant ? formatVariantName(variant) : "N/A"
}

function formatInitiatedBy(transaction: InventoryTransaction) {
  const value = transaction.initiatedBy || transaction.createdBy || transaction.user
  if (!value) return "N/A"
  if (typeof value === "string") return value
  return value.fullName || value.name || value.email || "N/A"
}

function matchesBarcodeSearch(transaction: InventoryTransaction, variants: Variant[], search: string) {
  const query = search.trim().toLowerCase()
  if (!query) return true
  const variant = variants.find((item) => item.inventoryId === transaction.inventoryId)
  return getAllTransactionBarcodes(transaction, variant).some((barcode) => barcode.toLowerCase().includes(query))
}

function matchesMovementType(transaction: InventoryTransaction, filter: MovementTypeFilter) {
  const movementType = getStockMovementType(transaction)
  if (!movementType) return false
  if (filter === "all") return true
  return movementType === filter
}

function isVisibleStockMovement(transaction: InventoryTransaction) {
  return Boolean(getStockMovementType(transaction))
}

/** Movement kinds the transaction endpoint distinguishes (see the `type` query param). */
type MovementKind = Exclude<MovementTypeFilter, "all">

const RETURN_PATTERN = /\b(return|returned|refund|refunded|received)\b/
const SALE_PATTERN = /\b(sale|sales|sold|completed|shipment|shipped|shipping|dispatch|dispatched|delivered)\b/
const ADJUSTED_PATTERN = /\b(adjust|adjusted|adjustment|stock|added|removed)\b/

/**
 * The endpoint states the movement type outright in `type` / `transactionType`
 * ("SALES", "ADJUSTED", "RETURN"), so that field decides.
 *
 * This used to be decided by a keyword scan over a blob that also contained the
 * free-text `remarks`, and remarks such as "Reservation converted to sale for order
 * ..." tripped the reserve filter, so genuine sales were reported as adjustments.
 * The scan is kept only as a fallback for payloads that carry no type at all.
 */
function getStockMovementType(transaction: InventoryTransaction): MovementKind | null {
  const declared = resolveDeclaredMovementType(transaction)
  if (declared) return declared

  const text = getTransactionSearchText(transaction)
  if (isTemporaryReserveMovementText(text)) return null
  if (RETURN_PATTERN.test(text)) return "return"
  if (SALE_PATTERN.test(text)) return "sale"
  if (ADJUSTED_PATTERN.test(text)) return "adjusted"
  return null
}

function resolveDeclaredMovementType(transaction: InventoryTransaction): MovementKind | null {
  for (const raw of [transaction.transactionType, transaction.type]) {
    const value = raw?.trim().replaceAll("_", " ").toLowerCase()
    if (!value) continue
    if (RETURN_PATTERN.test(value)) return "return"
    if (SALE_PATTERN.test(value)) return "sale"
    if (ADJUSTED_PATTERN.test(value)) return "adjusted"
  }
  return null
}

function getTransactionSearchText(transaction: InventoryTransaction) {
  return [
    transaction.transactionType,
    transaction.type,
    transaction.remarks,
    transaction.orderNumber,
    transaction.sale?.orderNumber,
    transaction.return?.orderNumber,
  ].filter(Boolean).join(" ").replaceAll("_", " ").toLowerCase()
}

function isTemporaryReserveMovementText(text: string) {
  return /\b(temp|temporary|reserve|reserved|reservation|hold|held)\b/.test(text)
}

function ReasonCell({ transaction }: { transaction: InventoryTransaction }) {
  const movementType = getStockMovementType(transaction)
  const orderLink = getTransactionOrderLink(transaction)
  if ((movementType === "sale" || movementType === "return") && orderLink) {
    return (
      <div className="space-y-1">
        <Link href={orderLink.href} className="font-medium text-blue-700 hover:underline">
          {orderLink.label}
        </Link>
        {transaction.remarks ? <p className="text-xs text-muted-foreground">{transaction.remarks}</p> : null}
      </div>
    )
  }

  return <span>{transaction.remarks || "N/A"}</span>
}

function getTransactionOrderLink(transaction: InventoryTransaction) {
  const id = transaction.order?.id || transaction.sale?.order?.id || transaction.return?.order?.id || transaction.orderId || transaction.sale?.orderId || transaction.return?.orderId
  const label = transaction.order?.orderNumber || transaction.sale?.order?.orderNumber || transaction.return?.order?.orderNumber || transaction.orderNumber || transaction.sale?.orderNumber || transaction.return?.orderNumber || id
  if (!id) return null
  return { href: `/orders/${encodeURIComponent(id)}`, label: label || id }
}

function StockMovementDialog({ transaction, variants, loading, error, onClose }: { transaction: InventoryTransaction | null; variants: Variant[]; loading: boolean; error?: string | null; onClose: () => void }) {
  const variant = transaction ? findTransactionVariant(transaction, variants) : undefined
  const quantity = Number(transaction?.changeQuantity || 0)
  const isStockIn = quantity > 0
  const effect: InventoryEffect = quantity > 0 ? "in" : quantity < 0 ? "out" : "neutral"
  const movementBarcodes = transaction ? getMovementBarcodes(transaction, variant, isStockIn ? "in" : "out") : []
  const barcodeMode = getTransactionBarcodeMode(transaction, variant, movementBarcodes)
  const sharedBarcode = movementBarcodes[0] || transaction?.barcodeNumber || transaction?.barcode || transaction?.productVariant?.barcode || variant?.barcode || "N/A"
  const displayBarcodes = movementBarcodes.length ? movementBarcodes : sharedBarcode !== "N/A" ? [sharedBarcode] : []
  const beforeStock = transaction ? getTransactionBeforeStock(transaction) : undefined
  const afterStock = transaction ? getAfterStock(transaction) : undefined

  return (
    <Dialog open={Boolean(transaction)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[92vh] max-w-[min(94vw,900px)] flex-col gap-0 overflow-hidden rounded-xl border-slate-200 p-0 shadow-2xl">
        {transaction && (
          <>
          {loading && (
            <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-6 py-2.5 text-sm text-muted-foreground sm:px-8">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading latest transaction details...
            </div>
          )}
          {error && (
            <div role="alert" className="border-b border-red-200 bg-red-50 px-6 py-2.5 text-sm text-red-700 sm:px-8">
              {error} Showing the details available from the transaction list.
            </div>
          )}
          <div className="overflow-y-auto px-6 pb-6 pt-6 sm:px-8">
            <DialogHeader className="pr-8 text-left">
              <DialogTitle className="text-2xl font-bold text-slate-950">Stock Transaction Details</DialogTitle>
              <DialogDescription className="mt-1 text-base font-medium text-slate-950">
                {formatTransactionVariant(transaction, variants)} <span className="px-1">-</span> {formatTransactionDate(transaction.createdAt)}
              </DialogDescription>
            </DialogHeader>

            <div className="mt-5 grid gap-4 md:grid-cols-[1fr_1fr_1.32fr]">
              <MovementSummaryTile label="Transaction Type" value={formatStockMovementType(transaction)} />
              <MovementSummaryTile label="Adjustment Type" value={getTransactionAdjustmentLabel(effect)} />
              <InventoryEffectTile effect={effect} />
            </div>

            <div className="mt-5 overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className="grid sm:grid-cols-[0.85fr_1.2fr_1.05fr]">
                <MovementMetric label="Quantity" value={formatEffectQuantity(quantity, effect)} valueClassName={effect === "in" ? "text-emerald-700" : effect === "out" ? "text-red-700" : ""} />
                <MovementMetric
                  label="Stock Change"
                  value={beforeStock !== undefined && afterStock !== undefined ? `${beforeStock} -> ${afterStock}` : "N/A"}
                  richValue={beforeStock !== undefined && afterStock !== undefined ? <StockChangeValue before={beforeStock} after={toOptionalNumber(afterStock) ?? 0} effect={effect} /> : undefined}
                />
                <MovementMetric label="Initiated By" value={formatInitiatedBy(transaction)} />
              </div>
              <div className="border-t border-slate-200 p-4">
                <p className="text-xs font-semibold uppercase text-slate-500">Reason</p>
                <p className="mt-2 break-words text-base font-medium text-slate-950">{getTransactionReason(transaction)}</p>
              </div>
            </div>

            <section className="mt-6 rounded-lg border border-slate-200 bg-white p-4">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-700">
                    <BarChart3 className="h-4 w-4" />
                  </span>
                  <h3 className="truncate text-xl font-bold text-slate-950">Barcode Details</h3>
                </div>
                <Badge
                  variant="outline"
                  className={cn(
                    "shrink-0 rounded-full px-4 py-1 text-sm font-bold",
                    barcodeMode === "UNIQUE"
                      ? "border-violet-200 bg-violet-50 text-violet-700"
                      : "border-emerald-200 bg-emerald-50 text-emerald-700"
                  )}
                >
                  {barcodeMode}
                </Badge>
              </div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase text-slate-500">{barcodeMode === "UNIQUE" ? "Affected Barcodes" : "Shared Barcode"}</p>
                <span className="shrink-0 text-xs font-medium text-violet-700">
                  {displayBarcodes.length.toLocaleString("en-IN")} barcode{displayBarcodes.length === 1 ? "" : "s"}
                </span>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/40 p-4">
                {displayBarcodes.length ? (
                  <p className="break-words font-mono text-sm font-semibold leading-loose text-slate-950">
                    {displayBarcodes.map((barcode, index) => (
                      <span key={`${barcode}-${index}`} className="inline-block">
                        {barcode}
                        {index < displayBarcodes.length - 1 ? ", " : ""}
                      </span>
                    ))}
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">No barcodes found.</p>
                )}
              </div>
            </section>
          </div>
          <DialogFooter className="border-t border-slate-200 bg-white px-6 py-4 sm:px-8"><Button variant="outline" className="h-11 min-w-24 rounded-lg border-slate-300 font-semibold" onClick={onClose}>Close</Button></DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function MovementSummaryTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-h-24 rounded-lg border border-slate-200 bg-white p-5">
      <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
      <p className="mt-3 break-words text-lg font-bold text-slate-950">{value}</p>
    </div>
  )
}

function InventoryEffectTile({ effect }: { effect: InventoryEffect }) {
  const isStockIn = effect === "in"
  const isNeutral = effect === "neutral"

  return (
    <div
      className={cn(
        "flex min-h-24 items-center justify-center gap-5 rounded-lg border p-5",
        isNeutral
          ? "border-slate-200 bg-slate-50 text-slate-700"
          : isStockIn
            ? "border-emerald-200 bg-emerald-50/70 text-emerald-700"
            : "border-red-200 bg-red-50/70 text-red-700"
      )}
    >
      <span className={cn("flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-4 bg-white/70", isStockIn ? "border-emerald-200" : isNeutral ? "border-slate-200" : "border-red-200")}>
        <ArrowDownRight className={cn("h-7 w-7", isStockIn ? "rotate-180" : "")} />
      </span>
      <div>
        <p className="text-xs font-semibold uppercase">Inventory Effect</p>
        <p className="mt-2 text-2xl font-extrabold uppercase">{isNeutral ? "No Change" : isStockIn ? "Stock In" : "Stock Out"}</p>
      </div>
    </div>
  )
}

function MovementMetric({ label, value, valueClassName, richValue }: { label: string; value: string; valueClassName?: string; richValue?: ReactNode }) {
  return (
    <div className="border-b border-slate-200 p-4 sm:border-b-0 sm:border-r sm:last:border-r-0">
      <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
      {richValue || <p className={cn("mt-3 break-words text-lg font-bold text-slate-950", valueClassName)}>{value}</p>}
    </div>
  )
}

function StockChangeValue({ before, after, effect }: { before: number; after: number; effect: InventoryEffect }) {
  return (
    <p className="mt-3 flex flex-wrap items-center gap-2 text-lg font-bold text-slate-950">
      <span>{before.toLocaleString("en-IN")}</span>
      <span className="sr-only">to</span>
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border",
          effect === "in"
            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
            : effect === "out"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-slate-200 bg-slate-50 text-slate-600",
        )}
      >
        <ArrowRight className="h-4 w-4" />
      </span>
      <span className={cn(effect === "in" ? "text-emerald-700" : effect === "out" ? "text-red-700" : "text-slate-950")}>{after.toLocaleString("en-IN")}</span>
    </p>
  )
}

type InventoryEffect = "in" | "out" | "neutral"

function findTransactionVariant(transaction: InventoryTransaction, variants: Variant[]) {
  return variants.find((item) =>
    item.inventoryId === transaction.inventoryId ||
    item.sku === transaction.productVariant?.sku ||
    item.barcode === transaction.productVariant?.barcode ||
    item.barcode === transaction.barcode ||
    item.barcode === transaction.barcodeNumber
  )
}

function getTransactionBarcodeMode(transaction: InventoryTransaction | null, variant: Variant | undefined, barcodes: string[]): "SHARED" | "UNIQUE" {
  const explicitMode = transaction?.productVariant?.barcodeMode || variant?.barcodeMode
  if (explicitMode === "UNIQUE" || explicitMode === "SHARED") return explicitMode
  return barcodes.length > 1 ? "UNIQUE" : "SHARED"
}

function getTransactionAdjustmentLabel(effect: InventoryEffect) {
  if (effect === "in") return "Plus"
  if (effect === "out") return "Minus"
  return "No Change"
}

function formatEffectQuantity(value: number, effect: InventoryEffect) {
  const prefix = effect === "in" ? "+" : effect === "out" ? "-" : ""
  return `${prefix}${Math.abs(Number(value || 0)).toLocaleString("en-IN")}`
}

function getTransactionReason(transaction: InventoryTransaction) {
  const orderLink = getTransactionOrderLink(transaction)
  if (orderLink && (getStockMovementType(transaction) === "sale" || getStockMovementType(transaction) === "return")) {
    return orderLink.label
  }
  return transaction.remarks || "N/A"
}

function getMovementBarcodes(transaction: InventoryTransaction, variant: Variant | undefined, direction: "in" | "out") {
  const directional = direction === "in"
    ? [...normalizeBarcodes(transaction.stockInBarcodes), ...normalizeBarcodes(transaction.inBarcodes)]
    : [...normalizeBarcodes(transaction.stockOutBarcodes), ...normalizeBarcodes(transaction.outBarcodes)]
  // The transaction's own barcodes are not direction-scoped. Gating them on the
  // quantity sign, as this used to, hid them for a zero-change movement — a
  // reservation converted to a sale reports `changedQuantity: "0"` — and mixed
  // every unit-barcode into a partial stock-out. Use them only when the
  // directional lists have not already named the affected units.
  const fallback = directional.length
    ? []
    : [
        ...normalizeBarcodes(transaction.barcodes),
        ...normalizeBarcodes(transaction.barcodeNumbers),
        ...normalizeBarcodes([transaction.barcodeNumber, transaction.barcode, transaction.productVariant?.barcode, variant?.barcode]),
      ]

  return Array.from(new Set([...directional, ...fallback].filter(Boolean)))
}

function getAllTransactionBarcodes(transaction: InventoryTransaction, variant?: Variant) {
  return Array.from(new Set([
    ...normalizeBarcodes(transaction.stockInBarcodes),
    ...normalizeBarcodes(transaction.inBarcodes),
    ...normalizeBarcodes(transaction.stockOutBarcodes),
    ...normalizeBarcodes(transaction.outBarcodes),
    ...normalizeBarcodes(transaction.barcodes),
    ...normalizeBarcodes(transaction.barcodeNumbers),
    ...normalizeBarcodes([transaction.barcodeNumber, transaction.barcode, transaction.productVariant?.barcode, variant?.barcode]),
  ].filter(Boolean)))
}

function normalizeBarcodes(values?: Array<string | BarcodeRecord | undefined>) {
  return (values || [])
    .map((value) => typeof value === "string" ? value : value?.value || value?.barcode || "")
    .filter(Boolean)
}

type BarcodeRecord = { id?: string; value?: string; barcode?: string; barcodeNumber?: string }
type BarcodeResponse = { barcodes?: BarcodeRecord[]; data?: BarcodeRecord[] | { barcodes?: BarcodeRecord[]; pagination?: { total?: number; pages?: number; totalPages?: number } }; total?: number; pages?: number; totalPages?: number; pagination?: { total?: number; pages?: number; totalPages?: number } }

function BarcodeSheet({ open, onOpenChange, variant, productName, productDetails }: { open: boolean; onOpenChange: (open: boolean) => void; variant: Variant | null; productName: string; productDetails: string }) {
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
      setLoading(true)
      setError("")
      try {
        const query = new URLSearchParams({ page: String(page), itemPerPage: "20", productVariantId: variant.id })
        if (search) query.set("search", search)
        const response = await apiFetchDeduped(`${API_ROUTES.barcodes.base}?${query.toString()}`)
        const data: BarcodeResponse = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error((data as { message?: string }).message || "Failed to load barcodes")
        const nested = data.data && !Array.isArray(data.data) ? data.data : undefined
        const rows = Array.isArray(data.barcodes) ? data.barcodes : Array.isArray(nested?.barcodes) ? nested.barcodes : Array.isArray(data.data) ? data.data : []
        const pagination = data.pagination || nested?.pagination || data
        if (!active) return
        setBarcodes(rows)
        setTotal(Number(pagination.total) || rows.length)
        setPages(Math.max(1, Number(pagination.pages || pagination.totalPages) || 1))
      } catch (requestError) {
        if (!active) return
        setBarcodes([])
        setTotal(0)
        setPages(1)
        setError(requestError instanceof Error ? requestError.message : "Failed to load barcodes")
      } finally { if (active) setLoading(false) }
    }
    void loadBarcodes()
    return () => { active = false }
  }, [open, page, search, searchRequest, variant?.id])

  const applySearch = () => { setPage(1); setSearch(searchInput.trim()); setSearchRequest((current) => current + 1) }
  const resetSearch = () => { setSearchInput(""); setSearch(""); setPage(1); setSearchRequest((current) => current + 1) }

  return <Sheet open={open} onOpenChange={onOpenChange}><SheetContent side="right" className="w-full overflow-y-auto sm:max-w-2xl"><SheetHeader><SheetTitle>Barcodes</SheetTitle><SheetDescription>{variant ? `${productName} - ${formatVariantName(variant)}${variant.sku ? ` (${variant.sku})` : ""}` : "Product barcode labels"}</SheetDescription></SheetHeader><div className="mt-5 space-y-5"><form className="flex flex-wrap justify-end gap-2" onSubmit={(event) => { event.preventDefault(); applySearch() }}><Input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search barcode number" className="w-full sm:w-64" /><Button type="submit" size="sm">Search</Button>{searchInput || search ? <Button type="button" size="sm" variant="outline" onClick={resetSearch}>Reset</Button> : null}</form>{loading ? <div className="flex min-h-52 items-center justify-center text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin" />Loading barcodes...</div> : error ? <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div> : barcodes.length ? <div className="overflow-hidden rounded-lg border"><Table><TableHeader><TableRow><TableHead className="w-20">S. No.</TableHead><TableHead>Barcode number</TableHead><TableHead className="w-28 text-right">Actions</TableHead></TableRow></TableHeader><TableBody>{barcodes.map((barcode, index) => { const value = barcode.value || barcode.barcode || barcode.barcodeNumber; return <TableRow key={barcode.id || value || index}><TableCell>{(page - 1) * 20 + index + 1}</TableCell><TableCell className="font-mono text-sm">{value || "N/A"}</TableCell><TableCell><BarcodeGraphic value={value} productName={productName} productDetails={productDetails} price={variant?.sellingPrice} /></TableCell></TableRow> })}</TableBody></Table></div> : <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">No barcodes found for this variant.</div>}</div>{!loading && !error && total > 0 ? <SheetFooter className="mt-6 border-t pt-4"><p className="mr-auto text-sm text-muted-foreground">Page {page} of {pages}</p><Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</Button><Button type="button" variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage((current) => current + 1)}>Next</Button></SheetFooter> : null}</SheetContent></Sheet>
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

function stripHtml(value?: string) {
  if (!value) return "N/A"
  const document = new DOMParser().parseFromString(value, "text/html")
  return document.body.textContent?.replace(/\s+/g, " ").trim() || "N/A"
}
