"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import {
  Check,
  ChevronDown,
  Loader2,
  PackageSearch,
  Pencil,
  Plus,
  Printer,
  ScanBarcode,
  Trash2,
  X,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useToast } from "@/hooks/use-toast"
import { apiCall } from "@/hooks/use-api"
import { API_ROUTES } from "@/lib/api-routes"
import {
  normalizeBarcodeSearchResponse,
  parseBarcodePrintQuantity,
  type BarcodeSearchResult,
} from "@/lib/barcode-entry"
import { cn } from "@/lib/utils"
import {
  BARCODE_ROLL_WIDTH_IN,
  BARCODE_COLUMN_GAP_IN,
  BARCODE_ROLL_LEFT_MARGIN_IN,
  BARCODE_STICKER_HEIGHT_IN,
  BARCODE_STICKER_WIDTH_IN,
  BARCODE_STICKERS_PER_ROW,
  createBarcodeLabelSvg,
  isPrintableBarcodeValue,
} from "@/lib/barcode-label"

type BarcodeMode = "SHARED" | "UNIQUE"
type EntryMode = "SKU" | "BARCODE"

type VariantOption = {
  productVariantId: string
  productId: string
  productName: string
  variantName: string
  sku: string
  barcodeMode: BarcodeMode
  sharedBarcodeValue: string
  availableQuantity: number
  price: number
  productDetails: string
}

type BarcodeRecord = { id: string; value: string; status: string }
type SelectedBarcode = BarcodeRecord & { quantity: number }

type QueueRow = {
  id: string
  productVariantId: string
  productName: string
  variantName: string
  sku: string
  barcodeMode: BarcodeMode
  /** SHARED rows only: the single barcode repeated `quantity` times. */
  sharedBarcodeValue: string
  /** UNIQUE rows only: selected records, in the order the user picked them. */
  barcodes: SelectedBarcode[]
  quantity: number
  price: number
  /** Label fallback when the variant has no name of its own. */
  productDetails: string
}

type PrintLabel = {
  key: string
  value: string
  productName: string
  variantName: string
  sku: string
  price: number
  productDetails: string
}

const VARIANT_SEARCH_LIMIT = 10
const BARCODE_PAGE_SIZE = 20
const SEARCH_DEBOUNCE_MS = 400

/**
 * Barcode statuses that must never be offered for printing. Anything outside
 * this deny-list (including records with no status) is treated as printable so
 * the page keeps working if the backend introduces new lifecycle states.
 */
const NON_PRINTABLE_BARCODE_STATUSES = new Set([
  "SOLD",
  "RESERVED",
  "RETURNED",
  "DAMAGED",
  "DELETED",
  "INACTIVE",
  "CANCELLED",
  "EXPIRED",
  "VOID",
])

/** Identity of a rendered label, so identical stickers reuse one SVG. */
const labelCacheKey = (label: PrintLabel) =>
  [
    label.value,
    label.productName,
    label.variantName,
    label.productDetails,
    label.sku,
    label.price,
  ].join("|")

const createRowId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `row-${Date.now()}-${Math.random().toString(16).slice(2)}`

const collapseSpace = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim()

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(value)



const toNumber = (value: unknown) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

const normalizeBarcodeMode = (value: unknown): BarcodeMode =>
  collapseSpace(value).toUpperCase() === "UNIQUE" ? "UNIQUE" : "SHARED"

/** Composes the display name for a variant from the variant name/value pair. */
const formatVariantName = (name?: unknown, value?: unknown) => {
  const variantName = collapseSpace(name)
  const variantValue = collapseSpace(value)
  if (variantName && variantValue && variantName.toLowerCase() !== variantValue.toLowerCase()) {
    return `${variantName}: ${variantValue}`
  }
  const resolved = variantName || variantValue
  return resolved.toLowerCase() === "standard" ? "" : resolved
}

type ProductsListResponse = {
  products?: Array<{
    productId?: string
    productName?: string
    sku?: string
    productSku?: string
    variants?: Array<{
      variantId?: string
      name?: string
      value?: string
      sku?: string
      variantSku?: string
      barcode?: string
      barcodeMode?: string
      unitType?: string
      unit?: string
      availableQuantity?: number | string
      reservedQuantity?: number | string
      sellingPrice?: number | string
      price?: number | string
    }>
    [key: string]: unknown
  }>
}

type BarcodeListResponse = {
  barcodes?: unknown
  data?: unknown
  pagination?: { total?: number | string; pages?: number | string; totalPages?: number | string }
  total?: number | string
  pages?: number | string
}

type ProductDetailVariant = {
  id?: string
  name?: string
  value?: string
  sku?: string
  barcode?: string
  barcodeMode?: string
  sellingPrice?: number | string
  costPrice?: number | string
  compareAtPrice?: number | string
  unit?: string
  unitType?: string
  availableQuantity?: number | string
  stock?: number | string
  inventory?: { availableQuantity?: number | string; reservedQuantity?: number | string }
  [key: string]: unknown
}

type ProductDetailResponse = {
  product?: ProductDetailPayload
  data?: ProductDetailPayload
} & ProductDetailPayload

type ProductDetailPayload = {
  id?: string
  name?: string
  sku?: string
  productSku?: string
  details?: string
  productDetails?: string
  shortDescription?: string
  unit?: string
  unitType?: string
  variants?: ProductDetailVariant[]
  [key: string]: unknown
}



/** Normalises the several response envelopes the barcode list endpoint uses. */
const extractBarcodeRows = (response: BarcodeListResponse | null): BarcodeRecord[] => {
  const nested =
    response?.data && !Array.isArray(response.data) ? (response.data as Record<string, unknown>) : undefined
  const rows = Array.isArray(response?.barcodes)
    ? response.barcodes
    : Array.isArray(nested?.barcodes)
      ? (nested.barcodes as unknown[])
      : Array.isArray(response?.data)
        ? (response.data as unknown[])
        : []

  const seen = new Set<string>()
  const records: BarcodeRecord[] = []
  for (const row of rows) {
    const record = (row || {}) as Record<string, unknown>
    const value = collapseSpace(record.value ?? record.barcode ?? record.barcodeNumber ?? row)
    if (!value || seen.has(value)) continue
    const status = collapseSpace(record.status).toUpperCase()
    if (NON_PRINTABLE_BARCODE_STATUSES.has(status)) continue
    if (!isPrintableBarcodeValue(value)) continue
    seen.add(value)
    records.push({ id: collapseSpace(record.id) || value, value, status: status || "ACTIVE" })
  }
  return records
}

const extractBarcodeTotalPages = (response: BarcodeListResponse | null) => {
  const nested =
    response?.data && !Array.isArray(response.data) ? (response.data as Record<string, unknown>) : undefined
  const pagination = (response?.pagination || (nested?.pagination as Record<string, unknown>) || {}) as Record<
    string,
    unknown
  >
  const pages = toNumber(pagination.pages ?? pagination.totalPages ?? response?.pages)
  if (pages > 0) return pages
  const total = toNumber(pagination.total ?? response?.total)
  return total > 0 ? Math.ceil(total / BARCODE_PAGE_SIZE) : 1
}

