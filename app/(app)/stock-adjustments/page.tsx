"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import Link from "next/link"
import { ArrowDownRight, ArrowLeft, BarChart3, Check, ChevronDown, Eye, Loader2, Plus, Search, X } from "lucide-react"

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
import { Badge } from "@/components/ui/badge"
import { TablePagination } from "@/components/table-pagination"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { apiCall, useApi } from "@/hooks/use-api"
import { useSession } from "@/hooks/use-auth"
import { useToast } from "@/hooks/use-toast"
import { API_ROUTES } from "@/lib/api-routes"
import { formatDisplayDateTime } from "@/lib/date"
import { isSuperAdminUser } from "@/lib/store/auth-slice"
import { cn } from "@/lib/utils"

type AdjustmentType = "STOCK_IN" | "STOCK_OUT" | "STOCK_CORRECTION"
type AdjustmentMode = "single" | "bulk"

interface InventoryItem {
  _id: string
  name: string
  variants: InventoryVariant[]
}

interface InventoryVariant {
  variantId: string
  name?: string
  value?: string
  sku?: string
  barcode?: string
  barcodes?: string[]
  barcodeMode?: "SHARED" | "UNIQUE"
  availableQuantity?: number
  reservedQuantity?: number
  reorderLevel?: number
}

interface ProductsListItem {
  productId?: string
  productName?: string
  variants?: Array<{
    variantId?: string
    name?: string
    value?: string
    sku?: string
    barcode?: string
    barcodes?: string[]
    barcodeMode?: "SHARED" | "UNIQUE"
    availableQuantity?: number
    reservedQuantity?: number
  }>
}

interface ProductsListResponse {
  message?: string
  products?: ProductsListItem[]
}

interface StockAuditApiResponse {
  id: string
  name?: string
  auditCode?: string
  remarks?: string | null
  status?: "IN_PROGRESS" | "COMPLETED"
  createdAt?: string
  items?: Array<{
    productVariantId?: string
    productVariantName?: string | null
    productName?: string | null
    sku?: string
    barcode?: string | null
    availableQuantity?: number
    scannedStock?: number
    differenceStock?: number
    remarks?: string | null
  }>
}

interface StockAuditListResponse {
  data?: StockAuditApiResponse[]
  total?: number
  pages?: number
  currentPage?: number
  itemPerPage?: number
}

interface StockMovement {
  _id: string
  productName: string
  variantName?: string
  sku: string
  barcode?: string
  type: "in" | "out" | "adjustment"
  quantity: number
  user: string
  date: string
  createdAt: string
  reason?: string
  remarks?: string
  currentStock?: number
  newStock?: number
  updatedAt?: string
  status?: StockAdjustmentStatus
  itemCount?: number
  items?: StockAdjustmentItem[]
  approvedBy?: string
  rejectedBy?: string
  approvedAt?: string | null
  rejectedAt?: string | null
  [key: string]: unknown
}

type BarcodeValue = string | { value?: string; barcode?: string; barcodeNumber?: string }
type RemovalBarcodeRecord = { id?: string; value?: string; barcode?: string; barcodeNumber?: string }
type RemovalBarcodeResponse = { barcodes?: RemovalBarcodeRecord[]; data?: RemovalBarcodeRecord[] | { barcodes?: RemovalBarcodeRecord[]; pagination?: { total?: number } }; total?: number; pagination?: { total?: number } }

type StockAdjustmentStatus = "PENDING" | "APPROVED" | "REJECTED"

interface StockAdjustmentUser {
  id?: string
  fullName?: string
  email?: string
  phone?: string
}

interface StockAdjustmentItem {
  id?: string
  productVariantId?: string
  adjustmentType?: AdjustmentType
  quantity?: number
  reason?: string
  previousQuantity?: number
  resultingQuantity?: number
  barcode?: string | null
  barcodeNumber?: string | null
  barcodeValues?: string[]
  barcodes?: BarcodeValue[]
  barcodeNumbers?: string[]
  stockInBarcodes?: BarcodeValue[]
  stockOutBarcodes?: BarcodeValue[]
  inBarcodes?: BarcodeValue[]
  outBarcodes?: BarcodeValue[]
  productVariant?: {
    name?: string
    value?: string
    slug?: string
    sku?: string
    barcode?: string
    barcodeMode?: "SHARED" | "UNIQUE"
    barcodes?: Array<{ id?: string; barcode?: string; type?: string; status?: string }>
    product?: { id?: string; name?: string }
  }
  createdAt?: string
  updatedAt?: string
}

interface StockAdjustmentApiRecord {
  id: string
  status?: StockAdjustmentStatus
  requestedById?: string
  approvedById?: string | null
  rejectedById?: string | null
  requestedBy?: StockAdjustmentUser
  approvedBy?: StockAdjustmentUser
  rejectedBy?: StockAdjustmentUser
  approvedAt?: string | null
  rejectedAt?: string | null
  items?: StockAdjustmentItem[]
  createdAt?: string
  updatedAt?: string
}

interface StockAdjustmentListResponse {
  message?: string
  data?: StockAdjustmentApiRecord[]
  total?: number
  pages?: number
  currentPage?: number
  itemPerPage?: number
  totalStockIn?: number
  totalStockOut?: number
  totalStockCorrection?: number
}

interface StockAdjustmentDetailResponse {
  message?: string
  data?: StockAdjustmentApiRecord
}

interface BulkAdjustmentRow {
  id: string
  productId: string
  productVariantId: string
  barcodeMode?: "SHARED" | "UNIQUE"
  variants: InventoryVariant[]
  variantsLoading: boolean
  variantsError: string
  adjustmentType: AdjustmentType | ""
  quantity: number | ""
  removalBarcodes: RemovalBarcodeRecord[]
  selectedRemovalBarcodes: string[]
  removalBarcodeSearch: string
  removalBarcodesLoading: boolean
  removalBarcodesError: string
  removalBarcodesVariantId: string
  removalBarcodesPage: number
  removalBarcodesHasMore: boolean
  currentQuantity: number
  reason: string
}

