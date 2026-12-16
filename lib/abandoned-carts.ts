import { formatDisplayDateTime } from "./date.ts"

export type AbandonedCartsQuery = {
  page: number
  itemPerPage: number
  search?: string
  abandonedSinceFrom?: string
  abandonedSinceTo?: string
}

export type AbandonedCartItem = {
  cartItemId: string
  productId: string
  productVariantId: string
  productName: string
  productVariantName: string
  sku: string
  imageUrl: string
  quantity: string
  unitPrice: string
  lineTotal: string
}

export function productDetailHref(productId: string) {
  const normalizedId = productId.trim()
  return normalizedId ? `/products/${encodeURIComponent(normalizedId)}` : null
}

export function buildAbandonedCartsQuery({
  page,
  itemPerPage,
  search = "",
  abandonedSinceFrom = "",
  abandonedSinceTo = "",
}: AbandonedCartsQuery) {
  const query = new URLSearchParams({
    page: String(page),
    itemPerPage: String(itemPerPage),
  })
  const normalizedSearch = search.trim()
  if (normalizedSearch) query.set("search", normalizedSearch)
  if (abandonedSinceFrom) query.set("abandonedSinceFrom", abandonedSinceFrom)
  if (abandonedSinceTo) query.set("abandonedSinceTo", abandonedSinceTo)
  return query
}

export function formatCartQuantity(value: string | number) {
  const quantity = Number(value)
  return Number.isFinite(quantity)
    ? new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(quantity)
    : "0"
}

export function formatCartMoney(value: string | number, currency = "INR") {
  const amount = Number(value)
  const normalizedAmount = Number.isFinite(amount) ? amount : 0
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency || "INR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(normalizedAmount)
  } catch {
    return `${currency || "INR"} ${normalizedAmount.toFixed(2)}`
  }
}

export function formatAbandonedDateTime(value: string) {
  return formatDisplayDateTime(value, "Unavailable")
}
