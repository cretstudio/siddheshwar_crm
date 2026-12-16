export type ApiInventoryStockStatus = "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK"

type InventoryStockSource = {
  status?: ApiInventoryStockStatus | string | null
  currentStock?: number | null
  lowStockVariantCount?: number | null
  minStockLevel?: number | null
}

export type InventoryStockDisplay = {
  label: "In Stock" | "Low" | "Out of Stock"
  value: "in-stock" | "low-stock" | "out-of-stock"
  variant: "default" | "secondary" | "destructive"
}

const API_STATUS_DISPLAY: Record<ApiInventoryStockStatus, InventoryStockDisplay> = {
  IN_STOCK: { label: "In Stock", value: "in-stock", variant: "default" },
  LOW_STOCK: { label: "Low", value: "low-stock", variant: "secondary" },
  OUT_OF_STOCK: { label: "Out of Stock", value: "out-of-stock", variant: "destructive" },
}

export function resolveInventoryStockStatus(source: InventoryStockSource): InventoryStockDisplay {
  const apiStatus = String(source.status || "").toUpperCase() as ApiInventoryStockStatus
  if (apiStatus in API_STATUS_DISPLAY) return API_STATUS_DISPLAY[apiStatus]

  const currentStock = Number(source.currentStock) || 0
  if (currentStock === 0) return API_STATUS_DISPLAY.OUT_OF_STOCK
  if (Number(source.lowStockVariantCount) > 0 || currentStock <= (Number(source.minStockLevel) || 0)) {
    return API_STATUS_DISPLAY.LOW_STOCK
  }
  return API_STATUS_DISPLAY.IN_STOCK
}
