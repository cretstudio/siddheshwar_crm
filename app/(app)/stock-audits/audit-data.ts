export type AuditStatus = "DRAFT" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED"
export type AuditItemStatus = "MATCHED" | "MISSING" | "EXCESS" | "NOT_FOUND"

export interface AuditItem {
  productId: string
  productName: string
  productImage: string
  sku: string
  barcode: string
  categoryId?: string
  categoryName?: string
  systemStock: number
  scannedStock: number
  difference: number
  status: AuditItemStatus
  remark: string
  variantName?: string
  variantValue?: string
  parentProductId?: string
  inventoryId?: string
}

export interface StockAudit {
  id: string
  auditCode?: string
  auditName: string
  status: AuditStatus
  createdBy: string
  createdByPhone?: string
  updatedBy?: string
  updatedByPhone?: string
  createdAt: string
  auditDate?: string
  categoryIds?: string[]
  categoryNames?: string[]
  scope?: string
  subCategoryIds?: string[]
  subCategoryNames?: string[]
  completedAt: string | null
  remarks: string
  items: AuditItem[]
  totalItems?: number
  totalProductCount?: number
  matchedItems?: number
  missingItems?: number
  excessItems?: number
  totalExpectedQuantity?: number
  totalScannedQuantity?: number
  scopeCategoryCount?: number
  scopeSubCategoryCount?: number
}

export interface ApiStockAudit {
  id: string
  name?: string
  auditCode?: string
  remarks?: string | null
  totalItems?: number
  matchedItems?: number
  missingItems?: number
  excessItems?: number
  totalProductCount?: number
  totalProducts?: number
  totalExpectedQuantity?: number
  totalScannedQuantity?: number
  status?: AuditStatus
  createAt?: string
  createdAt?: string
  updatedAt?: string
  createdBy?: { id?: string; fullName?: string; email?: string | null; phone?: string | null } | null
  updatedBy?: { id?: string; fullName?: string; email?: string | null; phone?: string | null } | null
  categoryIds?: string[]
  categoryId?: string
  category?: { id?: string; name?: string; slug?: string } | null
  categories?: Array<{ id?: string; name?: string; categoryId?: string; categoryName?: string }>
  scope?: string | { type?: "ALL" | "SELECTED" | "SUBCATEGORIES"; categoryCount?: number; subCategoryCount?: number }
  subCategoryIds?: string[]
  subCategories?: Array<{ id?: string; name?: string; subCategoryId?: string; subCategoryName?: string }>
  products?: Array<{
    id?: string
    productId?: string
    productSnapshot?: { id?: string; name?: string; mediaIds?: string[] } | null
    variants?: Array<{
      id?: string
      productVariantId?: string
      productVariantNameSnapshot?: string | null
      productVariantValueSnapshot?: string | null
      skuSnapshot?: string | null
      barcodeModeSnapshot?: "SHARED" | "UNIQUE" | null
      availableQuantity?: number
      reservedQuantity?: number
      expectedQuantity?: number
      totalScannedQuantity?: number
      missingQuantity?: number
      excessQuantity?: number
      status?: "MISSING" | "MATCHED" | "EXCESS"
      barcodes?: Array<{ barcodeSnapshot?: string | null }>
    }>
  }>
  items?: Array<{
    id?: string
    productVariantId?: string
    productVariantName?: string | null
    productName?: string | null
    sku?: string
    barcode?: string | null
    availableQuantity?: number
    totalStock?: number
    missingStock?: number
    scannedStock?: number
    differenceStock?: number
    status?: "MISSING" | "MATCHED" | "EXCESS" | "DIFFERENT"
    remarks?: string | null
    productVariant?: {
      id?: string
      productId?: string
      inventoryId?: string
      name?: string
      value?: string
      sku?: string
      barcode?: string | null
      imageUrls?: string[]
      inventory?: { availableQuantity?: number }
      product?: {
        id?: string
        name?: string
        category?: { id?: string; name?: string } | null
      } | null
    } | null
  }>
}

export interface PaginatedStockAudits {
  data?: ApiStockAudit[]
  total?: number
  totalAudits?: number
  pages?: number
  currentPage?: number
  itemPerPage?: number
  inProgressCount?: number
  completedCount?: number
  statusCounts?: Partial<Record<AuditStatus, number>>
}

const dateFromAuditCode = (auditCode?: string) => {
  const match = auditCode?.match(/^AUD-(\d{4})(\d{2})(\d{2})-/i)
  return match ? `${match[1]}-${match[2]}-${match[3]}` : undefined
}