const typeMeta: Record<AdjustmentType, { label: string; apiType: "in" | "out" | "adjustment"; className: string }> = {
  STOCK_IN: {
    label: "Stock In",
    apiType: "in",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  STOCK_OUT: {
    label: "Stock Out",
    apiType: "out",
    className: "border-red-200 bg-red-50 text-red-700",
  },
  STOCK_CORRECTION: {
    label: "Stock Adjustment",
    apiType: "adjustment",
    className: "border-blue-200 bg-blue-50 text-blue-700",
  },
}

const formatDate = (value: string) => formatDisplayDateTime(value)

const createRowId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`

const createEmptyBulkRow = (): BulkAdjustmentRow => ({
  id: createRowId(),
  productId: "",
  productVariantId: "",
  variants: [],
  variantsLoading: false,
  variantsError: "",
  adjustmentType: "",
  quantity: "",
  removalBarcodes: [],
  selectedRemovalBarcodes: [],
  removalBarcodeSearch: "",
  removalBarcodesLoading: false,
  removalBarcodesError: "",
  removalBarcodesVariantId: "",
  removalBarcodesPage: 0,
  removalBarcodesHasMore: false,
  currentQuantity: 0,
  reason: "",
})
const removalBarcodePageSize = 100
const defaultRecentAdjustmentsPageSize = 10

export default function StockAdjustmentPage() {
  const { toast } = useToast()
  const { data: session } = useSession()
  const canReviewAdjustments = isSuperAdminUser(session?.user)
  const [showAdjustmentForm, setShowAdjustmentForm] = useState(false)
  const [mode, setMode] = useState<AdjustmentMode>("single")
  const [selectedProductId, setSelectedProductId] = useState("")
  const [selectedProduct, setSelectedProduct] = useState<InventoryItem | null>(null)
  const [selectedVariant, setSelectedVariant] = useState<InventoryVariant | null>(null)
  const [adjustmentType, setAdjustmentType] = useState<AdjustmentType | "">("STOCK_CORRECTION")
  const [quantity, setQuantity] = useState<number | "">("")
  const [reason, setReason] = useState("")
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [bulkRows, setBulkRows] = useState<BulkAdjustmentRow[]>(() => [createEmptyBulkRow()])
  const [bulkErrors, setBulkErrors] = useState<Record<string, string>>({})
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [confirmMode, setConfirmMode] = useState<AdjustmentMode>("single")
  const [isSaving, setIsSaving] = useState(false)
  const [selectedMovement, setSelectedMovement] = useState<StockMovement | null>(null)
  const [viewAdjustmentId, setViewAdjustmentId] = useState<string | null>(null)
  const [isViewingAdjustment, setIsViewingAdjustment] = useState(false)
  const [viewAdjustmentError, setViewAdjustmentError] = useState("")
  const [reviewRequest, setReviewRequest] = useState<{ movement: StockMovement; action: "APPROVE" | "REJECT" } | null>(null)
  const [reviewing, setReviewing] = useState(false)
  const route = "/stock-adjustments"
  const [recentPage, setRecentPage] = useFilterPrefs(route, "recentPage", 1)
  const [recentPageSize, setRecentPageSize] = useFilterPrefs(route, "recentPageSize", defaultRecentAdjustmentsPageSize)
  const [recentStatus, setRecentStatus] = useFilterPrefs(route, "recentStatus", "ALL" as StockAdjustmentStatus | "ALL")
  const [removalBarcodes, setRemovalBarcodes] = useState<RemovalBarcodeRecord[]>([])
  const [selectedRemovalBarcodes, setSelectedRemovalBarcodes] = useState<string[]>([])
  const [removalBarcodeSearch, setRemovalBarcodeSearch] = useState("")
  const [removalBarcodesLoading, setRemovalBarcodesLoading] = useState(false)
  const [removalBarcodesError, setRemovalBarcodesError] = useState("")
  const [removalBarcodesPage, setRemovalBarcodesPage] = useState(0)
  const [removalBarcodesHasMore, setRemovalBarcodesHasMore] = useState(false)
  const [products, setProducts] = useState<InventoryItem[]>([])
  const [productsLoading, setProductsLoading] = useState(false)
  const [productsError, setProductsError] = useState("")
  const [productSearchInput, setProductSearchInput] = useState("")
  const productSearchRequestRef = useRef(0)
  const adjustmentViewRequestRef = useRef(0)

  const loadProductOptions = useCallback(async (search = productSearchInput) => {
    const requestId = ++productSearchRequestRef.current
    setProductsLoading(true)
    setProductsError("")

    const query = new URLSearchParams()
    if (search.trim()) query.set("search", search.trim())
    const endpoint = `${API_ROUTES.products.base}/list${query.size ? `?${query.toString()}` : ""}`
    const { data, error } = await apiCall<ProductsListResponse>(endpoint)
    if (requestId !== productSearchRequestRef.current) return

    if (error) {
      setProducts([])
      setProductsError(error)
    } else {
      setProducts(
        (data?.products || []).map((product, productIndex) => ({
          _id: product.productId || `product-${productIndex}`,
          name: product.productName?.trim() || `Product ${productIndex + 1}`,
          variants: (product.variants || [])
            .filter((variant) => Boolean(variant.variantId))
            .map((variant) => ({ ...variant, variantId: variant.variantId || "" })),
        }))
      )
    }

    setProductsLoading(false)
  }, [productSearchInput])

  const handleProductDropdownOpen = (open: boolean) => {
    if (open) void loadProductOptions()
  }

  const handleProductSearchChange = (value: string) => {
    setProductSearchInput(value)
    void loadProductOptions(value)
  }
  const adjustmentQuery = useMemo(() => {
    const query = new URLSearchParams({ page: String(recentPage), itemPerPage: String(recentPageSize) })
    if (recentStatus !== "ALL") query.set("status", recentStatus)
    return query.toString()
  }, [recentPage, recentPageSize, recentStatus])
  const {
    data: movementsData,
    loading: movementsLoading,
    error: movementsError,
    refetch: refetchMovements,
  } = useApi<StockAdjustmentListResponse>(`${API_ROUTES.stockAdjustments.base}?${adjustmentQuery}`)

  const recentAdjustments = useMemo<StockMovement[]>(() => (movementsData?.data || []).map(stockAdjustmentToMovement), [movementsData])
  const recentTotalItems = Number(movementsData?.total || 0)
  const recentTotalPages = Math.max(1, Number(movementsData?.pages) || Math.ceil(recentTotalItems / recentPageSize))

  useEffect(() => {
    if (recentPage > recentTotalPages) setRecentPage(recentTotalPages)
  }, [recentPage, recentTotalPages])

  const validate = () => {
    const nextErrors: Record<string, string> = {}
    if (!selectedProduct) nextErrors.product = "Product is required."
    if (!selectedVariant) nextErrors.variant = "Variant is required."
    if (!adjustmentType) nextErrors.adjustmentType = "Adjustment type is required."
    const enteredQuantity = Number(quantity)
    if (!Number.isFinite(enteredQuantity) || enteredQuantity < 0) nextErrors.quantity = "Quantity must be greater than or equal to 0."
    if (adjustmentType && adjustmentType !== "STOCK_CORRECTION" && enteredQuantity <= 0) nextErrors.quantity = "Quantity must be greater than 0."
    if (!reason) nextErrors.reason = "Reason is required."
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const requestSave = () => {
    if (mode === "bulk") {
      requestBulkSave()
      return
    }
    if (!validate()) return
    if (showRemovalBarcodePicker && selectedRemovalCount !== removalUnitCount) {
      setErrors((current) => ({
        ...current,
        removalBarcodes: `Select ${removalUnitCount} barcode${removalUnitCount === 1 ? "" : "s"} to remove.`,
      }))
      return
    }
    setConfirmMode("single")
    setConfirmOpen(true)
  }

  const getBulkProduct = (row: BulkAdjustmentRow) => products.find((product) => product._id === row.productId) || null
  const getBulkVariant = (row: BulkAdjustmentRow) =>
    row.variants.find((variant) => variant.variantId === row.productVariantId) || null

  const updateBulkRow = (rowId: string, patch: Partial<BulkAdjustmentRow>) => {
    setBulkRows((current) => current.map((row) => (row.id === rowId ? { ...row, ...patch } : row)))
    setBulkErrors((current) => {
      const next = { ...current }
      Object.keys(patch).forEach((key) => delete next[`${rowId}.${key}`])
      if ("selectedRemovalBarcodes" in patch || "quantity" in patch || "adjustmentType" in patch || "productVariantId" in patch) {
        delete next[`${rowId}.removalBarcodes`]
      }
      return next
    })
  }

  const selectBulkProduct = (rowId: string, productId: string) => {
    const product = products.find((item) => item._id === productId)
    const variants = product?.variants || []
    updateBulkRow(rowId, {
      productId,
      productVariantId: "",
      barcodeMode: undefined,
      variants,
      variantsLoading: false,
      variantsError: variants.length ? "" : "No variants found for this product.",
      removalBarcodes: [],
      selectedRemovalBarcodes: [],
      removalBarcodeSearch: "",
      removalBarcodesLoading: false,
      removalBarcodesError: "",
      removalBarcodesVariantId: "",
      removalBarcodesPage: 0,
      removalBarcodesHasMore: false,
      currentQuantity: 0,
    })
  }

  const selectBulkVariant = (rowId: string, productVariantId: string) => {
    const duplicate = bulkRows.some((row) => row.id !== rowId && row.productVariantId === productVariantId)
    if (duplicate) {
      setBulkErrors((current) => ({ ...current, [`${rowId}.productVariantId`]: "Variant is already added." }))
      toast({ title: "Duplicate variant", description: "This variant is already in the bulk adjustment.", variant: "destructive" })
      return
    }
    const row = bulkRows.find((item) => item.id === rowId)
    const variant = row?.variants.find((item) => item.variantId === productVariantId)
    updateBulkRow(rowId, {
      productVariantId,
      barcodeMode: variant?.barcodeMode,
      currentQuantity: Number(variant?.availableQuantity || 0),
      removalBarcodes: [],
      selectedRemovalBarcodes: [],
      removalBarcodeSearch: "",
      removalBarcodesLoading: false,
      removalBarcodesError: "",
      removalBarcodesVariantId: "",
      removalBarcodesPage: 0,
      removalBarcodesHasMore: false,
    })
  }

  const addBulkRow = () => setBulkRows((current) => [...current, createEmptyBulkRow()])

  const removeBulkRow = (rowId: string) => {
    setBulkRows((current) => (current.length > 1 ? current.filter((row) => row.id !== rowId) : [createEmptyBulkRow()]))
    setBulkErrors((current) => {
      const next = { ...current }
      Object.keys(next).forEach((key) => {
        if (key.startsWith(`${rowId}.`)) delete next[key]
      })
      return next
    })
  }

  const validateBulk = () => {
    const nextErrors: Record<string, string> = {}
    const seenVariants = new Set<string>()

    bulkRows.forEach((row) => {
      const product = getBulkProduct(row)
      const variant = getBulkVariant(row)
      if (!product) nextErrors[`${row.id}.productId`] = "Product is required."
      if (!variant) nextErrors[`${row.id}.productVariantId`] = "Variant is required."
      if (row.productVariantId && seenVariants.has(row.productVariantId)) {
        nextErrors[`${row.id}.productVariantId`] = "Duplicate variant is not allowed."
      }
      if (row.productVariantId) seenVariants.add(row.productVariantId)
      if (!row.adjustmentType) nextErrors[`${row.id}.adjustmentType`] = "Adjustment type is required."
      const rowQuantity = Number(row.quantity)
      if (!Number.isFinite(rowQuantity) || rowQuantity < 0) nextErrors[`${row.id}.quantity`] = "Quantity must be greater than or equal to 0."
      if (row.adjustmentType && row.adjustmentType !== "STOCK_CORRECTION" && rowQuantity <= 0) nextErrors[`${row.id}.quantity`] = "Quantity must be greater than 0."
      const requiredRemovalCount = getBulkRequiredRemovalUnitCount(row)
      if (shouldShowBulkRemovalBarcodePicker(row) && row.selectedRemovalBarcodes.length !== requiredRemovalCount) {
        nextErrors[`${row.id}.removalBarcodes`] = `Select ${requiredRemovalCount} barcode${requiredRemovalCount === 1 ? "" : "s"} to remove.`
      }
      if (!row.reason) nextErrors[`${row.id}.reason`] = "Reason is required."
    })

    setBulkErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const requestBulkSave = () => {
    if (!validateBulk()) return
    setConfirmMode("bulk")
    setConfirmOpen(true)
  }

  const bulkSummary = useMemo(
    () => ({
      totalProducts: bulkRows.filter((row) => row.productId).length,
      totalStockIn: bulkRows
        .filter((row) => row.adjustmentType === "STOCK_IN")
        .reduce((sum, row) => sum + Number(row.quantity || 0), 0),
      totalStockOut: bulkRows
        .filter((row) => row.adjustmentType === "STOCK_OUT")
        .reduce((sum, row) => sum + Number(row.quantity || 0), 0),
      totalCorrections: bulkRows.filter((row) => row.adjustmentType === "STOCK_CORRECTION").length,
    }),
    [bulkRows]
  )

  useEffect(() => {
    bulkRows.forEach((row) => {
      const requiredRemovalCount = getBulkRequiredRemovalUnitCount(row)
      if (row.selectedRemovalBarcodes.length > requiredRemovalCount) {
        updateBulkRow(row.id, { selectedRemovalBarcodes: row.selectedRemovalBarcodes.slice(0, requiredRemovalCount) })
      }
    })
  }, [bulkRows])

  useEffect(() => {
    bulkRows.forEach((row) => {
      if (!shouldShowBulkRemovalBarcodePicker(row)) return
      if (!row.productVariantId || row.removalBarcodesLoading || row.removalBarcodesVariantId === row.productVariantId) return

      updateBulkRow(row.id, { removalBarcodesLoading: true, removalBarcodesError: "" })
      const query = new URLSearchParams({ page: "1", itemPerPage: String(removalBarcodePageSize), productVariantId: row.productVariantId })
      void apiCall<RemovalBarcodeResponse>(`${API_ROUTES.barcodes.base}?${query.toString()}`).then(({ data, error }) => {
        setBulkRows((current) => current.map((currentRow) => {
          if (currentRow.id !== row.id || currentRow.productVariantId !== row.productVariantId) return currentRow
          return {
            ...currentRow,
            removalBarcodes: error ? [] : getRemovalBarcodeRows(data),
            removalBarcodesLoading: false,
            removalBarcodesError: error || "",
            removalBarcodesVariantId: row.productVariantId,
            removalBarcodesPage: error ? 0 : 1,
            removalBarcodesHasMore: !error && hasMoreRemovalBarcodes(data, 1),
          }
        }))
      })
    })
  }, [bulkRows])

  const loadMoreBulkRemovalBarcodes = async (row: BulkAdjustmentRow) => {
    if (!row.productVariantId || row.removalBarcodesLoading || !row.removalBarcodesHasMore) return
    const nextPage = row.removalBarcodesPage + 1
    updateBulkRow(row.id, { removalBarcodesLoading: true, removalBarcodesError: "" })
    const query = new URLSearchParams({ page: String(nextPage), itemPerPage: String(removalBarcodePageSize), productVariantId: row.productVariantId })
    const { data, error } = await apiCall<RemovalBarcodeResponse>(`${API_ROUTES.barcodes.base}?${query.toString()}`)

    setBulkRows((current) => current.map((currentRow) => {
      if (currentRow.id !== row.id || currentRow.productVariantId !== row.productVariantId) return currentRow
      if (error) return { ...currentRow, removalBarcodesLoading: false, removalBarcodesError: error }
      return {
        ...currentRow,
        removalBarcodes: mergeRemovalBarcodeRows(currentRow.removalBarcodes, getRemovalBarcodeRows(data)),
        removalBarcodesLoading: false,
        removalBarcodesError: "",
        removalBarcodesPage: nextPage,
        removalBarcodesHasMore: hasMoreRemovalBarcodes(data, nextPage),
      }
    }))
  }
  const previewCurrentQuantity = Number(selectedVariant?.availableQuantity || 0)
  const previewAdjustedQuantity = getPreviewAdjustedQuantity(previewCurrentQuantity, quantity, adjustmentType)
  const previewAdjustmentQuantity = getPreviewAdjustmentQuantity(previewCurrentQuantity, quantity, adjustmentType)
  const removalUnitCount = getRequiredRemovalUnitCount(previewCurrentQuantity, quantity, adjustmentType)
  const removalBarcodeOptions = useMemo(
    () => filterRemovalBarcodes(removalBarcodes, removalBarcodeSearch),
    [removalBarcodes, removalBarcodeSearch]
  )
  const selectedRemovalCount = selectedRemovalBarcodes.length
  const showRemovalBarcodePicker = (adjustmentType === "STOCK_OUT" || adjustmentType === "STOCK_CORRECTION") && selectedVariant?.barcodeMode === "UNIQUE" && removalUnitCount > 0

  useEffect(() => {
    if (!showRemovalBarcodePicker || !selectedVariant?.variantId) {
      setRemovalBarcodes([])
      setRemovalBarcodesError("")
      setRemovalBarcodeSearch("")
      setRemovalBarcodesPage(0)
      setRemovalBarcodesHasMore(false)
      return
    }

    let active = true
    const loadRemovalBarcodes = async () => {
      setRemovalBarcodesLoading(true)
      setRemovalBarcodesError("")
      const query = new URLSearchParams({ page: "1", itemPerPage: String(removalBarcodePageSize), productVariantId: selectedVariant.variantId })
      const { data, error } = await apiCall<RemovalBarcodeResponse>(`${API_ROUTES.barcodes.base}?${query.toString()}`)
      if (!active) return
      if (error) {
        setRemovalBarcodes([])
        setRemovalBarcodesError(error)
        setRemovalBarcodesPage(0)
        setRemovalBarcodesHasMore(false)
      } else {
        setRemovalBarcodes(getRemovalBarcodeRows(data))
        setRemovalBarcodesPage(1)
        setRemovalBarcodesHasMore(hasMoreRemovalBarcodes(data, 1))
      }
      setRemovalBarcodesLoading(false)
    }
    void loadRemovalBarcodes()
    return () => { active = false }
  }, [showRemovalBarcodePicker, selectedVariant?.variantId])

  const loadMoreRemovalBarcodes = async () => {
    if (!selectedVariant?.variantId || removalBarcodesLoading || !removalBarcodesHasMore) return
    const nextPage = removalBarcodesPage + 1
    setRemovalBarcodesLoading(true)
    setRemovalBarcodesError("")
    const query = new URLSearchParams({ page: String(nextPage), itemPerPage: String(removalBarcodePageSize), productVariantId: selectedVariant.variantId })
    const { data, error } = await apiCall<RemovalBarcodeResponse>(`${API_ROUTES.barcodes.base}?${query.toString()}`)
    if (error) {
      setRemovalBarcodesError(error)
    } else {
      setRemovalBarcodes((current) => mergeRemovalBarcodeRows(current, getRemovalBarcodeRows(data)))
      setRemovalBarcodesPage(nextPage)
      setRemovalBarcodesHasMore(hasMoreRemovalBarcodes(data, nextPage))
    }
    setRemovalBarcodesLoading(false)
  }

  useEffect(() => {
    setSelectedRemovalBarcodes((current) => current.slice(0, removalUnitCount))
    setErrors((current) => ({ ...current, removalBarcodes: "" }))
  }, [removalUnitCount])

  const saveAdjustment = async () => {
    if (!selectedProduct || !selectedVariant || !adjustmentType) return
    setIsSaving(true)

    try {
      const { error } = await apiCall(`${API_ROUTES.stockAdjustments.base}`, {
        method: "POST",
        body: JSON.stringify({
          items: [
            {
              productVariantId: selectedVariant.variantId,
              adjustmentType,
              quantity: Number(quantity),
              reason,
              ...(selectedRemovalBarcodes.length ? { barcodeValues: selectedRemovalBarcodes } : {}),
            },
          ],
        }),
      })

      if (error) throw new Error(error)

      toast({
        title: "Success",
        description: "Stock adjusted successfully",
      })
      setConfirmOpen(false)
      setSelectedRemovalBarcodes([])
      setRemovalBarcodeSearch("")
      setShowAdjustmentForm(false)
      void refetchMovements()
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to adjust stock",
        variant: "destructive",
      })
    } finally {
      setIsSaving(false)
    }
  }

  const saveBulkAdjustment = async () => {
    if (!validateBulk()) return
    setIsSaving(true)

    const lineItems = bulkRows.map((row) => {
      const variant = getBulkVariant(row)
      if (!variant || !row.adjustmentType) return null
      return {
        productVariantId: variant.variantId,
        adjustmentType: row.adjustmentType,
        quantity: Number(row.quantity),
        reason: row.reason,
        barcodeValues: row.selectedRemovalBarcodes,
      }
    }).filter(Boolean)

    try {
      const { error } = await apiCall(`${API_ROUTES.stockAdjustments.base}`, {
        method: "POST",
        body: JSON.stringify({
          items: lineItems.map((item) => ({
            productVariantId: item!.productVariantId,
            adjustmentType: item!.adjustmentType,
            quantity: item!.quantity,
            reason: item!.reason,
            ...(item!.barcodeValues.length ? { barcodeValues: item!.barcodeValues } : {}),
          })),
        }),
      })

      if (error) throw new Error(error)

      toast({
        title: "Success",
        description: "Bulk stock adjustment saved successfully",
      })
      setConfirmOpen(false)
      setShowAdjustmentForm(false)
      void refetchMovements()
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to save bulk adjustment",
        variant: "destructive",
      })
    } finally {
      setIsSaving(false)
    }
  }

  const closeAdjustmentDetails = () => {
    adjustmentViewRequestRef.current += 1
    setViewAdjustmentId(null)
    setSelectedMovement(null)
    setViewAdjustmentError("")
    setIsViewingAdjustment(false)
  }

  const viewAdjustment = async (movement: StockMovement) => {
    const requestId = ++adjustmentViewRequestRef.current
    setViewAdjustmentId(movement._id)
    setSelectedMovement(null)
    setViewAdjustmentError("")
    setIsViewingAdjustment(true)

    const { data, error } = await apiCall<StockAdjustmentDetailResponse>(`${API_ROUTES.stockAdjustments.base}/${encodeURIComponent(movement._id)}`)
    if (requestId !== adjustmentViewRequestRef.current) return

    if (error || !data?.data) {
      setViewAdjustmentError(error || "Unable to load this stock adjustment.")
      setIsViewingAdjustment(false)
      return
    }

    setSelectedMovement(stockAdjustmentToMovement(data.data))
    setIsViewingAdjustment(false)
  }

  const reviewAdjustment = async () => {
    if (!reviewRequest || !canReviewAdjustments || reviewRequest.movement.status !== "PENDING") return
    setReviewing(true)
    try {
      const { movement, action } = reviewRequest
      const { error } = await apiCall(`${API_ROUTES.stockAdjustments.base}/${encodeURIComponent(movement._id)}`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      })
      if (error) throw new Error(error)
      toast({ title: `Adjustment ${action === "APPROVE" ? "approved" : "rejected"}`, description: "The stock adjustment status was updated successfully." })
      setReviewRequest(null)
      void refetchMovements()
    } catch (error) {
      toast({ title: "Unable to update adjustment", description: error instanceof Error ? error.message : "The request could not be completed.", variant: "destructive" })
    } finally {
      setReviewing(false)
    }
  }

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Button asChild variant="ghost" size="sm" className="-ml-3">
            <Link href="/inventory">
              <ArrowLeft className="h-4 w-4" />
              Back to Inventory
            </Link>
          </Button>
          <h1 className="text-2xl font-bold tracking-tight">Stock Adjustments</h1>
        </div>
        {showAdjustmentForm ? (
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => setShowAdjustmentForm(false)}>Cancel</Button>
            <Button onClick={requestSave} disabled={isSaving}>
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {mode === "bulk" ? "Save Bulk Adjustment" : "Save Adjustment"}
            </Button>
          </div>
        ) : (
          <Button onClick={() => setShowAdjustmentForm(true)}>
            <Plus className="h-4 w-4" />
            New Adjustment
          </Button>
        )}
      </div>

      {showAdjustmentForm && (
      <Tabs value={mode} onValueChange={(value) => setMode(value as AdjustmentMode)} className="space-y-6">
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="single">Single Adjustment</TabsTrigger>
          <TabsTrigger value="bulk">Bulk Adjustment</TabsTrigger>
        </TabsList>

        <TabsContent value="single" className="mt-0 space-y-6">
          <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(340px,1fr)]">
            <Card className="rounded-xl border-slate-200 shadow-sm">
              <CardHeader>
                <CardTitle>Adjustment Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="product">Product</Label>
                  <Select
                    value={selectedProduct?._id || ""}
                    onOpenChange={handleProductDropdownOpen}
                    onValueChange={(value) => {
                      const nextProduct = products.find((product) => product._id === value) || null
                      setSelectedProduct(nextProduct)
                      setSelectedProductId(value)
                      setSelectedVariant(null)
                      setSelectedRemovalBarcodes([])
                      setErrors((current) => ({ ...current, product: "", variant: "" }))
                    }}
                  >
                    <SelectTrigger id="product" className={cn("h-10 w-full", errors.product && "border-destructive")}>
                      <SelectValue placeholder="Select a product" />
                    </SelectTrigger>
                    <SelectContent>
                      <ProductOptions
                        products={products}
                        search={productSearchInput}
                        loading={productsLoading}
                        error={productsError}
                        onSearchChange={handleProductSearchChange}
                      />
                    </SelectContent>
                  </Select>
                  {errors.product && <p className="text-xs font-medium text-destructive">{errors.product}</p>}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="variant">Variant</Label>
                  <Select
                    value={selectedVariant?.variantId || ""}
                    onValueChange={(value) => {
                      const nextVariant = selectedProduct?.variants.find((variant) => variant.variantId === value) || null
                      setSelectedVariant(nextVariant)
                      setSelectedRemovalBarcodes([])
                      setErrors((current) => ({ ...current, variant: "" }))
                    }}
                    disabled={!selectedProductId || !selectedProduct?.variants.length}
                  >
                    <SelectTrigger id="variant" className={cn("h-10 w-full", errors.variant && "border-destructive")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(selectedProduct?.variants || []).map((variant) => (
                        <SelectItem key={variant.variantId} value={variant.variantId}>
                          {formatVariantOption(variant)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.variant && <p className="text-xs font-medium text-destructive">{errors.variant}</p>}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="adjustment-type">Adjustment Type</Label>
                  <Select
                    value={adjustmentType}
                    onValueChange={(value) => {
                      setAdjustmentType(value as AdjustmentType)
                      setSelectedRemovalBarcodes([])
                      setErrors((current) => ({ ...current, adjustmentType: "" }))
                    }}
                  >
                    <SelectTrigger id="adjustment-type" className={cn("h-10 w-full", errors.adjustmentType && "border-destructive")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="STOCK_IN">Stock In</SelectItem>
                      <SelectItem value="STOCK_OUT">Stock Out</SelectItem>
                      <SelectItem value="STOCK_CORRECTION">Stock Adjustment</SelectItem>
                    </SelectContent>
                  </Select>
                  {errors.adjustmentType && <p className="text-xs font-medium text-destructive">{errors.adjustmentType}</p>}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="quantity">Quantity</Label>
                  <Input
                    id="quantity"
                    type="number"
                    min={1}
                    value={quantity}
                    onChange={(event) => {
                      setQuantity(event.target.value === "" ? "" : Number(event.target.value))
                      setSelectedRemovalBarcodes([])
                      setErrors((current) => ({ ...current, quantity: "" }))
                    }}
                    className={cn("h-10", errors.quantity && "border-destructive")}
                  />
                  {errors.quantity && <p className="text-xs font-medium text-destructive">{errors.quantity}</p>}
                </div>

                {showRemovalBarcodePicker && (
                  <div className="space-y-2">
                    <Label>Select Barcode to Remove</Label>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          className={cn("h-10 w-full justify-between", errors.removalBarcodes && "border-destructive")}
                        >
                          <span className="truncate">
                            {selectedRemovalCount
                              ? `${selectedRemovalCount} of ${removalUnitCount} selected`
                              : "Select barcode to remove"}
                          </span>
                          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-[min(540px,calc(100vw-2rem))] p-2">
                        <div className="relative mb-2">
                          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                          <Input
                            value={removalBarcodeSearch}
                            onChange={(event) => setRemovalBarcodeSearch(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key !== "Enter") return
                              event.preventDefault()
                              const nextBarcode = removalBarcodeOptions[0]
                              const value = nextBarcode ? getRemovalBarcodeValue(nextBarcode) : ""
                              if (!value || selectedRemovalBarcodes.includes(value) || selectedRemovalCount >= removalUnitCount) return
                              setSelectedRemovalBarcodes((current) => [...current, value])
                              setRemovalBarcodeSearch("")
                              setErrors((current) => ({ ...current, removalBarcodes: "" }))
                            }}
                            placeholder="Search or scan barcode"
                            className="h-9 pl-9"
                          />
                        </div>
                        <div className="mb-2 rounded-md bg-slate-50 px-3 py-2 text-xs font-medium text-muted-foreground">
                          Select exactly {removalUnitCount} barcode{removalUnitCount === 1 ? "" : "s"} for this stock reduction.
                        </div>
                        <div className="max-h-72 overflow-auto rounded-md border border-slate-200">
                          {removalBarcodesLoading ? (
                            <div className="flex h-28 items-center justify-center">
                              <Loader2 className="h-5 w-5 animate-spin text-primary" />
                            </div>
                          ) : removalBarcodesError ? (
                            <div className="p-4 text-center text-sm text-destructive">{removalBarcodesError}</div>
                          ) : removalBarcodeOptions.length ? (
                            removalBarcodeOptions.map((barcode) => {
                              const value = getRemovalBarcodeValue(barcode)
                              const checked = selectedRemovalBarcodes.includes(value)
                              const maxSelected = selectedRemovalCount >= removalUnitCount
                              return (
                                <DropdownMenuItem
                                  key={barcode.id || value}
                                  className={cn("flex cursor-pointer items-center gap-3 rounded-none py-2", checked && "bg-red-50")}
                                  disabled={!checked && maxSelected}
                                  onSelect={(event) => {
                                    event.preventDefault()
                                    setSelectedRemovalBarcodes((current) => {
                                      if (checked) return current.filter((item) => item !== value)
                                      return current.includes(value) || current.length >= removalUnitCount ? current : [...current, value]
                                    })
                                    setErrors((current) => ({ ...current, removalBarcodes: "" }))
                                  }}
                                >
                                  <Checkbox checked={checked} aria-label={`Select barcode ${value}`} />
                                  <span className="break-all font-mono text-sm font-medium text-slate-950">{value}</span>
                                </DropdownMenuItem>
                              )
                            })
                          ) : (
                            <div className="p-4 text-center text-sm text-muted-foreground">No barcodes found.</div>
                          )}
                        </div>
                        {removalBarcodesHasMore && !removalBarcodesError && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="mt-2 w-full"
                            disabled={removalBarcodesLoading}
                            onPointerDown={(event) => event.preventDefault()}
                            onClick={() => void loadMoreRemovalBarcodes()}
                          >
                            {removalBarcodesLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                            Load more
                          </Button>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                    {errors.removalBarcodes && <p className="text-xs font-medium text-destructive">{errors.removalBarcodes}</p>}
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="reason">Reason</Label>
                  <Input
                    id="reason"
                    value={reason}
                    onChange={(event) => {
                      setReason(event.target.value)
                      setErrors((current) => ({ ...current, reason: "" }))
                    }}
                    className={cn("h-10", errors.reason && "border-destructive")}
                  />
                  {errors.reason && <p className="text-xs font-medium text-destructive">{errors.reason}</p>}
                </div>
              </CardContent>
            </Card>

            <div className="space-y-6">
              <Card className="rounded-xl border-slate-200 shadow-sm xl:sticky xl:top-6">
                <CardHeader>
                  <CardTitle>Stock Preview</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
              {adjustmentType && (
                <Badge className={typeMeta[adjustmentType].className} variant="outline">
                  {typeMeta[adjustmentType].label}
                </Badge>
              )}
              <PreviewRow label="Current Quantity" value={previewCurrentQuantity} />
              <PreviewRow
                label="Adjustment"
                value={previewAdjustmentQuantity}
                valueClassName={getPreviewAdjustmentQuantityClassName(previewAdjustmentQuantity)}
                signed
              />
              <PreviewRow
                label="Updated Quantity"
                value={previewAdjustedQuantity}
              />
              <div className="rounded-xl border bg-slate-50 p-4">
                <p className="text-sm text-muted-foreground">Selected Variant</p>
                <p className="mt-1 font-semibold">{selectedVariant ? [selectedVariant.name, selectedVariant.value].filter(Boolean).join(" - ") : "Not selected"}</p>
              </div>
                </CardContent>
              </Card>
            </div>
          </div>

        </TabsContent>

        <TabsContent value="bulk" className="mt-0 space-y-6">

          <Card className="rounded-xl border-slate-200 shadow-sm">
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <CardTitle>Bulk Adjustment Line Items</CardTitle>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button onClick={addBulkRow}>
                    <Plus className="h-4 w-4" />
                    Add Product
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="overflow-x-auto rounded-xl border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="min-w-[240px]">Product Search</TableHead>
                      <TableHead className="min-w-[220px]">Variant</TableHead>
                      <TableHead className="min-w-[170px]">Adjustment Type</TableHead>
                      <TableHead className="min-w-[120px]">Quantity</TableHead>
                      <TableHead className="min-w-[240px]">Barcode to Remove</TableHead>
                      <TableHead className="min-w-[180px]">Reason</TableHead>
                      {bulkRows.length > 1 && <TableHead className="text-center">Remove Row</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {bulkRows.map((row) => {
                      const variant = getBulkVariant(row)
                      return (
                        <TableRow key={row.id}>
                          <TableCell className="align-top">
                            <Select value={row.productId} onValueChange={(value) => selectBulkProduct(row.id, value)} onOpenChange={handleProductDropdownOpen}>
                              <SelectTrigger className={bulkErrors[`${row.id}.productId`] ? "border-destructive" : ""}>
                                <SelectValue placeholder="Select a product" />
                              </SelectTrigger>
                              <SelectContent>
                                <ProductOptions
                                  products={products}
                                  search={productSearchInput}
                                  loading={productsLoading}
                                  error={productsError}
                                  onSearchChange={handleProductSearchChange}
                                />
                              </SelectContent>
                            </Select>
                            {bulkErrors[`${row.id}.productId`] && (
                              <p className="mt-1 text-xs font-medium text-destructive">{bulkErrors[`${row.id}.productId`]}</p>
                            )}
                          </TableCell>
                          <TableCell className="align-top">
                            <Select
                              value={row.productVariantId}
                              onValueChange={(value) => selectBulkVariant(row.id, value)}
                              disabled={!row.productId || row.variantsLoading || !row.variants.length}
                            >
                              <SelectTrigger className={bulkErrors[`${row.id}.productVariantId`] || row.variantsError ? "border-destructive" : ""}>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {row.variants.map((variantItem, index) => (
                                  <SelectItem
                                    key={variantItem.variantId || `variant-${index}`}
                                    value={variantItem.variantId}
                                  >
                                    {formatVariantOption(variantItem)}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {(bulkErrors[`${row.id}.productVariantId`] || row.variantsError) && (
                              <p className="mt-1 text-xs font-medium text-destructive">
                                {bulkErrors[`${row.id}.productVariantId`] || row.variantsError}
                              </p>
                            )}
                          </TableCell>
                          <TableCell className="align-top">
                            <Select
                              value={row.adjustmentType}
                              onValueChange={(value) => updateBulkRow(row.id, {
                                adjustmentType: value as AdjustmentType,
                                selectedRemovalBarcodes: [],
                                removalBarcodeSearch: "",
                              })}
                            >
                              <SelectTrigger className={bulkErrors[`${row.id}.adjustmentType`] ? "border-destructive" : ""}>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="STOCK_IN">Stock In</SelectItem>
                                <SelectItem value="STOCK_OUT">Stock Out</SelectItem>
                                <SelectItem value="STOCK_CORRECTION">Stock Adjustment</SelectItem>
                              </SelectContent>
                            </Select>
                            {bulkErrors[`${row.id}.adjustmentType`] && (
                              <p className="mt-1 text-xs font-medium text-destructive">{bulkErrors[`${row.id}.adjustmentType`]}</p>
                            )}
                          </TableCell>
                          <TableCell className="align-top">
                            <Input
                              type="number"
                              min={1}
                              value={row.quantity}
                              onChange={(event) => {
                                const nextQuantity = event.target.value === "" ? "" : Number(event.target.value)
                                const nextRequiredCount = getBulkRequiredRemovalUnitCount({ ...row, quantity: nextQuantity })
                                updateBulkRow(row.id, {
                                  quantity: nextQuantity,
                                  selectedRemovalBarcodes: row.selectedRemovalBarcodes.slice(0, nextRequiredCount),
                                })
                              }}
                              className={bulkErrors[`${row.id}.quantity`] ? "border-destructive" : ""}
                            />
                            {bulkErrors[`${row.id}.quantity`] && (
                              <p className="mt-1 text-xs font-medium text-destructive">{bulkErrors[`${row.id}.quantity`]}</p>
                            )}
                          </TableCell>
                          <TableCell className="align-top">
                            <BulkRemovalBarcodeDropdown
                              row={row}
                              error={bulkErrors[`${row.id}.removalBarcodes`]}
                              onPatch={(patch) => updateBulkRow(row.id, patch)}
                              onLoadMore={() => void loadMoreBulkRemovalBarcodes(row)}
                            />
                          </TableCell>
                          <TableCell className="align-top">
                            <Input
                              value={row.reason}
                              onChange={(event) => updateBulkRow(row.id, { reason: event.target.value })}
                              className={bulkErrors[`${row.id}.reason`] ? "border-destructive" : ""}
                            />
                            {bulkErrors[`${row.id}.reason`] && (
                              <p className="mt-1 text-xs font-medium text-destructive">{bulkErrors[`${row.id}.reason`]}</p>
                            )}
                          </TableCell>
                          {bulkRows.length > 1 && (
                            <TableCell className="text-center align-top">
                              <Button variant="ghost" size="icon" onClick={() => removeBulkRow(row.id)} aria-label="Remove row">
                                <X className="h-4 w-4" />
                              </Button>
                            </TableCell>
                          )}
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      )}

      {!showAdjustmentForm && (
      <Card className="rounded-xl border-slate-200 shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <CardTitle>Recent Adjustments</CardTitle>
          <Select
            value={recentStatus}
            onValueChange={(value) => {
              setRecentStatus(value as StockAdjustmentStatus | "ALL")
              setRecentPage(1)
            }}
          >
            <SelectTrigger className="w-40" aria-label="Filter adjustments by status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All statuses</SelectItem>
              <SelectItem value="PENDING">Pending</SelectItem>
              <SelectItem value="APPROVED">Approved</SelectItem>
              <SelectItem value="REJECTED">Rejected</SelectItem>
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent>
          {movementsLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : movementsError ? (
            <div className="py-8 text-center text-sm text-destructive">{movementsError}</div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>Adjustment Type</TableHead>
                    <TableHead>Quantity</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Requested By</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentAdjustments.length > 0 ? (
                    recentAdjustments.map((movement) => (
                      <TableRow key={movement._id}>
                        <TableCell className="whitespace-nowrap">{formatDate(movement.date || movement.createdAt)}</TableCell>
                        <TableCell>{movement.productName}</TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              movement.type === "in" ? "default" : movement.type === "out" ? "destructive" : "secondary"
                            }
                          >
                            {movement.type === "in" ? "Stock In" : movement.type === "out" ? "Stock Out" : "Stock Adjustment"}
                          </Badge>
                        </TableCell>
                        <TableCell>{movement.quantity}</TableCell>
                        <TableCell>
                          <Badge variant={movement.status === "APPROVED" ? "default" : movement.status === "REJECTED" ? "destructive" : "secondary"}>
                            {movement.status || "PENDING"}
                          </Badge>
                        </TableCell>
                        <TableCell>{movement.user}</TableCell>
                        <TableCell className="min-w-48 text-muted-foreground">{movement.reason || "N/A"}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => viewAdjustment(movement)}
                              aria-label={`View adjustment for ${movement.productName}`}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            {canReviewAdjustments && movement.status === "PENDING" && (
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="outline" size="sm" className="h-8 gap-1.5">
                                    Review
                                    <ChevronDown className="h-3.5 w-3.5" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="min-w-36">
                                  <DropdownMenuItem
                                    className="text-emerald-700 focus:bg-emerald-50 focus:text-emerald-800"
                                    onSelect={() => setReviewRequest({ movement, action: "APPROVE" })}
                                  >
                                    <Check className="h-4 w-4" />
                                    Accept
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    className="text-red-700 focus:bg-red-50 focus:text-red-800"
                                    onSelect={() => setReviewRequest({ movement, action: "REJECT" })}
                                  >
                                    <X className="h-4 w-4" />
                                    Reject
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                        No recent adjustments found.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
            </Table>
            {recentTotalItems > 0 && (
              <TablePagination page={recentPage} totalItems={recentTotalItems} pageSize={recentPageSize} onPageChange={setRecentPage} onPageSizeChange={setRecentPageSize} itemLabel="adjustments" />
            )}
          </div>
        )}
        </CardContent>
      </Card>
      )}

      <AlertDialog open={Boolean(reviewRequest)} onOpenChange={(open) => { if (!open && !reviewing) setReviewRequest(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{reviewRequest?.action === "APPROVE" ? "Accept stock adjustment?" : "Reject stock adjustment?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {reviewRequest?.action === "APPROVE"
                ? "Accepting this request will apply its stock changes. It cannot be reviewed or adjusted again afterward."
                : "Rejecting this request will close it without applying the stock changes. It cannot be reviewed or adjusted again afterward."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={reviewing}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={reviewing}
              onClick={(event) => { event.preventDefault(); void reviewAdjustment() }}
              className={reviewRequest?.action === "REJECT" ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : ""}
            >
              {reviewing && <Loader2 className="h-4 w-4 animate-spin" />}
              {reviewRequest?.action === "APPROVE" ? "Accept" : "Reject"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmMode === "bulk" ? "Are you sure you want to save this bulk adjustment?" : "Are you sure you want to adjust stock?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmMode === "bulk"
                ? `This will create one adjustment batch with ${bulkSummary.totalProducts} product line items.`
                : `This will submit a ${typeMeta[adjustmentType || "STOCK_CORRECTION"].label.toLowerCase()} of ${quantity} for ${selectedProduct?.name || "the selected product"}.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSaving}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmMode === "bulk" ? saveBulkAdjustment : saveAdjustment} disabled={isSaving}>
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {confirmMode === "bulk" ? "Confirm Bulk Adjustment" : "Confirm Adjustment"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={Boolean(viewAdjustmentId)} onOpenChange={(open) => !open && closeAdjustmentDetails()}>
        <DialogContent className="flex max-h-[92vh] max-w-[min(94vw,900px)] flex-col gap-0 overflow-hidden rounded-xl border-slate-200 p-0 shadow-2xl">
          {isViewingAdjustment ? (
            <div className="flex min-h-72 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
          ) : viewAdjustmentError ? (
            <div className="p-8 text-center"><p className="text-sm text-destructive">{viewAdjustmentError}</p><Button className="mt-4" variant="outline" onClick={closeAdjustmentDetails}>Close</Button></div>
          ) : selectedMovement ? <StockMovementDetails movement={selectedMovement} onClose={closeAdjustmentDetails} /> : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function SummaryCard({ title, value, className }: { title: string; value: number; className?: string }) {
  return (
    <Card className="rounded-xl border-slate-200 shadow-sm">
      <CardContent className="p-4">
        <p className="text-sm text-muted-foreground">{title}</p>
        <p className={cn("mt-2 text-2xl font-bold", className)}>{value.toLocaleString("en-IN")}</p>
      </CardContent>
    </Card>
  )
}

function BulkRemovalBarcodeDropdown({
  row,
  error,
  onPatch,
  onLoadMore,
}: {
  row: BulkAdjustmentRow
  error?: string
  onPatch: (patch: Partial<BulkAdjustmentRow>) => void
  onLoadMore: () => void
}) {
  if (!shouldShowBulkRemovalBarcodePicker(row)) {
    return <span className="block pt-2 text-sm text-muted-foreground">N/A</span>
  }

  const requiredCount = getBulkRequiredRemovalUnitCount(row)
  const selectedCount = row.selectedRemovalBarcodes.length
  const options = filterRemovalBarcodes(row.removalBarcodes, row.removalBarcodeSearch)

  const selectBarcode = (value: string) => {
    if (!value || row.selectedRemovalBarcodes.includes(value) || selectedCount >= requiredCount) return
    onPatch({
      selectedRemovalBarcodes: [...row.selectedRemovalBarcodes, value],
      removalBarcodeSearch: "",
    })
  }

  const toggleBarcode = (value: string, checked: boolean) => {
    onPatch({
      selectedRemovalBarcodes: checked
        ? row.selectedRemovalBarcodes.filter((item) => item !== value)
        : row.selectedRemovalBarcodes.includes(value) || selectedCount >= requiredCount
          ? row.selectedRemovalBarcodes
          : [...row.selectedRemovalBarcodes, value],
    })
  }

  return (
    <div className="space-y-1.5">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className={cn("h-10 w-full justify-between", error && "border-destructive")}
          >
            <span className="truncate">
              {selectedCount ? `${selectedCount} of ${requiredCount} selected` : "Select barcode to remove"}
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-[min(520px,calc(100vw-2rem))] p-2">
          <div className="relative mb-2">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={row.removalBarcodeSearch}
              onChange={(event) => onPatch({ removalBarcodeSearch: event.target.value })}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return
                event.preventDefault()
                const nextBarcode = options[0]
                selectBarcode(nextBarcode ? getRemovalBarcodeValue(nextBarcode) : "")
              }}
              placeholder="Search or scan barcode"
              className="h-9 pl-9"
            />
          </div>
          <div className="mb-2 rounded-md bg-slate-50 px-3 py-2 text-xs font-medium text-muted-foreground">
            Select exactly {requiredCount} barcode{requiredCount === 1 ? "" : "s"} for this stock reduction.
          </div>
          <div className="max-h-72 overflow-auto rounded-md border border-slate-200">
            {row.removalBarcodesLoading ? (
              <div className="flex h-28 items-center justify-center">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
              </div>
            ) : row.removalBarcodesError ? (
              <div className="p-4 text-center text-sm text-destructive">{row.removalBarcodesError}</div>
            ) : options.length ? (
              options.map((barcode) => {
                const value = getRemovalBarcodeValue(barcode)
                const checked = row.selectedRemovalBarcodes.includes(value)
                const maxSelected = selectedCount >= requiredCount
                return (
                  <DropdownMenuItem
                    key={barcode.id || value}
                    className={cn("flex cursor-pointer items-center gap-3 rounded-none py-2", checked && "bg-red-50")}
                    disabled={!checked && maxSelected}
                    onSelect={(event) => {
                      event.preventDefault()
                      toggleBarcode(value, checked)
                    }}
                  >
                    <Checkbox checked={checked} aria-label={`Select barcode ${value}`} />
                    <span className="break-all font-mono text-sm font-medium text-slate-950">{value}</span>
                  </DropdownMenuItem>
                )
              })
            ) : (
              <div className="p-4 text-center text-sm text-muted-foreground">No barcodes found.</div>
            )}
          </div>
          {row.removalBarcodesHasMore && !row.removalBarcodesError && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-2 w-full"
              disabled={row.removalBarcodesLoading}
              onPointerDown={(event) => event.preventDefault()}
              onClick={onLoadMore}
            >
              {row.removalBarcodesLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Load more
            </Button>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {error && <p className="text-xs font-medium text-destructive">{error}</p>}
    </div>
  )
}

function ProductOptions({
  products,
  search,
  loading,
  error,
  onSearchChange,
}: {
  products: InventoryItem[]
  search: string
  loading: boolean
  error: string
  onSearchChange: (value: string) => void
}) {
  return (
    <>
      <div className="sticky top-0 z-10 bg-popover p-2">
        <Input
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          onPointerDown={(event) => event.stopPropagation()}
          onKeyDown={(event) => {
            event.stopPropagation()
            if (event.key === "Enter") event.preventDefault()
          }}
          placeholder="Search products"
          className="h-8"
        />
      </div>
      {loading ? (
        <div className="flex h-20 items-center justify-center">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
        </div>
      ) : error ? (
        <p className="px-3 py-2 text-sm text-destructive">{error}</p>
      ) : products.length ? (
        products.map((product) => (
          <SelectItem key={product._id} value={product._id}>
            {product.name}
          </SelectItem>
        ))
      ) : (
        <p className="px-3 py-2 text-sm text-muted-foreground">No products found.</p>
      )}
    </>
  )
}

function stockAdjustmentToMovement(adjustment: StockAdjustmentApiRecord): StockMovement {
  const item = adjustment.items?.[0]
  const itemCount = adjustment.items?.length || 0
  const productName = item?.productVariant?.product?.name || item?.productVariant?.name || "Unknown product"
  const variant = item?.productVariant?.value || item?.productVariant?.name

  return {
    _id: adjustment.id,
    productName: `${productName}${variant && variant !== productName ? ` (${variant})` : ""}${itemCount > 1 ? ` +${itemCount - 1} more` : ""}`,
    variantName: formatStockAdjustmentVariant(item),
    sku: item?.productVariant?.sku || "",
    type: item?.adjustmentType === "STOCK_IN" ? "in" : item?.adjustmentType === "STOCK_OUT" ? "out" : "adjustment",
    quantity: (adjustment.items || []).reduce((sum, current) => sum + Number(current.quantity || 0), 0),
    user: adjustment.requestedBy?.fullName || adjustment.requestedBy?.email || "N/A",
    date: adjustment.createdAt || "",
    createdAt: adjustment.createdAt || "",
    updatedAt: adjustment.updatedAt,
    reason: item?.reason || "",
    barcode: item?.barcodeValues?.[0] || item?.barcode || item?.barcodeNumber || item?.productVariant?.barcode,
    currentStock: item?.previousQuantity,
    newStock: item?.resultingQuantity,
    status: adjustment.status,
    itemCount,
    items: adjustment.items || [],
    approvedBy: adjustment.approvedBy?.fullName || adjustment.approvedBy?.email,
    rejectedBy: adjustment.rejectedBy?.fullName || adjustment.rejectedBy?.email,
    approvedAt: adjustment.approvedAt,
    rejectedAt: adjustment.rejectedAt,
  }
}

function StockMovementDetails({ movement, onClose }: { movement: StockMovement; onClose: () => void }) {
  const items = movement.items?.length ? movement.items : [createMovementFallbackItem(movement)]
  const primaryItem = items[0]
  const type = primaryItem.adjustmentType || getAdjustmentTypeFromMovement(movement)
  const effect = getInventoryEffect(primaryItem, type)
  const barcodeGroups = getMovementDialogBarcodeGroups(movement)
  const stockChange = getStockChange(primaryItem, movement)
  const quantityDifference = getQuantityDifference(primaryItem, movement)
  const reviewer = movement.status === "APPROVED" ? movement.approvedBy : movement.status === "REJECTED" ? movement.rejectedBy : undefined
  const reviewedAt = movement.status === "APPROVED" ? movement.approvedAt : movement.status === "REJECTED" ? movement.rejectedAt : undefined

  return (
    <>
      <div className="overflow-y-auto px-6 pb-6 pt-6 sm:px-8">
        <DialogHeader className="pr-8 text-left">
          <DialogTitle className="text-2xl font-bold text-slate-950">Stock Movement Details</DialogTitle>
          <DialogDescription className="mt-1 text-base font-medium text-slate-950">
            {movement.variantName || formatAdjustmentItemName(primaryItem)} <span className="px-1">-</span> {formatDate(movement.date || movement.createdAt)}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-5 grid gap-4 md:grid-cols-[1fr_1.32fr]">
          <MovementSummaryTile label="Adjustment Type" value={getAdjustmentDirectionLabel(effect, type)} />
          <InventoryEffectTile effect={effect} />
        </div>

        <div className="mt-5 overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="grid sm:grid-cols-2 xl:grid-cols-4">
            <MovementMetric label="Quantity" value={formatQuantity(quantityDifference)} valueClassName={quantityDifference > 0 ? "text-emerald-700" : quantityDifference < 0 ? "text-red-700" : ""} />
            <MovementMetric
              label="Stock Change"
              value={stockChange ? `${stockChange.before.toLocaleString("en-IN")} -> ${stockChange.after.toLocaleString("en-IN")}` : "N/A"}
              richValue={stockChange ? <StockChangeValue before={stockChange.before} after={stockChange.after} effect={effect} /> : undefined}
            />
            <MovementMetric label="Requested By" value={movement.user || "N/A"} />
            <MovementMetric label="Status" value={movement.status || "PENDING"} valueClassName={movement.status === "APPROVED" ? "text-emerald-700" : movement.status === "REJECTED" ? "text-red-700" : "text-amber-700"} />
          </div>
          <div className="border-t border-slate-200 p-4">
            <p className="text-xs font-semibold uppercase text-slate-500">Reason</p>
            <p className="mt-2 break-words text-base font-medium text-slate-950">{primaryItem.reason || movement.reason || movement.remarks || "N/A"}</p>
            {reviewer && <p className="mt-3 text-sm text-muted-foreground">{movement.status === "APPROVED" ? "Approved" : "Rejected"} by {reviewer}{reviewedAt ? ` on ${formatDate(reviewedAt)}` : ""}.</p>}
          </div>
        </div>

        <section className="mt-6 rounded-lg border border-slate-200 bg-white p-4">
          <div className="mb-4 flex min-w-0 items-center gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-700">
                <BarChart3 className="h-4 w-4" />
              </span>
              <h3 className="truncate text-xl font-bold text-slate-950">Barcode Details</h3>
            </div>
          </div>
          <BarcodeDetailsList groups={barcodeGroups} />
        </section>
        {items.length > 1 && <section className="mt-6"><h3 className="mb-3 text-xl font-bold text-slate-950">Adjustment Items</h3><StockMovementPanels movement={movement} /></section>}
      </div>
      <div className="flex justify-end border-t border-slate-200 bg-white px-6 py-4 sm:px-8">
        <Button variant="outline" className="h-11 min-w-24 rounded-lg border-slate-300 font-semibold" onClick={onClose}>
          Close
        </Button>
      </div>
    </>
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
    <p className="mt-3 flex flex-wrap items-center gap-3 text-lg font-bold text-slate-950">
      <span>{before.toLocaleString("en-IN")}</span>
      <span className="text-slate-500">→</span>
      <span className={cn(effect === "in" ? "text-emerald-700" : effect === "out" ? "text-red-700" : "text-slate-950")}>{after.toLocaleString("en-IN")}</span>
    </p>
  )
}

type InventoryEffect = "in" | "out" | "neutral"
type BarcodeDialogGroup = { key: string; label: string; barcodeMode?: string; barcodes: string[] }

function BarcodeDetailsList({ groups }: { groups: BarcodeDialogGroup[] }) {
  if (!groups.length) return <p className="text-sm text-muted-foreground">No barcodes found.</p>
  return (
    <div className="space-y-3">
      {groups.map((group) => (
        <div key={group.key} className="rounded-lg border border-violet-200 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <p className="truncate text-sm font-bold text-slate-950">{group.label}</p>
              {group.barcodeMode && (
                <Badge variant="outline" className="border-violet-200 bg-violet-50 text-violet-700">
                  {group.barcodeMode}
                </Badge>
              )}
            </div>
            <span className="shrink-0 text-xs font-medium text-violet-700">
              {group.barcodes.length} barcode{group.barcodes.length === 1 ? "" : "s"}
            </span>
          </div>
          <p className="mt-2 font-mono text-sm font-medium text-slate-950">
            {group.barcodes.map((barcode, index) => (
              <span key={`${barcode}-${index}`} className="inline-block">
                {barcode}
                {index < group.barcodes.length - 1 ? ", " : ""}
              </span>
            ))}
          </p>
        </div>
      ))}
    </div>
  )
}

function StockMovementPanels({ movement }: { movement: StockMovement }) {
  const items = movement.items?.length ? movement.items : [createMovementFallbackItem(movement)]

  return (
    <div className="space-y-3">
      {items.map((item, index) => {
        const type = item.adjustmentType || getAdjustmentTypeFromMovement(movement)
        const meta = typeMeta[type]
        const barcodes = getAdjustmentItemBarcodes(item, type)

        return (
          <div key={item.id || item.productVariantId || index} className={cn("rounded-lg border p-4", meta.className)}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase">{meta.label}</p>
                <p className="mt-1 text-2xl font-semibold">{Number(item.quantity || 0).toLocaleString("en-IN")}</p>
              </div>
              <div className="flex flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-2">
                {item.productVariant?.barcodeMode && (
                  <Badge variant="outline" className="border-current bg-white/60">
                    {item.productVariant.barcodeMode}
                  </Badge>
                )}
                <Badge variant="outline" className="border-current bg-white/60">
                  {barcodes.length} barcode{barcodes.length === 1 ? "" : "s"}
                </Badge>
              </div>
            </div>
            {items.length > 1 && (
              <p className="mt-2 text-sm font-medium">
                {formatAdjustmentItemName(item)}
              </p>
            )}
            <div className="mt-4 rounded-md border bg-white/75 px-3 py-2">
              {barcodes.length ? (
                <p className="font-mono text-xs font-semibold text-slate-950">
                  {barcodes.map((barcode, index) => (
                    <span key={`${barcode}-${index}`} className="inline-block">
                      {barcode}
                      {index < barcodes.length - 1 ? ", " : ""}
                    </span>
                  ))}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">No barcodes found.</p>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function createMovementFallbackItem(movement: StockMovement): StockAdjustmentItem {
  return {
    adjustmentType: getAdjustmentTypeFromMovement(movement),
    quantity: movement.quantity,
    reason: movement.reason,
    previousQuantity: movement.currentStock,
    resultingQuantity: movement.newStock,
    barcode: movement.barcode,
    productVariant: {
      sku: movement.sku,
      product: { name: movement.productName },
    },
  }
}

function getAdjustmentTypeFromMovement(movement: StockMovement): AdjustmentType {
  if (movement.type === "in") return "STOCK_IN"
  if (movement.type === "out") return "STOCK_OUT"
  return "STOCK_CORRECTION"
}

function getAdjustmentItemBarcodes(item: StockAdjustmentItem, type: AdjustmentType) {
  const directional = type === "STOCK_IN"
    ? [...normalizeBarcodes(item.stockInBarcodes), ...normalizeBarcodes(item.inBarcodes)]
    : type === "STOCK_OUT"
      ? [...normalizeBarcodes(item.stockOutBarcodes), ...normalizeBarcodes(item.outBarcodes)]
      : []
  const fallback = normalizeBarcodes([...(item.barcodeValues || []), ...(item.barcodes || []), ...(item.barcodeNumbers || []), item.barcodeNumber, item.barcode, item.productVariant?.barcode])
  const variantBarcodes = (item.productVariant?.barcodes || []).map((entry) => entry?.barcode || "").filter(Boolean)
  return Array.from(new Set([...directional, ...fallback, ...variantBarcodes].filter(Boolean)))
}

function getMovementDialogBarcodeGroups(movement: StockMovement): BarcodeDialogGroup[] {
  const items = movement.items?.length ? movement.items : [createMovementFallbackItem(movement)]
  return items
    .map((item) => {
      const type = item.adjustmentType || getAdjustmentTypeFromMovement(movement)
      const barcodes = Array.from(new Set(getAdjustmentItemBarcodes(item, type).filter(Boolean)))
      return {
        key: item.id || item.productVariantId || item.productVariant?.sku || "item",
        label: formatAdjustmentItemName(item),
        barcodeMode: item.productVariant?.barcodeMode,
        barcodes,
      }
    })
    .filter((group) => group.barcodes.length > 0)
}

function getInventoryEffect(item: StockAdjustmentItem, type: AdjustmentType): InventoryEffect {
  const previous = toFiniteNumber(item.previousQuantity)
  const resulting = toFiniteNumber(item.resultingQuantity)
  if (previous !== null && resulting !== null) {
    if (resulting > previous) return "in"
    if (resulting < previous) return "out"
  }
  if (type === "STOCK_IN") return "in"
  if (type === "STOCK_OUT") return "out"
  return "neutral"
}

function getAdjustmentDirectionLabel(effect: InventoryEffect, type: AdjustmentType) {
  if (effect === "in") return "Plus"
  if (effect === "out") return "Minus"
  return type === "STOCK_CORRECTION" ? "Correction" : "No Change"
}

function getQuantityDifference(item: StockAdjustmentItem, movement: StockMovement) {
  const previousQuantity = toFiniteNumber(item.previousQuantity ?? movement.currentStock)
  const resultingQuantity = toFiniteNumber(item.resultingQuantity ?? movement.newStock)
  if (previousQuantity !== null && resultingQuantity !== null) return resultingQuantity - previousQuantity
  return Number(item.quantity ?? movement.quantity ?? 0)
}

function formatQuantity(value: number) {
  return Number(value || 0).toLocaleString("en-IN")
}

function getStockChange(item: StockAdjustmentItem, movement: StockMovement) {
  const before = toFiniteNumber(item.previousQuantity ?? movement.currentStock)
  const after = toFiniteNumber(item.resultingQuantity ?? movement.newStock)
  return before === null || after === null ? null : { before, after }
}

function toFiniteNumber(value: unknown) {
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

function normalizeBarcodes(values?: Array<BarcodeValue | string | null | undefined>) {
  return (values || [])
    .map((value) => typeof value === "string" ? value : value?.value || value?.barcode || value?.barcodeNumber || "")
    .filter(Boolean)
}

function formatAdjustmentItemName(item: StockAdjustmentItem) {
  const productName = item.productVariant?.product?.name
  const variantName = [item.productVariant?.name, item.productVariant?.value].filter(Boolean).join(" - ")
  return [productName, variantName || item.productVariant?.sku].filter(Boolean).join(" / ") || "N/A"
}

function formatStockAdjustmentVariant(item?: StockAdjustmentItem) {
  if (!item) return "N/A"
  const productName = item.productVariant?.product?.name
  const parts = [item.productVariant?.name, item.productVariant?.value]
    .filter((part): part is string => Boolean(part && part !== productName))
  return parts.join(" - ") || item.productVariant?.sku || "N/A"
}

function formatVariantOption(variant: InventoryVariant) {
  const variantName = [variant.name, variant.value].filter(Boolean).join(" - ") || "Unnamed variant"
  const barcode = variant.barcode || variant.barcodes?.[0]
  return barcode ? `${variantName} · ${barcode}` : variantName
}

function getPreviewAdjustedQuantity(currentQuantity: number, adjustmentQuantity: number | "", adjustmentType: AdjustmentType | "") {
  const quantity = Number(adjustmentQuantity || 0)
  if (adjustmentType === "STOCK_IN") return currentQuantity + quantity
  if (adjustmentType === "STOCK_OUT") return currentQuantity - quantity
  if (adjustmentType === "STOCK_CORRECTION") return quantity
  return currentQuantity
}

function getPreviewAdjustmentQuantity(currentQuantity: number, adjustmentQuantity: number | "", adjustmentType: AdjustmentType | "") {
  const quantity = Number(adjustmentQuantity || 0)
  if (adjustmentType === "STOCK_OUT") return -Math.abs(quantity)
  if (adjustmentType === "STOCK_IN") return Math.abs(quantity)
  if (adjustmentType === "STOCK_CORRECTION") return quantity - currentQuantity
  return quantity
}

function getPreviewAdjustmentQuantityClassName(adjustmentQuantity: number) {
  if (adjustmentQuantity > 0) return "text-emerald-700"
  if (adjustmentQuantity < 0) return "text-red-700"
  return undefined
}

function getRequiredRemovalUnitCount(currentQuantity: number, adjustmentQuantity: number | "", adjustmentType: AdjustmentType | "") {
  const quantity = Number(adjustmentQuantity || 0)
  if (adjustmentType === "STOCK_OUT") return Math.max(0, Math.abs(quantity))
  if (adjustmentType === "STOCK_CORRECTION") return Math.max(0, currentQuantity - quantity)
  return 0
}

function getBulkRequiredRemovalUnitCount(row: BulkAdjustmentRow) {
  return getRequiredRemovalUnitCount(row.currentQuantity, row.quantity, row.adjustmentType)
}

function shouldShowBulkRemovalBarcodePicker(row: BulkAdjustmentRow) {
  return (row.adjustmentType === "STOCK_OUT" || row.adjustmentType === "STOCK_CORRECTION") && row.barcodeMode === "UNIQUE" && getBulkRequiredRemovalUnitCount(row) > 0
}

function getRemovalBarcodeRows(response: RemovalBarcodeResponse | null) {
  const nested = response?.data && !Array.isArray(response.data) ? response.data : undefined
  const rows = Array.isArray(response?.barcodes)
    ? response.barcodes
    : Array.isArray(nested?.barcodes)
      ? nested.barcodes
      : Array.isArray(response?.data)
        ? response.data
        : []
  const seen = new Set<string>()
  return rows.filter((row) => {
    const value = getRemovalBarcodeValue(row)
    if (!value || seen.has(value)) return false
    seen.add(value)
    return true
  })
}

function getRemovalBarcodeValue(row: RemovalBarcodeRecord) {
  return row.value || row.barcode || row.barcodeNumber || ""
}

function filterRemovalBarcodes(rows: RemovalBarcodeRecord[], search: string) {
  const query = search.trim().toLowerCase()
  if (!query) return rows
  return rows.filter((row) => getRemovalBarcodeValue(row).toLowerCase().includes(query))
}

function mergeRemovalBarcodeRows(current: RemovalBarcodeRecord[], next: RemovalBarcodeRecord[]) {
  const seen = new Set(current.map(getRemovalBarcodeValue))
  return [...current, ...next.filter((row) => {
    const value = getRemovalBarcodeValue(row)
    if (!value || seen.has(value)) return false
    seen.add(value)
    return true
  })]
}

function hasMoreRemovalBarcodes(response: RemovalBarcodeResponse | null, page: number) {
  const nested = response?.data && !Array.isArray(response.data) ? response.data : undefined
  const total = Number(response?.total ?? response?.pagination?.total ?? nested?.pagination?.total)
  if (Number.isFinite(total) && total >= 0) return page * removalBarcodePageSize < total
  return getRemovalBarcodeRows(response).length >= removalBarcodePageSize
}

function PreviewRow({
  label,
  value,
  valueClassName,
  signed = false,
}: {
  label: string
  value: number
  valueClassName?: string
  signed?: boolean
}) {
  const displayValue = signed && value > 0 ? `+${value}` : String(value)

  return (
    <div className="flex items-center justify-between rounded-xl border p-3">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className={cn("text-lg font-semibold", valueClassName)}>{displayValue}</span>
    </div>
  )
}
