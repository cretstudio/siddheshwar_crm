export type NotifyMeListSort =
  | "a_to_z"
  | "z_to_a"
  | "new_to_old"
  | "old_to_new"
  | "highest_to_lowest"
  | "lowest_to_highest"
export type NotifyMeDetailSort = "new_to_old" | "old_to_new"

export type NotifyMeVariant = {
  id: string
  productId: string
  productName: string
  variantName: string
  sku: string
  imageUrl: string
  requestCount: number
}

export type NotifyMeRequest = {
  id: string
  customerName: string
  mobile: string
  email: string
  notified: boolean
  requestedAt: string
  notifiedAt: string
}

type UnknownRecord = Record<string, unknown>

const asRecord = (value: unknown): UnknownRecord =>
  value && typeof value === "object" && !Array.isArray(value) ? value as UnknownRecord : {}

const asString = (...values: unknown[]) => {
  const value = values.find((entry) => typeof entry === "string" && entry.trim())
  return typeof value === "string" ? value.trim() : ""
}

const asNumber = (...values: unknown[]) => {
  const value = values.find((entry) => Number.isFinite(Number(entry)))
  return value === undefined ? 0 : Number(value)
}

const firstArray = (record: UnknownRecord, keys: string[]) => {
  for (const key of keys) {
    if (Array.isArray(record[key])) return record[key] as unknown[]
  }
  return []
}

const getPayload = (response: unknown) => {
  const root = asRecord(response)
  return Object.keys(asRecord(root.data)).length ? asRecord(root.data) : root
}

const getImageUrl = (variant: UnknownRecord, item: UnknownRecord, product: UnknownRecord) => {
  const variantMedia = firstArray(variant, ["mediaVarient", "mediaVariant", "media"])
  const productMedia = firstArray(product, ["media", "mediaProduct", "images"])
  const imageUrls = firstArray(variant, ["imageUrls"])
  const media = asRecord(variantMedia[0])
  const fallbackMedia = asRecord(productMedia[0])
  return asString(
    item.productVariantImageUrl,
    media.mediaUrl,
    media.imageUrl,
    media.url,
    imageUrls[0],
    variant.image,
    variant.imageUrl,
    item.productImageUrl,
    item.imageUrl,
    fallbackMedia.mediaUrl,
    fallbackMedia.imageUrl,
    fallbackMedia.url,
    product.imageUrl,
  )
}

export function normalizeNotifyMeVariant(value: unknown): NotifyMeVariant {
  const item = asRecord(value)
  const variant = Object.keys(asRecord(item.productVariant)).length
    ? asRecord(item.productVariant)
    : Object.keys(asRecord(item.variant)).length
      ? asRecord(item.variant)
      : item
  const product = Object.keys(asRecord(variant.product)).length
    ? asRecord(variant.product)
    : asRecord(item.product)
  const variantName = [
    asString(variant.name, item.variantName, item.productVariantName),
    asString(variant.value, item.variantValue, item.productVariantValue),
  ].filter(Boolean).join(" - ")
  const displayVariantName = /^standard(?:\s*[:\-]\s*standard)?$/i.test(variantName)
    ? "Standard"
    : variantName

  return {
    id: asString(item.productVariantId, variant.id, variant._id, item.variantId, item.id),
    productId: asString(product.id, product._id, variant.productId, item.productId),
    productName: asString(product.name, item.productName, variant.productName, "Unnamed product"),
    variantName: displayVariantName || "Standard",
    sku: asString(variant.sku, item.sku),
    imageUrl: getImageUrl(variant, item, product),
    requestCount: asNumber(item.queryCount, item.requestCount, item.notifyMeCount, item.totalQueries, item.count),
  }
}

export function normalizeNotifyMeList(response: unknown) {
  const root = asRecord(response)
  const payload = getPayload(response)
  const pagination = Object.keys(asRecord(payload.pagination)).length
    ? asRecord(payload.pagination)
    : asRecord(root.pagination)
  const rows = Array.isArray(root.data)
    ? root.data
    : firstArray(payload, ["product", "productVariants", "variants", "notifyMe", "items", "results"])

  return {
    items: rows.map(normalizeNotifyMeVariant).filter((item) => item.id),
    total: asNumber(payload.total, payload.totalItems, root.total, pagination.total, rows.length),
    pages: Math.max(1, asNumber(payload.pages, payload.totalPages, root.pages, pagination.pages, pagination.totalPages, 1)),
  }
}

const getCustomerName = (request: UnknownRecord, customer: UnknownRecord) => {
  const combinedName = [asString(customer.firstName), asString(customer.lastName)].filter(Boolean).join(" ")
  return asString(request.name, request.customerName, customer.name, combinedName, "Unknown customer")
}

export function normalizeNotifyMeRequest(value: unknown, index = 0): NotifyMeRequest {
  const request = asRecord(value)
  const customer = Object.keys(asRecord(request.user)).length
    ? asRecord(request.user)
    : Object.keys(asRecord(request.customer)).length
      ? asRecord(request.customer)
      : asRecord(request.userDetails)
  const status = asString(request.status).toUpperCase()

  return {
    id: asString(request.notifyID, request.notifyId, request.id, request._id, request.notifyMeId, customer.id, `request-${index + 1}`),
    customerName: getCustomerName(request, customer),
    mobile: asString(request.mobile, request.phone, request.phoneNumber, customer.mobile, customer.phone, customer.phoneNumber),
    email: asString(request.email, customer.email),
    notified: request.isNotified === true || request.notified === true || status === "NOTIFIED",
    requestedAt: asString(request.createdAt, request.requestedAt, request.created_at),
    notifiedAt: asString(request.notifiedAt, request.notified_at),
  }
}

export function normalizeNotifyMeDetail(response: unknown) {
  const root = asRecord(response)
  const payload = getPayload(response)
  const rows = Array.isArray(root.data)
    ? root.data
    : firstArray(payload, ["notifyMeQueries", "queries", "requests", "notifyMe", "items", "results"])
  const rawVariant = payload.productVariant ?? payload.variant ?? root.productVariant ?? root.variant

  return {
    variant: rawVariant ? normalizeNotifyMeVariant({ productVariant: rawVariant }) : null,
    requests: rows.map(normalizeNotifyMeRequest),
    total: asNumber(payload.total, payload.totalItems, root.total, rows.length),
    pages: Math.max(1, asNumber(payload.pages, payload.totalPages, root.pages, 1)),
  }
}

export const getLatestNotifyMeRequestDate = (response: unknown) =>
  normalizeNotifyMeDetail(response).requests[0]?.requestedAt ?? ""

export function buildNotifyMeListUrl({
  page,
  itemPerPage,
  sortBy,
}: {
  page: number
  itemPerPage: number
  sortBy: NotifyMeListSort
}) {
  const query = new URLSearchParams({ page: String(page), itemPerPage: String(itemPerPage), sortBy })
  return `/v1/notify-me?${query}`
}

export function buildNotifyMeDetailUrl(
  productVariantId: string,
  { page, itemPerPage, sortBy }: { page: number; itemPerPage: number; sortBy: NotifyMeDetailSort },
) {
  const query = new URLSearchParams({ page: String(page), itemPerPage: String(itemPerPage), sortBy })
  return `/v1/notify-me/${encodeURIComponent(productVariantId)}?${query}`
}

export const getNotifyMeMarkNotifiedUrl = (notifyId: string) =>
  `/v1/notify-me/${encodeURIComponent(notifyId)}/mark-notified`