export const normalizeApiAudit = (audit: ApiStockAudit): StockAudit => ({
  id: audit.id,
  auditCode: audit.auditCode,
  auditName: audit.name || audit.auditCode || "Unnamed audit",
  status: audit.status || "IN_PROGRESS",
  createdBy: audit.createdBy?.fullName || "-",
  createdByPhone: audit.createdBy?.phone || "",
  updatedBy: audit.updatedBy?.fullName || "-",
  updatedByPhone: audit.updatedBy?.phone || "",
  // The audit list API exposes `createdAt`; retain `createAt` for older
  // responses so missing dates never fall back to today.
  createdAt: audit.createdAt || audit.createAt || dateFromAuditCode(audit.auditCode) || "",
  auditDate: audit.createdAt || audit.createAt || dateFromAuditCode(audit.auditCode),
  completedAt: audit.status === "COMPLETED" ? audit.updatedAt || audit.createdAt || null : null,
  remarks: audit.remarks || "",
  categoryIds: audit.categoryIds || (audit.categoryId ? [audit.categoryId] : audit.category?.id ? [audit.category.id] : []),
  categoryNames: (audit.categories || []).map((category) => category.name || category.categoryName || "").filter(Boolean).concat(audit.category?.name ? [audit.category.name] : []),
  scope: typeof audit.scope === "object" ? (audit.scope?.type || "SELECTED") : audit.scope || ((audit.subCategoryIds?.length || audit.categoryIds?.length || audit.categoryId || audit.category?.id) ? "SELECTED" : "ALL"),
  scopeCategoryCount: typeof audit.scope === "object" ? Number(audit.scope?.categoryCount || 0) : undefined,
  scopeSubCategoryCount: typeof audit.scope === "object" ? Number(audit.scope?.subCategoryCount || 0) : undefined,
  subCategoryIds: audit.subCategoryIds || [],
  subCategoryNames: (audit.subCategories || []).map((subcategory) => subcategory.name || subcategory.subCategoryName || "").filter(Boolean),
  totalItems: Number(audit.totalItems || 0),
  totalProductCount: Number(audit.totalProducts ?? audit.totalProductCount ?? 0),
  matchedItems: Number(audit.matchedItems || 0),
  missingItems: Number(audit.missingItems || 0),
  excessItems: Number(audit.excessItems || 0),
  totalExpectedQuantity: Number(audit.totalExpectedQuantity || 0),
  totalScannedQuantity: Number(audit.totalScannedQuantity || 0),
  items: (audit.items?.length ? audit.items : (audit.products || []).flatMap((product) => (product.variants || []).map((variant) => ({
    id: variant.id,
    productVariantId: variant.productVariantId,
    productVariantName: variant.productVariantNameSnapshot,
    productName: product.productSnapshot?.name,
    sku: variant.skuSnapshot || undefined,
    barcode: variant.barcodes?.[0]?.barcodeSnapshot || undefined,
    availableQuantity: variant.expectedQuantity ?? variant.availableQuantity,
    totalStock: variant.expectedQuantity,
    scannedStock: variant.totalScannedQuantity,
    status: variant.status,
    remarks: undefined,
    productVariant: {
      id: variant.productVariantId,
      productId: product.productId || product.productSnapshot?.id,
      inventoryId: undefined,
      name: variant.productVariantNameSnapshot || undefined,
      value: variant.productVariantValueSnapshot || undefined,
      sku: variant.skuSnapshot || undefined,
      barcode: variant.barcodes?.[0]?.barcodeSnapshot || undefined,
      imageUrls: [],
      inventory: undefined,
      product: { id: product.productId || product.productSnapshot?.id, name: product.productSnapshot?.name },
    },
  })))).map((item) => {
    const systemStock = Number(item.totalStock ?? item.availableQuantity ?? item.productVariant?.inventory?.availableQuantity ?? 0)
    const scannedStock = Number(item.scannedStock || 0)
    const difference = scannedStock - systemStock
    return {
      productId: item.productVariantId || item.id || "",
      parentProductId: item.productVariant?.productId,
      inventoryId: item.productVariant?.inventoryId,
      productName: item.productName || item.productVariant?.product?.name || item.productVariantName || "Unnamed product",
      productImage: item.productVariant?.imageUrls?.[0] || "",
      sku: item.sku || item.productVariant?.sku || "",
      barcode: item.barcode || item.productVariant?.barcode || "",
      variantName: item.productVariant?.name || item.productVariantName || "-",
      variantValue: item.productVariant?.value || "-",
      systemStock,
      scannedStock,
      difference,
      status: item.status === "MATCHED" ? "MATCHED" : item.status === "EXCESS" ? "EXCESS" : item.status === "MISSING" ? "MISSING" : difference > 0 ? "EXCESS" : difference < 0 ? "MISSING" : "MATCHED",
      remark: item.remarks || "",
    }
  }),
})

export const createAuditId = () => `AUD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`

export const getItemStatus = (systemStock: number, scannedStock: number): AuditItemStatus => {
  if (scannedStock === 0 && systemStock > 0) return "NOT_FOUND"
  if (scannedStock === systemStock) return "MATCHED"
  if (scannedStock < systemStock) return "MISSING"
  return "EXCESS"
}

