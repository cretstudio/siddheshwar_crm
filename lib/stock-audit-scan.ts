export type StockAuditBarcodeMode = "SHARED" | "UNIQUE" | "MIXED" | null | undefined

export type StockAuditScanPayload = {
  barcode: string
  quantity?: number
}

export function buildStockAuditScanPayload(
  barcode: string,
  enteredQuantity: number,
  barcodeMode: StockAuditBarcodeMode,
  currentScannedQuantity: number | null | undefined,
): StockAuditScanPayload {
  if (barcodeMode === "UNIQUE") return { barcode }

  const quantity = Number.isFinite(enteredQuantity) ? enteredQuantity : 1
  if (barcodeMode === "SHARED") {
    const current = Number.isFinite(Number(currentScannedQuantity)) ? Math.max(0, Number(currentScannedQuantity)) : 0
    return { barcode, quantity: current + quantity }
  }

  return quantity === 1 ? { barcode } : { barcode, quantity }
}