export default function BarcodePrintingPage() {
  const { toast } = useToast()

  const [entryMode, setEntryMode] = useState<EntryMode>("SKU")
  const [directBarcodeInput, setDirectBarcodeInput] = useState("")
  const [directBarcodeQuantity, setDirectBarcodeQuantity] = useState("1")
  const [directBarcodeResults, setDirectBarcodeResults] = useState<BarcodeSearchResult[]>([])
  const [selectedDirectBarcode, setSelectedDirectBarcode] = useState<BarcodeSearchResult | null>(null)
  const [directBarcodeLoading, setDirectBarcodeLoading] = useState(false)
  const [directBarcodeError, setDirectBarcodeError] = useState("")
  const [directBarcodePickerOpen, setDirectBarcodePickerOpen] = useState(false)

  const [searchInput, setSearchInput] = useState("")
  const [searchOpen, setSearchOpen] = useState(false)
  const [variantSearch, setVariantSearch] = useState("")
  const [variants, setVariants] = useState<VariantOption[]>([])
  const [variantsLoading, setVariantsLoading] = useState(false)
  const [variantsLoadingMore, setVariantsLoadingMore] = useState(false)
  const [variantsError, setVariantsError] = useState("")
  const [variantPage, setVariantPage] = useState(1)
  const [hasMoreBackendVariants, setHasMoreBackendVariants] = useState(false)
  const [visibleVariantCount, setVisibleVariantCount] = useState(10)
  const [selectedVariantId, setSelectedVariantId] = useState("")

  const [barcodeSearchInput, setBarcodeSearchInput] = useState("")
  const [barcodeSearch, setBarcodeSearch] = useState("")
  const [barcodes, setBarcodes] = useState<BarcodeRecord[]>([])
  const [barcodesLoading, setBarcodesLoading] = useState(false)
  const [barcodesLoadingMore, setBarcodesLoadingMore] = useState(false)
  const [barcodesError, setBarcodesError] = useState("")
  const [barcodePage, setBarcodePage] = useState(1)
  const [barcodePages, setBarcodePages] = useState(1)
  const [barcodePickerOpen, setBarcodePickerOpen] = useState(false)
  const [selectedBarcodes, setSelectedBarcodes] = useState<SelectedBarcode[]>([])
  const [isAllStockSelected, setIsAllStockSelected] = useState(true)
  const [addingToQueue, setAddingToQueue] = useState(false)

  const [queue, setQueue] = useState<QueueRow[]>([])
  const [sharedQuantity, setSharedQuantity] = useState("1")
  const [formError, setFormError] = useState("")
  const [viewRow, setViewRow] = useState<QueueRow | null>(null)
  const [removeRow, setRemoveRow] = useState<QueueRow | null>(null)

  const [generating, setGenerating] = useState(false)
  const [previewLabels, setPreviewLabels] = useState<PrintLabel[] | null>(null)

  const variantRequestRef = useRef(0)
  const barcodeRequestRef = useRef(0)
  const directBarcodeRequestRef = useRef(0)

  const selectedVariant = useMemo(
    () => variants.find((variant) => variant.productVariantId === selectedVariantId) || null,
    [variants, selectedVariantId],
  )

  /** SHARED rows: the single barcode to print, from list data or the barcode API. */
  const sharedBarcodeValue = useMemo(
    () => selectedVariant?.sharedBarcodeValue || (barcodes[0]?.value ?? ""),
    [selectedVariant, barcodes],
  )

  const displayedVariants = useMemo(() => {
    const slice = variants.slice(0, visibleVariantCount)
    if (
      selectedVariantId &&
      !slice.some((v) => v.productVariantId === selectedVariantId)
    ) {
      const selected = variants.find((v) => v.productVariantId === selectedVariantId)
      if (selected) return [...slice, selected]
    }
    return slice
  }, [variants, visibleVariantCount, selectedVariantId])

  const remainingLocal = Math.max(0, variants.length - visibleVariantCount)
  const hasMoreVariants = remainingLocal > 0 || hasMoreBackendVariants

  /* ---------------------------------------------------------------- search */

  const loadVariants = useCallback(
    async (search: string, page = 1, append = false) => {
      const requestId = ++variantRequestRef.current
      if (append) {
        setVariantsLoadingMore(true)
      } else {
        setVariantsLoading(true)
      }
      setVariantsError("")

      const query = new URLSearchParams({
        page: String(page),
        itemPerPage: String(VARIANT_SEARCH_LIMIT),
        sortBy: "createdAt",
        order: "desc",
      })
      if (search.trim()) query.set("search", search.trim())

      // 1. Fetch products with their variants from /v1/products/list, falling
      // back to /v1/products when the list endpoint is unavailable.
      let res = await apiCall<ProductsListResponse>(
        `${API_ROUTES.products.base}/list?${query.toString()}`,
      )
      if (requestId !== variantRequestRef.current) return

      if (res.error || !res.data?.products?.length) {
        res = await apiCall<ProductsListResponse>(
          `${API_ROUTES.products.base}?${query.toString()}`,
        )
        if (requestId !== variantRequestRef.current) return
      }

      if (res.error && !res.data?.products?.length) {
        if (!append) setVariants([])
        setVariantsError(res.error)
        setVariantsLoading(false)
        setVariantsLoadingMore(false)
        return
      }

      const rawProducts = res.data?.products || []
      const totalPages = toNumber(
        (res.data as any)?.pagination?.totalPages ??
          (res.data as any)?.totalPages ??
          (res.data as any)?.pages,
      )
      const hasMore = totalPages > 0 ? page < totalPages : rawProducts.length >= VARIANT_SEARCH_LIMIT
      setHasMoreBackendVariants(hasMore)
      setVariantPage(page)

      // Build flattened options list. Individual product details are fetched
      // lazily only when the user selects a SKU/variant from the list.
      const options: VariantOption[] = []
      for (const p of rawProducts) {
        const pRecord = p as Record<string, unknown>
        const pId = collapseSpace(pRecord.id ?? pRecord._id ?? p.productId)
        if (!pId) continue

        const productName =
          collapseSpace(pRecord.name ?? p.productName) || "Unnamed product"
        const productDetails = collapseSpace(
          pRecord.details ??
            pRecord.productDetails ??
            pRecord.shortDescription ??
            "",
        )
        const fallbackSku = collapseSpace(
          pRecord.sku ??
            p.sku ??
            pRecord.productSku ??
            p.productSku ??
            "",
        )

        const variantsList = Array.isArray(p.variants) ? p.variants : []

        if (variantsList.length === 0) {
          options.push({
            productVariantId: pId,
            productId: pId,
            productName,
            variantName: "",
            sku: fallbackSku,
            barcodeMode: normalizeBarcodeMode(pRecord.barcodeMode),
            sharedBarcodeValue: collapseSpace(pRecord.barcode),
            availableQuantity: toNumber(pRecord.totalStock ?? pRecord.currentStock),
            price: toNumber(pRecord.sellingPrice ?? pRecord.price),
            productDetails,
          })
        } else {
          for (const v of variantsList) {
            const vRecord = v as Record<string, unknown>
            const variantId = collapseSpace(vRecord.id ?? vRecord._id ?? (v as any).variantId)
            if (!variantId) continue

            const sku = collapseSpace(
              v.sku ??
                vRecord.variantSku ??
                vRecord.skuCode ??
                fallbackSku,
            )

            const inv = vRecord.inventory as Record<string, unknown> | undefined
            const availableQty = toNumber(
              inv?.availableQuantity ??
                v.availableQuantity ??
                vRecord.stock,
            )

            options.push({
              productVariantId: variantId,
              productId: pId,
              productName,
              variantName: formatVariantName(v.name, v.value ?? vRecord.variantName),
              sku,
              barcodeMode: normalizeBarcodeMode(v.barcodeMode ?? pRecord.barcodeMode),
              sharedBarcodeValue: collapseSpace(v.barcode ?? pRecord.barcode),
              availableQuantity: availableQty,
              price: toNumber(v.sellingPrice ?? (v as any).price ?? pRecord.sellingPrice),
              productDetails,
            })
          }
        }
      }

      // 4. Filter by search term across SKU, product name, and variant name
      const term = search.trim().toLowerCase()
      const filtered = term
        ? options.filter((opt) =>
            [opt.sku, opt.productName, opt.variantName].some((field) =>
              field.toLowerCase().includes(term),
            ),
          )
        : options

      setVariants((current) =>
        append
          ? [
              ...current,
              ...filtered.filter(
                (item) =>
                  !current.some(
                    (existing) => existing.productVariantId === item.productVariantId,
                  ),
              ),
            ]
          : filtered,
      )
      setVariantsLoading(false)
      setVariantsLoadingMore(false)
    },
    [],
  )

  const handleRevealMoreVariants = () => {
    const nextCount = visibleVariantCount + 10
    setVisibleVariantCount(nextCount)
    if (nextCount >= variants.length && hasMoreBackendVariants && !variantsLoadingMore) {
      void loadVariants(variantSearch, variantPage + 1, true)
    }
  }

  /* ----------------------------------------------- lazy product detail fetch */

  const enrichOptionsFromProductDetail = useCallback(
    (productIdValue: string, product: ProductDetailPayload | undefined) => {
      if (!product) return
      setVariants((current) =>
        current.map((opt) => {
          if (opt.productId !== productIdValue) return opt
          const detailVariants = Array.isArray(product.variants) ? product.variants : []
          const detailVariant = detailVariants.find(
            (variant) => collapseSpace(variant.id ?? variant._id) === opt.productVariantId,
          )
          const fallbackSku = collapseSpace(
            product.sku ?? product.productSku ?? opt.sku,
          )
          return {
            ...opt,
            productName:
              collapseSpace(product.name ?? product.productName ?? opt.productName) ||
              opt.productName,
            productDetails: collapseSpace(
              product.details ??
                product.productDetails ??
                product.shortDescription ??
                "",
            ) || opt.productDetails,
            sku: detailVariant
              ? collapseSpace(
                  (detailVariant as Record<string, unknown>).sku ??
                    detailVariant.sku ??
                    detailVariant.variantSku ??
                    fallbackSku,
                ) || opt.sku
              : fallbackSku || opt.sku,
            barcodeMode: detailVariant
              ? normalizeBarcodeMode(detailVariant.barcodeMode ?? opt.barcodeMode)
              : opt.barcodeMode,
            sharedBarcodeValue: detailVariant
              ? collapseSpace(detailVariant.barcode ?? opt.sharedBarcodeValue)
              : collapseSpace(product.barcode ?? opt.sharedBarcodeValue),
            availableQuantity: detailVariant
              ? toNumber(
                  (detailVariant.inventory as Record<string, unknown> | undefined)
                    ?.availableQuantity ??
                    detailVariant.availableQuantity ??
                    detailVariant.stock ??
                    opt.availableQuantity,
                )
              : opt.availableQuantity,
            price: detailVariant
              ? toNumber(
                  detailVariant.sellingPrice ??
                    (detailVariant as Record<string, unknown>).price ??
                    opt.price,
                )
              : opt.price,
          }
        }),
      )
    },
    [],
  )

  const loadProductDetail = useCallback(
    async (productIdValue: string) => {
      try {
        const detailRes = await apiCall<ProductDetailResponse>(
          `${API_ROUTES.products.base}/${encodeURIComponent(productIdValue)}`,
        )
        const product = (detailRes.data?.product || detailRes.data?.data || detailRes.data) ?? undefined
        enrichOptionsFromProductDetail(productIdValue, product)
      } catch {
        // Non-fatal if the individual product fetch fails
      }
    },
    [enrichOptionsFromProductDetail],
  )

  useEffect(() => {
    const timer = window.setTimeout(() => setVariantSearch(searchInput), SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    setVisibleVariantCount(10)
    setVariantsError("")
    // The products list is only fetched when the user searches; nothing is
    // loaded on page load.
    if (!variantSearch.trim()) {
      setVariants([])
      setVariantsLoading(false)
      setVariantsLoadingMore(false)
      setHasMoreBackendVariants(false)
      return
    }
    void loadVariants(variantSearch, 1, false)
  }, [loadVariants, variantSearch])

  /* -------------------------------------------------------- unique barcodes */

  const loadBarcodes = useCallback(
    async (variantId: string, page: number, search: string, append: boolean, pageSize = BARCODE_PAGE_SIZE) => {
      const requestId = ++barcodeRequestRef.current
      if (append) setBarcodesLoadingMore(true)
      else setBarcodesLoading(true)
      setBarcodesError("")

      const query = new URLSearchParams({
        page: String(page),
        itemPerPage: String(pageSize),
        productVariantId: variantId,
      })
      if (search.trim()) query.set("search", search.trim())
      const { data, error } = await apiCall<BarcodeListResponse>(
        `${API_ROUTES.barcodes.base}?${query.toString()}`,
      )
      if (requestId !== barcodeRequestRef.current) return

      if (error) {
        if (!append) setBarcodes([])
        setBarcodesError(error)
      } else {
        const rows = extractBarcodeRows(data)
        setBarcodes((current) =>
          append
            ? [...current, ...rows.filter((row) => !current.some((existing) => existing.value === row.value))]
            : rows,
        )
        setBarcodePage(page)
        setBarcodePages(extractBarcodeTotalPages(data))
      }

      setBarcodesLoading(false)
      setBarcodesLoadingMore(false)
    },
    [],
  )

  useEffect(() => {
    const timer = window.setTimeout(() => setBarcodeSearch(barcodeSearchInput), SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [barcodeSearchInput])

  useEffect(() => {
    if (!selectedVariant) {
      setBarcodes([])
      setBarcodePage(1)
      setBarcodePages(1)
      return
    }
    // Any selection fetches the barcodes for that variant. UNIQUE rows use the
    // list to hand-pick individual tags; SHARED rows read the single shared
    // value from the same response. UNIQUE stock is loaded all at once so the
    // user can pick from every barcode the variant can actually print.
    const uniques = selectedVariant.barcodeMode === "UNIQUE"
    const pageSize = uniques
      ? Math.max(
          BARCODE_PAGE_SIZE,
          Math.min(selectedVariant.availableQuantity || 0, 500),
        )
      : BARCODE_PAGE_SIZE
    void loadBarcodes(selectedVariant.productVariantId, 1, barcodeSearch, false, pageSize)
  }, [barcodeSearch, loadBarcodes, selectedVariant])

  const lookupDirectBarcode = useCallback(async (barcodeValue: string) => {
    const requestId = ++directBarcodeRequestRef.current
    setDirectBarcodeLoading(true)
    setDirectBarcodeError("")
    setDirectBarcodeResults([])

    const query = new URLSearchParams({
      page: "1",
      itemPerPage: String(BARCODE_PAGE_SIZE),
      status: "ACTIVE",
      search: barcodeValue,
    })
    const response = await apiCall<unknown>(
      `${API_ROUTES.barcodes.base}?${query.toString()}`,
    )
    if (requestId !== directBarcodeRequestRef.current) return

    const results = response.error ? [] : normalizeBarcodeSearchResponse(response.data)
    setDirectBarcodeLoading(false)
    setDirectBarcodeResults(results)
    setDirectBarcodeError(
      response.error || (results.length ? "" : "No active barcode was found."),
    )
    setDirectBarcodePickerOpen(true)
  }, [])

  useEffect(() => {
    if (entryMode !== "BARCODE" || selectedDirectBarcode) return
    const barcodeValue = directBarcodeInput.trim()
    if (!barcodeValue) {
      directBarcodeRequestRef.current += 1
      setDirectBarcodeResults([])
      setDirectBarcodeError("")
      setDirectBarcodeLoading(false)
      setDirectBarcodePickerOpen(false)
      return
    }

    const timer = window.setTimeout(
      () => void lookupDirectBarcode(barcodeValue),
      SEARCH_DEBOUNCE_MS,
    )
    return () => window.clearTimeout(timer)
  }, [directBarcodeInput, entryMode, lookupDirectBarcode, selectedDirectBarcode])

  /* ------------------------------------------------------------- selection */

  const resetSelection = () => {
    setSelectedVariantId("")
    setSelectedBarcodes([])
    setIsAllStockSelected(true)
    setSearchInput("")
    setSearchOpen(false)
    setBarcodeSearchInput("")
    setBarcodeSearch("")
    setBarcodes([])
    setBarcodePage(1)
    setBarcodePages(1)
    setBarcodePickerOpen(false)
    setSharedQuantity("1")
    setDirectBarcodeInput("")
    setDirectBarcodeQuantity("1")
    setDirectBarcodeResults([])
    setSelectedDirectBarcode(null)
    setDirectBarcodeError("")
    setDirectBarcodeLoading(false)
    setDirectBarcodePickerOpen(false)
    directBarcodeRequestRef.current += 1
    setFormError("")
  }

  const handleEntryModeChange = (value: string) => {
    if (value !== "SKU" && value !== "BARCODE") return
    resetSelection()
    setEntryMode(value)
  }

  const selectDirectBarcode = (lookup: BarcodeSearchResult) => {
    setSelectedDirectBarcode(lookup)
    setDirectBarcodeInput(lookup.barcode)
    setDirectBarcodePickerOpen(false)
    setDirectBarcodeQuantity("1")
    setFormError("")
  }

  const handleVariantChange = (value: string) => {
    setSelectedVariantId(value)
    const option = variants.find((variant) => variant.productVariantId === value)
    if (option) void loadProductDetail(option.productId)
    setSelectedBarcodes([])
    setIsAllStockSelected(true)
    setBarcodeSearchInput("")
    setBarcodeSearch("")
    setSharedQuantity("1")
    setFormError("")
  }

  /** Selects a variant from the search dropdown and closes it. */
  const selectVariant = (value: string) => {
    handleVariantChange(value)
    setSearchOpen(false)
  }

  /** Clears the selected variant and shows the search field again. */
  const clearSelectedVariant = () => {
    resetSelection()
  }

  /** Barcode values already queued, so they cannot be added twice. */
  const queuedBarcodeValues = useMemo(() => {
    const values = new Set<string>()
    for (const row of queue) {
      if (row.barcodeMode !== "UNIQUE") continue
      for (const barcode of row.barcodes) values.add(barcode.value)
    }
    return values
  }, [queue])

  const availableBarcodes = useMemo(
    () => barcodes.filter((barcode) => !queuedBarcodeValues.has(barcode.value)),
    [barcodes, queuedBarcodeValues],
  )

  const toggleBarcode = (barcode: BarcodeRecord) => {
    setFormError("")
    if (isAllStockSelected) {
      // Switching from Full Stock default to individual selection:
      // Keep all currently available except the clicked barcode
      setIsAllStockSelected(false)
      setSelectedBarcodes(
        availableBarcodes
          .filter((item) => item.value !== barcode.value)
          .map((item) => ({ ...item, quantity: 1 })),
      )
      return
    }

    setSelectedBarcodes((current) => {
      const exists = current.some((item) => item.value === barcode.value)
      if (exists) {
        return current.filter((item) => item.value !== barcode.value)
      }
      return [...current, { ...barcode, quantity: 1 }]
    })
  }

  const updateBarcodeQuantity = (barcodeValue: string, qtyStr: string) => {
    const qty = Math.max(1, Number.parseInt(qtyStr.replace(/[^\d]/g, ""), 10) || 1)
    if (isAllStockSelected) {
      setIsAllStockSelected(false)
      setSelectedBarcodes(
        availableBarcodes.map((item) =>
          item.value === barcodeValue ? { ...item, quantity: qty } : { ...item, quantity: 1 },
        ),
      )
      return
    }

    setSelectedBarcodes((current) =>
      current.map((item) =>
        item.value === barcodeValue ? { ...item, quantity: qty } : item,
      ),
    )
  }

  const allAvailableSelected =
    isAllStockSelected ||
    (availableBarcodes.length > 0 &&
      availableBarcodes.every((b) => selectedBarcodes.some((s) => s.value === b.value)))

  const isSomeSelected =
    !isAllStockSelected &&
    availableBarcodes.length > 0 &&
    !allAvailableSelected &&
    availableBarcodes.some((b) => selectedBarcodes.some((s) => s.value === b.value))

  const toggleSelectAll = (checked?: boolean | "indeterminate") => {
    if (!selectedVariant) return

    const shouldSelect = checked === undefined ? !allAvailableSelected : Boolean(checked)

    if (!shouldSelect) {
      setIsAllStockSelected(false)
      setSelectedBarcodes([])
    } else {
      setIsAllStockSelected(true)
      setSelectedBarcodes(availableBarcodes.map((barcode) => ({ ...barcode, quantity: 1 })))
      setBarcodePickerOpen(false)
    }
  }

  const uniqueTotalQuantity = useMemo(
    () => selectedBarcodes.reduce((sum, item) => sum + (item.quantity || 1), 0),
    [selectedBarcodes],
  )

  const displayedUniqueQuantity = useMemo(
    () => (isAllStockSelected ? (selectedVariant?.availableQuantity ?? 0) : uniqueTotalQuantity),
    [isAllStockSelected, selectedVariant?.availableQuantity, uniqueTotalQuantity],
  )

  const handleDirectBarcodeAdd = async () => {
    if (!selectedDirectBarcode) {
      setFormError("Scan and select a barcode first.")
      return
    }

    const lookup = selectedDirectBarcode
    setAddingToQueue(true)
    setFormError("")
    try {
      const quantityResult = parseBarcodePrintQuantity(directBarcodeQuantity)
      if (quantityResult.error) {
        setFormError(quantityResult.error)
        return
      }

      const existingRow = queue.find((row) =>
        row.productVariantId === lookup.productVariantId &&
        (row.sharedBarcodeValue === lookup.barcode ||
          row.barcodes.some((barcode) => barcode.value === lookup.barcode)),
      )
      const quantity = quantityResult.quantity
      const barcodeMode: BarcodeMode = lookup.variantDetails.barcodeMode

      setQueue((current) => {
        if (!existingRow) {
          return [
            ...current,
            {
              id: createRowId(),
              productVariantId: lookup.productVariantId,
              productName: lookup.productName,
              variantName: lookup.variantName,
              sku: lookup.variantDetails.sku,
              barcodeMode,
              sharedBarcodeValue: barcodeMode === "SHARED" ? lookup.barcode : "",
              barcodes: barcodeMode === "UNIQUE"
                ? [{ id: lookup.barcode, value: lookup.barcode, status: "ACTIVE", quantity }]
                : [],
              quantity,
              price: lookup.variantSellingPrice,
              productDetails: lookup.variantDetails.value || lookup.variantName,
            },
          ]
        }

        return current.map((row) => {
          if (row.id !== existingRow.id) return row
          if (row.barcodeMode === "SHARED") {
            return { ...row, quantity: row.quantity + quantity }
          }
          return {
            ...row,
            quantity: row.quantity + quantity,
            barcodes: row.barcodes.map((barcode) =>
              barcode.value === lookup.barcode
                ? { ...barcode, quantity: barcode.quantity + quantity }
                : barcode,
            ),
          }
        })
      })

      toast({
        title: existingRow ? "Quantity updated" : "Added to print queue",
        description: `${lookup.barcode} · ${quantity} label${quantity === 1 ? "" : "s"}`,
      })
      resetSelection()
    } finally {
      setAddingToQueue(false)
    }
  }

  const handleAdd = async () => {
    if (entryMode === "BARCODE") {
      await handleDirectBarcodeAdd()
      return
    }

    if (!selectedVariant) {
      setFormError("Select a SKU or product variant first.")
      return
    }

    if (selectedVariant.barcodeMode === "SHARED") {
      if (!sharedBarcodeValue) {
        setFormError("This variant has no shared barcode value to print.")
        return
      }

      const qty = Math.max(1, Number.parseInt(sharedQuantity, 10) || 1)
      const maxQty = Math.max(0, selectedVariant.availableQuantity || 0)
      if (qty > maxQty) {
        setFormError(`Quantity cannot exceed available stock (${maxQty}).`)
        return
      }
      const variant = selectedVariant
      // Same variant + same barcode merges quantities instead of adding a
      // duplicate row. The match is resolved before updating so a single
      // functional update either merges or appends, never both.
      const existingRow = queue.find(
        (row) =>
          row.barcodeMode === "SHARED" &&
          row.productVariantId === variant.productVariantId &&
          row.sharedBarcodeValue === sharedBarcodeValue,
      )
      const merged = Boolean(existingRow)

      setQueue((current) =>
        existingRow
          ? current.map((row) =>
              row.id === existingRow.id ? { ...row, quantity: row.quantity + qty } : row,
            )
          : [
              ...current,
              {
                id: createRowId(),
                productVariantId: variant.productVariantId,
                productName: variant.productName,
                variantName: variant.variantName,
                sku: variant.sku,
                barcodeMode: "SHARED" as const,
                sharedBarcodeValue,
                barcodes: [],
                quantity: qty,
                price: variant.price,
                productDetails: variant.productDetails || "",
              },
            ],
      )

      toast({
        title: merged ? "Quantity updated" : "Added to print queue",
        description: `${variant.sku || variant.productName} · ${qty} label${qty === 1 ? "" : "s"}`,
      })
      resetSelection()
      return
    }

    // UNIQUE: sum of quantities for each selected barcode
    let uniqueSelection: SelectedBarcode[] = []

    if (isAllStockSelected) {
      if ((selectedVariant.availableQuantity || 0) <= 0 && !availableBarcodes.length) {
        setFormError("No available stock to print for this variant.")
        return
      }

      setAddingToQueue(true)
      try {
        let allRows = [...barcodes]
        // If we don't have all barcodes in memory yet, fetch complete stock in ONE single call
        if (allRows.length < (selectedVariant.availableQuantity || 0)) {
          const query = new URLSearchParams({
            page: "1",
            itemPerPage: String(Math.max(selectedVariant.availableQuantity || 0, 500)),
            productVariantId: selectedVariant.productVariantId,
          })
          const { data } = await apiCall<BarcodeListResponse>(
            `${API_ROUTES.barcodes.base}?${query.toString()}`,
          )
          if (data) {
            const fetched = extractBarcodeRows(data)
            if (fetched.length > allRows.length) {
              allRows = fetched
              setBarcodes(fetched)
            }
          }
        }

        const filtered = allRows.filter((barcode) => !queuedBarcodeValues.has(barcode.value))
        uniqueSelection = filtered.map((barcode) => ({ ...barcode, quantity: 1 }))
      } catch {
        uniqueSelection = availableBarcodes.map((barcode) => ({ ...barcode, quantity: 1 }))
      } finally {
        setAddingToQueue(false)
      }
    } else {
      uniqueSelection = selectedBarcodes.filter(
        (barcode) => !queuedBarcodeValues.has(barcode.value),
      )
    }

    if (!uniqueSelection.length) {
      setFormError(
        isAllStockSelected
          ? "All stock for this variant is already in the print queue."
          : selectedBarcodes.length
            ? "Every selected barcode is already in the print queue."
            : "Select at least one barcode to print.",
      )
      return
    }

    const totalQty = uniqueSelection.reduce((sum, b) => sum + (b.quantity || 1), 0)
    const variant = selectedVariant
    setQueue((current) => [
      ...current,
      {
        id: createRowId(),
        productVariantId: variant.productVariantId,
        productName: variant.productName,
        variantName: variant.variantName,
        sku: variant.sku,
        barcodeMode: "UNIQUE",
        sharedBarcodeValue: "",
        barcodes: uniqueSelection,
        quantity: totalQty,
        price: variant.price,
        productDetails: variant.productDetails || "",
      },
    ])
    toast({
      title: "Added to print queue",
      description: `${variant.sku || variant.productName} · ${totalQty} label${totalQty === 1 ? "" : "s"}`,
    })
    resetSelection()
  }

  const confirmRemoveRow = () => {
    if (!removeRow) return
    setQueue((current) => current.filter((row) => row.id !== removeRow.id))
    setRemoveRow(null)
    toast({ title: "Removed from print queue" })
  }

  const totalLabels = useMemo(
    () => queue.reduce((total, row) => total + row.quantity, 0),
    [queue],
  )

  /* ------------------------------------------------------------ generation */

  const handlePrint = () => {
    if (!queue.length) return
    setGenerating(true)
    // Expands the queue into one label per physical sticker. SHARED rows repeat
    // the same value; UNIQUE rows keep the user's selection order.
    const labels: PrintLabel[] = []
    for (const row of queue) {
      if (row.barcodeMode === "UNIQUE") {
        row.barcodes.forEach((barcode, index) => {
          const count = barcode.quantity || 1
          for (let q = 0; q < count; q += 1) {
            labels.push({
              key: `${row.id}-${barcode.id}-${index}-${q}`,
              value: barcode.value,
              productName: row.productName,
              variantName: row.variantName,
              sku: row.sku,
              price: row.price,
              productDetails: row.productDetails,
            })
          }
        })
        continue
      }
      for (let index = 0; index < row.quantity; index += 1) {
        labels.push({
          key: `${row.id}-${index}`,
          value: row.sharedBarcodeValue,
          productName: row.productName,
          variantName: row.variantName,
          sku: row.sku,
          price: row.price,
          productDetails: row.productDetails,
        })
      }
    }

    setPreviewLabels(labels)
    setGenerating(false)
    toast({
      title: "Sending to printer",
      description: `${labels.length} label${labels.length === 1 ? "" : "s"} ready to print.`,
    })
  }

  /** Label SVG markup, cached by content so repeats are only encoded once. */
  const labelSvgCache = useMemo(() => {
    const cache = new Map<string, string>()
    for (const label of previewLabels || []) {
      const key = labelCacheKey(label)
      if (cache.has(key)) continue
      cache.set(
        key,
        createBarcodeLabelSvg({
          value: label.value,
          productName: label.productName,
          variantName: label.variantName,
          productDetails: label.productDetails,
          sku: label.sku,
          price: label.price,
        }),
      )
    }
    return cache
  }, [previewLabels])

  const labelSvgFor = (label: PrintLabel) => labelSvgCache.get(labelCacheKey(label)) || ""

  /* ----------------------------------------------------------- direct print */

  const [printMounted, setPrintMounted] = useState(false)
  useEffect(() => setPrintMounted(true), [])

  const printRows = useMemo(() => {
    const rows: PrintLabel[][] = []
    for (let i = 0; i < (previewLabels?.length || 0); i += BARCODE_STICKERS_PER_ROW) {
      rows.push(previewLabels!.slice(i, i + BARCODE_STICKERS_PER_ROW))
    }
    return rows
  }, [previewLabels])

  // Every pair uses the same physical page, regardless of queue length.
  const printStylesMarkup = previewLabels ? buildPrintStyles() : ""

  // Skip the preview popup and print as soon as the label stack is in the DOM.
  useEffect(() => {
    if (!previewLabels?.length) return
    const timer = window.setTimeout(() => window.print(), 150)
    const onFinished = () => {
      setPreviewLabels(null)
      setGenerating(false)
    }
    window.addEventListener("afterprint", onFinished)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener("afterprint", onFinished)
    }
  }, [previewLabels])

  const printRoll = previewLabels ? (
    <div className="barcode-roll">
      {printRows.map((row, rowIndex) => (
        <div key={rowIndex} className="barcode-page">
          {row.map((label) => (
            <div
              key={label.key}
              className="barcode-label"
              dangerouslySetInnerHTML={{ __html: labelSvgFor(label) }}
            />
          ))}
        </div>
      ))}
    </div>
  ) : null

  const isShared = selectedVariant?.barcodeMode === "SHARED"
  const isUnique = selectedVariant?.barcodeMode === "UNIQUE"

  return (
    <div className="container mx-auto space-y-6 py-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Barcode Printing</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Select products and prepare barcode labels for printing.
        </p>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Add Barcode</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div data-testid="barcode-entry-row" className="flex flex-col sm:flex-row items-end gap-3">
            <ToggleGroup
              type="single"
              value={entryMode}
              onValueChange={handleEntryModeChange}
              variant="outline"
              aria-label="Select barcode entry mode"
              className="h-10 w-full shrink-0 gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 shadow-inner sm:w-[220px]"
            >
              <ToggleGroupItem
                value="SKU"
                aria-label="Search by SKU"
                className="h-8 min-w-0 flex-1 gap-2 rounded-md border-0 px-3 text-xs font-semibold text-slate-500 shadow-none transition-all hover:bg-white/70 hover:text-slate-950 data-[state=on]:bg-slate-950 data-[state=on]:text-white data-[state=on]:shadow-sm"
              >
                <PackageSearch className="h-3.5 w-3.5" />
                SKU
              </ToggleGroupItem>
              <ToggleGroupItem
                value="BARCODE"
                aria-label="Search by barcode"
                className="h-8 min-w-0 flex-1 gap-2 rounded-md border-0 px-3 text-xs font-semibold text-slate-500 shadow-none transition-all hover:bg-white/70 hover:text-slate-950 data-[state=on]:bg-slate-950 data-[state=on]:text-white data-[state=on]:shadow-sm"
              >
                <ScanBarcode className="h-3.5 w-3.5" />
                Barcode
              </ToggleGroupItem>
            </ToggleGroup>
            {entryMode === "SKU" ? (
              <>
            <div className="min-w-0 flex-1 space-y-2 w-full">
              {selectedVariant ? (
                <div
                  id="variant"
                  role="status"
                  className="flex h-10 w-full items-center gap-2 rounded-md border bg-muted/40 px-3 text-sm"
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2 truncate">
                    <span className="truncate font-medium">
                      {selectedVariant.productName}
                      {selectedVariant.variantName ? ` - ${selectedVariant.variantName}` : ""}
                    </span>
                    <span className="shrink-0 font-mono text-xs text-muted-foreground">
                      · SKU: {selectedVariant.sku || "N/A"}
                    </span>
                  </span>
                  <button
                    type="button"
                    aria-label="Clear selection"
                    className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
                    onClick={clearSelectedVariant}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
              <Popover open={searchOpen} onOpenChange={setSearchOpen}>
                <PopoverTrigger asChild>
                  <div
                    id="variant"
                    role="combobox"
                    aria-expanded={searchOpen}
                    aria-autocomplete="list"
                    className="relative"
                  >
                    <Input
                      value={searchInput}
                      onChange={(event) => {
                        setSearchInput(event.target.value)
                        setSearchOpen(true)
                      }}
                      onFocus={() => setSearchOpen(true)}
                      placeholder="Search SKU..."
                      className="h-10 w-full pr-8"
                    />
                    {searchInput ? (
                      <button
                        type="button"
                        aria-label="Clear search"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                        onClick={() => {
                          setSearchInput("")
                          setSearchOpen(false)
                        }}
                      >
                        <X className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  sideOffset={4}
                  onOpenAutoFocus={(event) => event.preventDefault()}
                  className="w-[var(--radix-popover-trigger-width)] min-w-[var(--radix-popover-trigger-width)] max-h-[420px] overflow-y-auto p-0"
                >
                  {variantsLoading ? (
                    <div className="flex h-20 items-center justify-center">
                      <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    </div>
                  ) : variantsError ? (
                    <p className="px-3 py-2 text-sm text-destructive">{variantsError}</p>
                  ) : displayedVariants.length ? (
                    <>
                      {displayedVariants.map((variant) => (
                        <button
                          key={variant.productVariantId}
                          type="button"
                          onClick={() => selectVariant(variant.productVariantId)}
                          className="flex w-full flex-col gap-0.5 border-b border-border/60 px-3 py-2 text-left transition-colors hover:bg-accent last:border-b-0"
                        >
                          <span className="flex min-w-0 items-center gap-2 truncate">
                            <span className="truncate text-sm font-medium">
                              {variant.productName}
                              {variant.variantName ? ` - ${variant.variantName}` : ""}
                            </span>
                          </span>
                          <span className="flex min-w-0 items-center gap-2 truncate font-mono text-xs text-muted-foreground">
                            <span>SKU: {variant.sku || "N/A"}</span>
                            <span className="shrink-0">
                              · Stock: {variant.availableQuantity.toLocaleString("en-IN")}
                            </span>
                          </span>
                        </button>
                      ))}
                      {hasMoreVariants ? (
                        <div className="p-2 border-t border-border mt-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="w-full text-xs font-medium"
                            disabled={variantsLoadingMore}
                            onClick={() => handleRevealMoreVariants()}
                          >
                            {variantsLoadingMore ? (
                              <>
                                <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                                Loading...
                              </>
                            ) : (
                              `Load more (+${remainingLocal > 0 && remainingLocal < 10 && !hasMoreBackendVariants ? remainingLocal : 10})`
                            )}
                          </Button>
                        </div>
                      ) : (
                        <div className="py-2 text-center text-xs text-muted-foreground border-t border-border/40 mt-1">
                          All {variants.length} SKU{variants.length === 1 ? "" : "s"} loaded
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                      {variantSearch.trim() ? "No SKU found." : "Type to search for a SKU."}
                    </p>
                  )}
                </PopoverContent>
              </Popover>
              )}
            </div>

            {isShared ? (
              <>
                <div className="w-full sm:w-56 space-y-2 shrink-0">
                  <Label>Barcode</Label>
                  <div className="flex h-10 items-center rounded-md border border-input bg-muted/40 px-3 font-mono text-sm">
                    {barcodesLoading ? (
                      <span className="flex items-center gap-2 font-sans text-muted-foreground">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Fetching barcode...
                      </span>
                    ) : sharedBarcodeValue ? (
                      sharedBarcodeValue
                    ) : (
                      <span className="font-sans text-muted-foreground">No shared barcode</span>
                    )}
                  </div>
                </div>

                <div className="w-full sm:w-32 space-y-2 shrink-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <Label htmlFor="sharedQuantity">Quantity</Label>
                    {selectedVariant ? (
                      <span className="text-[11px] text-muted-foreground">
                        Max {selectedVariant.availableQuantity.toLocaleString("en-IN")}
                      </span>
                    ) : null}
                  </div>
                  <Input
                    id="sharedQuantity"
                    type="number"
                    min={1}
                    max={selectedVariant?.availableQuantity ?? undefined}
                    step={1}
                    value={sharedQuantity}
                    onChange={(e) => setSharedQuantity(e.target.value.replace(/[^\d]/g, ""))}
                    className="h-10 text-center font-medium"
                  />
                </div>
              </>
            ) : null}

            {isUnique ? (
              <>
                <div className="w-full sm:w-64 space-y-2 shrink-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <Label htmlFor="barcodes">Select Barcodes</Label>
                    {selectedVariant ? (
                      <span className="text-[11px] text-muted-foreground">
                        Max {selectedVariant.availableQuantity.toLocaleString("en-IN")}
                      </span>
                    ) : null}
                  </div>
                  <Popover open={barcodePickerOpen} onOpenChange={setBarcodePickerOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        id="barcodes"
                        type="button"
                        variant="outline"
                        role="combobox"
                        className="h-10 w-full justify-between font-normal"
                        title={
                          isAllStockSelected
                            ? "All available stock selected. Click to select partial."
                            : "Click to change barcode selection."
                        }
                      >
                        <span className="truncate">
                          {isAllStockSelected
                            ? `All selected (${selectedVariant?.availableQuantity || 0} pcs)`
                            : selectedBarcodes.length
                              ? `Partial selected (${selectedBarcodes.length} · ${uniqueTotalQuantity} pcs)`
                              : "Select partial barcodes"}
                        </span>
                        <ChevronDown className="ml-1.5 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-[min(340px,calc(100vw-2rem))] p-0">
                      <div className="border-b p-2">
                        <Input
                          value={barcodeSearchInput}
                          onChange={(event) => setBarcodeSearchInput(event.target.value)}
                          placeholder="Search barcode value..."
                          className="h-8 text-xs"
                        />
                      </div>

                      <div className="max-h-64 overflow-y-auto">
                        {barcodesLoading ? (
                          <div className="flex h-24 items-center justify-center">
                            <Loader2 className="h-5 w-5 animate-spin text-primary" />
                          </div>
                        ) : barcodesError ? (
                          <p className="px-3 py-4 text-center text-sm text-destructive">{barcodesError}</p>
                        ) : availableBarcodes.length ? (
                          <Table>
                            <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                              <TableRow className="h-8 hover:bg-transparent">
                                <TableHead className="w-9 px-1.5 text-center">
                                  <Checkbox
                                    checked={allAvailableSelected ? true : isSomeSelected ? "indeterminate" : false}
                                    onCheckedChange={toggleSelectAll}
                                    aria-label="Select all or partial"
                                  />
                                </TableHead>
                                <TableHead className="px-1.5 text-xs font-semibold">Barcode</TableHead>
                                <TableHead className="w-16 px-1.5 text-right text-xs font-semibold">Qty</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {availableBarcodes.map((barcode) => {
                                const isSelected =
                                  isAllStockSelected ||
                                  selectedBarcodes.some((b) => b.value === barcode.value)
                                const currentQty = isAllStockSelected
                                  ? 1
                                  : selectedBarcodes.find((b) => b.value === barcode.value)?.quantity ?? 1

                                return (
                                  <TableRow key={barcode.id} className="h-9">
                                    <TableCell className="w-9 px-1.5 text-center">
                                      <Checkbox
                                        checked={isSelected}
                                        onCheckedChange={() => toggleBarcode(barcode)}
                                      />
                                    </TableCell>
                                    <TableCell className="px-1.5 font-mono text-xs font-medium">
                                      {barcode.value}
                                    </TableCell>
                                    <TableCell className="w-16 px-1.5 text-right">
                                      <Input
                                        type="number"
                                        min={1}
                                        step={1}
                                        value={currentQty}
                                        disabled={!isSelected}
                                        onChange={(e) =>
                                          updateBarcodeQuantity(barcode.value, e.target.value)
                                        }
                                        className="h-7 w-12 text-center text-xs ml-auto px-1"
                                      />
                                    </TableCell>
                                  </TableRow>
                                )
                              })}
                            </TableBody>
                          </Table>
                        ) : (
                          <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                            {barcodes.length
                              ? "All barcodes are already queued."
                              : "No available barcodes for this variant."}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center justify-between border-t bg-popover p-2 gap-2">
                        <div className="flex items-center gap-2">
                          {barcodePage < barcodePages ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={barcodesLoadingMore}
                              onClick={() =>
                                selectedVariant &&
                                void loadBarcodes(
                                  selectedVariant.productVariantId,
                                  barcodePage + 1,
                                  barcodeSearch,
                                  true,
                                )
                              }
                            >
                              {barcodesLoadingMore ? (
                                <>
                                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                  Loading...
                                </>
                              ) : (
                                "Load more"
                              )}
                            </Button>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground">
                            {isAllStockSelected
                              ? `All selected (${selectedVariant?.availableQuantity || 0} pcs)`
                              : `Partial: ${selectedBarcodes.length} selected (${uniqueTotalQuantity} pcs)`}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() => setBarcodePickerOpen(false)}
                          >
                            Done
                          </Button>
                        </div>
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>

                <div className="w-full sm:w-28 space-y-2 shrink-0">
                  <Label htmlFor="uniqueQuantity">Quantity</Label>
                  <Input
                    id="uniqueQuantity"
                    type="number"
                    value={displayedUniqueQuantity}
                    readOnly
                    disabled
                    className="h-10 text-center font-medium bg-muted/40 cursor-not-allowed"
                    title="Total quantity from selected barcodes"
                  />
                </div>
              </>
            ) : null}

            {!selectedVariant ? (
              <>
                <div className="w-full sm:w-56 space-y-2 shrink-0">
                  <Label>Barcode</Label>
                  <div className="flex h-10 items-center rounded-md border border-input bg-muted/40 px-3 font-mono text-sm text-muted-foreground">
                    Select SKU first
                  </div>
                </div>
                <div className="w-full sm:w-28 space-y-2 shrink-0">
                  <Label>Quantity</Label>
                  <Input disabled value="1" className="h-10 text-center bg-muted/40" />
                </div>
              </>
            ) : null}

              </>
            ) : (
              <>
                <div className="min-w-0 flex-1 space-y-2 w-full">
                  <Label htmlFor="directBarcodeInput">Barcode</Label>
                  {selectedDirectBarcode ? (
                    <div className="flex h-10 items-center gap-3 rounded-md border border-emerald-200 bg-emerald-50/60 px-3">
                      <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">
                        {selectedDirectBarcode.productName}
                        {selectedDirectBarcode.variantDetails.sku
                          ? ` · ${selectedDirectBarcode.variantDetails.sku}`
                          : ""}
                      </span>
                      <span className="shrink-0 font-mono text-xs text-emerald-800">
                        {selectedDirectBarcode.barcode}
                      </span>
                      <button
                        type="button"
                        aria-label="Clear selected barcode"
                        className="shrink-0 text-emerald-700 transition-colors hover:text-slate-950"
                        onClick={() => {
                          setSelectedDirectBarcode(null)
                          setDirectBarcodeInput("")
                          setDirectBarcodeResults([])
                        }}
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <Popover
                      open={directBarcodePickerOpen}
                      onOpenChange={setDirectBarcodePickerOpen}
                    >
                      <PopoverTrigger asChild>
                        <div className="relative">
                          <Input
                            id="directBarcodeInput"
                            value={directBarcodeInput}
                            onChange={(event) => {
                              setDirectBarcodeInput(event.target.value)
                              setSelectedDirectBarcode(null)
                              setDirectBarcodePickerOpen(Boolean(event.target.value.trim()))
                              setFormError("")
                            }}
                            onFocus={() => {
                              if (directBarcodeInput.trim()) setDirectBarcodePickerOpen(true)
                            }}
                            placeholder="Scan or enter barcode..."
                            className="h-10 pr-10 font-mono"
                            autoComplete="off"
                          />
                          <ScanBarcode className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        </div>
                      </PopoverTrigger>
                      <PopoverContent
                        align="start"
                        sideOffset={4}
                        onOpenAutoFocus={(event) => event.preventDefault()}
                        className="w-[var(--radix-popover-trigger-width)] p-1.5"
                      >
                        {directBarcodeLoading ? (
                          <div className="flex h-16 items-center justify-center gap-2 text-sm text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Finding barcode...
                          </div>
                        ) : directBarcodeResults.length ? (
                          <div className="max-h-64 overflow-y-auto">
                            {directBarcodeResults.map((lookup) => (
                              <button
                                key={`${lookup.barcode}-${lookup.productVariantId}`}
                                type="button"
                                className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left transition-colors hover:bg-slate-100"
                                onClick={() => selectDirectBarcode(lookup)}
                              >
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-700">
                                  <ScanBarcode className="h-4 w-4" />
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-sm font-medium text-slate-950">
                                    {lookup.productName}
                                  </span>
                                  <span className="block truncate text-xs text-muted-foreground">
                                    {lookup.variantDetails.sku || lookup.variantName || "No SKU"} · {lookup.type === "UNIQUE_UNIT" ? "Unique unit" : "Shared"}
                                  </span>
                                </span>
                                <span className="shrink-0 font-mono text-xs font-medium">
                                  {lookup.barcode}
                                </span>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <p className="px-3 py-4 text-center text-sm text-muted-foreground">
                            {directBarcodeError || "Scan a barcode to find an active record."}
                          </p>
                        )}
                      </PopoverContent>
                    </Popover>
                  )}
                </div>
                <div className="w-full space-y-2 sm:w-32 sm:shrink-0">
                  <Label htmlFor="directBarcodeQuantity">Quantity</Label>
                  <Input
                    id="directBarcodeQuantity"
                    type="number"
                    min={1}
                    step={1}
                    value={directBarcodeQuantity}
                    disabled={!selectedDirectBarcode}
                    onChange={(event) =>
                      setDirectBarcodeQuantity(event.target.value.replace(/[^\d]/g, ""))
                    }
                    className="h-10 text-center font-medium disabled:bg-muted/40"
                  />
                </div>
              </>
            )}

            <Button
              type="button"
              onClick={handleAdd}
              disabled={
                addingToQueue ||
                (entryMode === "SKU" ? !selectedVariant : !selectedDirectBarcode)
              }
              className="h-10 shrink-0"
            >
              {addingToQueue ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Plus className="mr-2 h-4 w-4" />
              )}
              Add
            </Button>
          </div>

          {formError ? <p className="text-xs font-medium text-destructive">{formError}</p> : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Barcode Print Queue</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>Variant</TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead>Barcode Mode</TableHead>
                  <TableHead className="text-center">Quantity</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {queue.length ? (
                  queue.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-medium">
                        {row.productName || `Barcode ${row.sharedBarcodeValue || row.barcodes[0]?.value || ""}`}
                      </TableCell>
                      <TableCell>{row.variantName || "—"}</TableCell>
                      <TableCell className="font-mono text-xs">{row.sku || "N/A"}</TableCell>
                      <TableCell>
                        <Badge variant={row.barcodeMode === "UNIQUE" ? "secondary" : "outline"}>
                          {row.barcodeMode}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center font-medium tabular-nums">
                        {row.quantity}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          {row.barcodeMode === "UNIQUE" ? (
                            <Button type="button" variant="outline" size="sm" onClick={() => setViewRow(row)}>
                              View
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive hover:text-destructive"
                            onClick={() => setRemoveRow(row)}
                            aria-label="Remove from print queue"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center text-sm text-muted-foreground">
                      The print queue is empty. Add a SKU or barcode above to get started.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm font-medium">Total Labels: {totalLabels}</p>
            <Button type="button" onClick={handlePrint} disabled={!queue.length || generating}>
              {generating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Preparing...
                </>
              ) : (
                <>
                  <Printer className="mr-2 h-4 w-4" />
                  Print
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Selected unique barcode values for a queue row. */}
      <Dialog open={Boolean(viewRow)} onOpenChange={(open) => !open && setViewRow(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Selected barcodes</DialogTitle>
            <DialogDescription>
              {viewRow?.productName || `Barcode ${viewRow?.barcodes[0]?.value || ""}`}
              {viewRow?.variantName ? ` · ${viewRow.variantName}` : ""}
              {viewRow?.sku ? ` (${viewRow.sku})` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-72 space-y-1 overflow-y-auto rounded-md border p-2">
            {viewRow?.barcodes.map((barcode, index) => (
              <div key={barcode.id} className="flex items-center justify-between px-1 py-1.5 text-sm">
                <span className="font-mono text-xs">
                  {index + 1}. {barcode.value}
                </span>
                <div className="flex items-center gap-1.5">
                  {(barcode.quantity ?? 1) > 1 ? (
                    <Badge variant="secondary" className="text-[10px]">
                      Qty: {barcode.quantity}
                    </Badge>
                  ) : null}
                  <Badge variant="outline" className="text-[10px]">
                    {barcode.status}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Remove confirmation. */}
      <Dialog open={Boolean(removeRow)} onOpenChange={(open) => !open && setRemoveRow(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Remove from queue?</DialogTitle>
            <DialogDescription>
              {removeRow?.quantity} label{removeRow?.quantity === 1 ? "" : "s"} for{" "}
              {removeRow?.sku || removeRow?.productName || removeRow?.sharedBarcodeValue || removeRow?.barcodes[0]?.value} will be removed. Nothing is deleted from inventory.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRemoveRow(null)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={confirmRemoveRow}>
              Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Print-only copy, portalled to <body> so it escapes the app chrome.
          Hidden on screen; only the print stylesheet reveals it. */}
      {printMounted && previewLabels ? (
        <>
          <style>{printStylesMarkup}</style>
          {createPortal(<div className="barcode-print-portal">{printRoll}</div>, document.body)}
        </>
      ) : null}
    </div>
  )
}

/** One fixed-size page per pair, using the shop's supplied printer layout. */
const buildPrintStyles = () => {
  // The print canvas is one row of physical labels. Adding the configured top
  // offset here makes the browser shrink the entire pair to fit 1-inch stock.
  const pageHeight = BARCODE_STICKER_HEIGHT_IN
  return `
.barcode-print-portal {
  display: none;
}
@media print {
  @page {
    size: ${BARCODE_ROLL_WIDTH_IN}in ${pageHeight}in;
    margin: 0;
  }
  body > *:not(.barcode-print-portal) {
    display: none !important;
  }
  html, body {
    margin: 0 !important;
    padding: 0 !important;
    width: ${BARCODE_ROLL_WIDTH_IN}in !important;
    background: #ffffff !important;
  }
  .barcode-print-portal, .barcode-roll {
    display: block !important;
    position: static !important;
    width: ${BARCODE_ROLL_WIDTH_IN}in !important;
    margin: 0 !important;
    padding: 0 !important;
    border: none !important;
    box-shadow: none !important;
  }
  .barcode-page {
    display: flex !important;
    flex-direction: row !important;
    column-gap: ${BARCODE_COLUMN_GAP_IN}in !important;
    width: ${BARCODE_ROLL_WIDTH_IN}in !important;
    height: ${pageHeight}in !important;
    margin: 0 !important;
    padding: 0 0 0 ${BARCODE_ROLL_LEFT_MARGIN_IN}in !important;
    box-sizing: border-box !important;
    background: #ffffff !important;
    break-inside: avoid !important;
    page-break-inside: avoid !important;
  }
  /* Break before subsequent pairs; no trailing break or empty final page. */
  .barcode-page + .barcode-page {
    break-before: page !important;
    page-break-before: always !important;
  }
  .barcode-label {
    flex: 0 0 ${BARCODE_STICKER_WIDTH_IN}in !important;
    width: ${BARCODE_STICKER_WIDTH_IN}in !important;
    height: ${BARCODE_STICKER_HEIGHT_IN}in !important;
    margin: 0 !important;
    padding: 0 !important;
    overflow: hidden !important;
    box-sizing: border-box !important;
    background: #ffffff !important;
    border: none !important;
    box-shadow: none !important;
  }
  .barcode-label > svg {
    display: block !important;
    width: ${BARCODE_STICKER_WIDTH_IN}in !important;
    height: ${BARCODE_STICKER_HEIGHT_IN}in !important;
  }
  .barcode-label, .barcode-label > svg {
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
}
`
}