export const buildAuditItem = (item: Omit<AuditItem, "difference" | "status">): AuditItem => {
  const difference = item.scannedStock - item.systemStock
  return {
    ...item,
    difference,
    status: getItemStatus(item.systemStock, item.scannedStock),
  }
}

export const demoAuditItems: AuditItem[] = [
  buildAuditItem({
    productId: "demo-variant-rice-5kg",
    productName: "Premium Rice 5kg",
    productImage: "https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=120&q=80",
    sku: "RICE-5KG",
    barcode: "Unique",
    categoryName: "Grocery",
    variantName: "Pack",
    variantValue: "5kg",
    systemStock: 50,
    scannedStock: 3,
    remark: "",
  }),
  buildAuditItem({
    productId: "demo-variant-tea-500g",
    productName: "Assam Tea 500g",
    productImage: "https://images.unsplash.com/photo-1564890369478-c89ca6d9cde9?auto=format&fit=crop&w=120&q=80",
    sku: "TEA-500",
    barcode: "23432413",
    categoryName: "Beverages",
    variantName: "Pack",
    variantValue: "500g",
    systemStock: 24,
    scannedStock: 4,
    remark: "",
  }),
  buildAuditItem({
    productId: "demo-variant-detergent-1kg",
    productName: "Laundry Detergent 1kg",
    productImage: "",
    sku: "DET-1KG",
    barcode: "Unique",
    categoryName: "Household",
    variantName: "Pouch",
    variantValue: "1kg",
    systemStock: 30,
    scannedStock: 2,
    remark: "",
  }),
]

export const seedAudits: StockAudit[] = [
  {
    id: "AUD-2026-1001",
    auditName: "Monthly Stock Audit - June 2026",
    status: "COMPLETED",
    createdBy: "Demo Admin",
    createdAt: "2026-06-15T09:00:00.000Z",
    auditDate: "2026-06-15",
    categoryIds: [],
    categoryNames: [],
    completedAt: "2026-06-15T12:30:00.000Z",
    remarks: "Routine monthly count.",
    items: [
      buildAuditItem({
        productId: "prd-rice",
        productName: "Premium Rice 5kg",
        productImage: "https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=120&q=80",
        sku: "RICE-5KG",
        barcode: "890100000001",
        systemStock: 50,
        scannedStock: 48,
        remark: "Two bags missing from shelf.",
      }),
      buildAuditItem({
        productId: "prd-tea",
        productName: "Assam Tea 500g",
        productImage: "https://images.unsplash.com/photo-1564890369478-c89ca6d9cde9?auto=format&fit=crop&w=120&q=80",
        sku: "TEA-500",
        barcode: "890100000002",
        systemStock: 24,
        scannedStock: 24,
        remark: "",
      }),
    ],
  },
  {
    id: "AUD-2026-1002",
    auditName: "Front Shelf Audit",
    status: "IN_PROGRESS",
    createdBy: "Demo Admin",
    createdAt: "2026-06-18T08:30:00.000Z",
    auditDate: "2026-06-18",
    categoryIds: [],
    categoryNames: [],
    completedAt: null,
    remarks: "Counting fast moving items.",
    items: demoAuditItems,
  },
]

let auditsStore: StockAudit[] | null = null

const readAudits = () => {
  if (!auditsStore) auditsStore = seedAudits.map((audit) => ({ ...audit }))
  return auditsStore
}

export const getAudits = () => readAudits()

export const getAuditById = (id: string) => readAudits().find((audit) => audit.id === id) || null

export const upsertAudit = (audit: StockAudit) => {
  const audits = readAudits()
  const exists = audits.some((item) => item.id === audit.id)
  const nextAudits = exists ? audits.map((item) => (item.id === audit.id ? audit : item)) : [audit, ...audits]
  auditsStore = nextAudits
  return audit
}

export const getAuditSummary = (audit: Pick<StockAudit, "items">) => ({
  total: audit.items.length,
  matched: audit.items.filter((item) => item.status === "MATCHED").length,
  missing: audit.items.filter((item) => item.status === "MISSING" || item.status === "NOT_FOUND").length,
  excess: audit.items.filter((item) => item.status === "EXCESS").length,
})

export const statusLabel = (status: AuditItemStatus | AuditStatus) =>
  status
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ")

export const itemStatusClassName = (status: AuditItemStatus) => {
  if (status === "MATCHED") return "border-emerald-200 bg-emerald-50 text-emerald-700"
  if (status === "EXCESS") return "border-orange-200 bg-orange-50 text-orange-700"
  return "border-red-200 bg-red-50 text-red-700"
}

export const auditStatusClassName = (status: AuditStatus) =>
  status === "COMPLETED" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : status === "CANCELLED" ? "border-red-200 bg-red-50 text-red-700" : status === "DRAFT" ? "border-slate-200 bg-slate-50 text-slate-700" : "border-blue-200 bg-blue-50 text-blue-700"
