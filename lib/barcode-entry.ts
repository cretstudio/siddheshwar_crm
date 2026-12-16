export type BarcodeSearchResult = {
  barcode: string
  type: "SHARED" | "UNIQUE_UNIT"
  status: "ACTIVE"
  productVariantId: string
  productName: string
  variantName: string
  variantDetails: {
    sku: string
    value: string
    barcodeMode: "SHARED" | "UNIQUE"
  }
  variantSellingPrice: number
}

const clean = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim()

const nonNegativeNumber = (value: unknown) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0
}

/** Normalizes the minimal records returned by GET /v1/barcodes. */
export function normalizeBarcodeSearchResponse(value: unknown): BarcodeSearchResult[] {
  if (!value || typeof value !== "object") return []
  const envelope = value as Record<string, unknown>
  const nested = envelope.data && typeof envelope.data === "object" && !Array.isArray(envelope.data)
    ? envelope.data as Record<string, unknown>
    : undefined
  const rows = Array.isArray(envelope.barcodes)
    ? envelope.barcodes
    : Array.isArray(nested?.barcodes)
      ? nested.barcodes
      : Array.isArray(envelope.data)
        ? envelope.data
        : []

  const seen = new Set<string>()
  const results: BarcodeSearchResult[] = []
  for (const row of rows) {
    if (!row || typeof row !== "object") continue
    const record = row as Record<string, unknown>
    const barcode = clean(record.barcode ?? record.value)
    const productVariantId = clean(record.productVariantId)
    const status = clean(record.status).toUpperCase()
    const type = clean(record.type).toUpperCase()
    const details = record.variantDetails && typeof record.variantDetails === "object"
      ? record.variantDetails as Record<string, unknown>
      : {}
    const key = `${barcode}|${productVariantId}`
    if (
      !barcode ||
      !productVariantId ||
      status !== "ACTIVE" ||
      (type !== "SHARED" && type !== "UNIQUE_UNIT") ||
      seen.has(key)
    ) continue

    seen.add(key)
    results.push({
      barcode,
      productVariantId,
      status: "ACTIVE",
      type,
      productName: clean(record.productName) || "Unnamed product",
      variantName: clean(record.variantName),
      variantDetails: {
        sku: clean(details.sku),
        value: clean(details.value),
        barcodeMode: clean(details.barcodeMode).toUpperCase() === "UNIQUE"
          ? "UNIQUE"
          : type === "UNIQUE_UNIT"
            ? "UNIQUE"
            : "SHARED",
      },
      variantSellingPrice: nonNegativeNumber(record.variantSellingPrice),
    })
  }

  return results
}

export function parseBarcodePrintQuantity(value: string, availableStock?: number) {
  const normalized = value.trim()
  if (!/^\d+$/.test(normalized) || Number(normalized) < 1) {
    return { quantity: 0, error: "Quantity must be at least 1." }
  }

  const quantity = Number(normalized)
  if (availableStock !== undefined && Number.isFinite(availableStock)) {
    const maximum = Math.max(0, Math.trunc(availableStock))
    if (quantity > maximum) {
      return {
        quantity,
        error: `Quantity cannot exceed available stock (${maximum}).`,
      }
    }
  }

  return { quantity, error: "" }
}
