type PriceValue = string | number | null | undefined

type ProductSnapshot = {
  productName?: string | null
  productVariantSKU?: string | null
  productVariantName?: string | null
  productVariantValue?: string | null
  unit?: string | null
  unitType?: string | null
  costPrice?: PriceValue
  sellingPrice?: PriceValue
  compareAtPrice?: PriceValue
  weight?: PriceValue
  length?: PriceValue
  width?: PriceValue
  height?: PriceValue
  HSN?: string | null
  hsn?: string | null
  imageUrl?: string | null
  productImage?: string | null
  images?: Array<{ imageUrl?: string | null; mediaUrl?: string | null; publicUrl?: string | null }> | null
}

type ProductVariant = {
  name?: string | null
  value?: string | null
  sku?: string | null
  unit?: string | null
  unitType?: string | null
  costPrice?: PriceValue
  sellingPrice?: PriceValue
  compareAtPrice?: PriceValue
  weight?: PriceValue
  length?: PriceValue
  width?: PriceValue
  height?: PriceValue
  image?: string | null
  imageUrl?: string | null
  imageUrls?: string[] | null
  mediaVarient?: Array<{ imageUrl?: string | null; mediaUrl?: string | null; publicUrl?: string | null }> | null
  product?: {
    name?: string | null
    HSN?: string | null
    hsn?: string | null
    imageUrl?: string | null
    images?: Array<{ imageUrl?: string | null; mediaUrl?: string | null; publicUrl?: string | null }> | null
    media?: Array<{ imageUrl?: string | null; mediaUrl?: string | null; publicUrl?: string | null; isThumbnail?: boolean }> | null
  } | null
}

type OrderItemSource = {
  price?: PriceValue
  productImage?: string | null
  variantImage?: string | null
  productSnapshot?: ProductSnapshot | null
  productVariant?: ProductVariant | null
}

type GiftWrapSource = {
  giftWrap?: boolean | null
  giftMessage?: string | null
  giftWrapCharge?: PriceValue
  giftWraps?: Array<{ id?: string; giftMessage?: string | null; charge?: PriceValue }> | null
}

type ShippingAddress = {
  address?: string | null
  addressLine1?: string | null
  addressLine2?: string | null
  landmark?: string | null
  city?: string | null
  state?: string | null
  postalCode?: string | null
  country?: string | null
}

type DeliverySource = {
  deliveryStatus?: string | null
  salesChannels?: string | null
  is2HoursDelivery?: boolean | null
  shipments?: unknown[] | null
}

type ShipmentSource = {
  provider?: unknown
  status?: unknown
  rawStatus?: unknown
  statusUpdatedAt?: unknown
  paymentMode?: unknown
  totalAmount?: unknown
  awbNumber?: unknown
  trackingUrl?: unknown
}

type PaymentSource = { paymentMethod?: string | null; paymentType?: string | null; amount?: PriceValue }
type AmountSource = { amount?: PriceValue }
type PaymentAttempt = AmountSource & { status?: string | null }

// Refunds are tracked separately. These statuses represent money originally collected.
const collectedPaymentStatuses = new Set([
  "paid", "paymentcaptured", "refundinitiated", "partiallyrefunded", "refunded", "refundfailed",
  "captured", "success", "completed",
])

const normalized = (value: unknown) => value === null || value === undefined ? "" : String(value).trim()

const displayValue = (value: unknown) => normalized(value) || "N/A"

const comparableAmount = (value: PriceValue) => {
  if (value === null || value === undefined || String(value).trim() === "") return null
  const amount = Number(value)
  return Number.isFinite(amount) ? amount : null
}

const isCollectedPayment = (payment: PaymentAttempt) =>
  collectedPaymentStatuses.has(normalized(payment.status).toLowerCase())

export function getTotalCollected(payments: PaymentAttempt[], unrecordedWalletAmount: number) {
  return payments.reduce((total, payment) => (
    isCollectedPayment(payment) ? total + (comparableAmount(payment.amount) ?? 0) : total
  ), unrecordedWalletAmount)
}

export function matchReceivedTransactionsToPayments<
  Transaction extends AmountSource,
>(payments: PaymentAttempt[], transactions: Transaction[]) {
  const unmatchedTransactions = [...transactions]

  return payments.map((payment) => {
    if (!isCollectedPayment(payment)) return null
    const paymentAmount = comparableAmount(payment.amount)
    if (paymentAmount === null) return null

    const matchIndex = unmatchedTransactions.findIndex(
      (transaction) => comparableAmount(transaction.amount) === paymentAmount,
    )
    if (matchIndex < 0) return null

    return unmatchedTransactions.splice(matchIndex, 1)[0] || null
  })
}

const formatUnit = (unit?: string | null, unitType?: string | null) => {
  const displayUnit = normalized(unit)
  const displayType = normalized(unitType)
  if (displayUnit && displayType) return `${displayUnit} (${displayType})`
  return displayUnit || displayType || "N/A"
}

const formatDimensions = (length?: PriceValue, width?: PriceValue, height?: PriceValue) => {
  const parts = [["L", length], ["W", width], ["H", height]] as const
  const values = parts.flatMap(([label, value]) => normalized(value) ? [`${label} ${normalized(value)}`] : [])
  return values.join(" × ") || "N/A"
}

export function getOrderItemDisplayDetails(item: OrderItemSource) {
  const snapshot = item.productSnapshot || {}
  const variant = item.productVariant || {}
  const snapshotVariant = [normalized(snapshot.productVariantName), normalized(snapshot.productVariantValue)].filter(Boolean).join(" · ")
  const liveVariant = [normalized(variant.name), normalized(variant.value)].filter(Boolean).join(" · ")

  return {
    productName: normalized(snapshot.productName) || normalized(variant.product?.name) || "Product",
    sku: normalized(snapshot.productVariantSKU) || normalized(variant.sku) || "N/A",
    variant: snapshotVariant || liveVariant || "N/A",
    hsn: normalized(snapshot.HSN ?? snapshot.hsn) || normalized(variant.product?.HSN ?? variant.product?.hsn) || "N/A",
    unit: formatUnit(snapshot.unit ?? variant.unit, snapshot.unitType ?? variant.unitType),
    weight: displayValue(snapshot.weight ?? variant.weight),
    dimensions: formatDimensions(snapshot.length ?? variant.length, snapshot.width ?? variant.width, snapshot.height ?? variant.height),
    costPrice: snapshot.costPrice ?? variant.costPrice,
    sellingPrice: snapshot.sellingPrice ?? variant.sellingPrice ?? item.price,
    compareAtPrice: snapshot.compareAtPrice ?? variant.compareAtPrice,
  }
}

export function getOrderItemImageUrl(item: OrderItemSource) {
  const snapshot = item.productSnapshot || {}
  const variant = item.productVariant || {}
  const product = variant.product || {}
  const thumbnail = product.media?.find((media) => media.isThumbnail)
  const candidates = [
    item.variantImage,
    item.productImage,
    snapshot.imageUrl,
    snapshot.productImage,
    snapshot.images?.[0]?.imageUrl,
    snapshot.images?.[0]?.mediaUrl,
    snapshot.images?.[0]?.publicUrl,
    variant.imageUrl,
    variant.image,
    variant.imageUrls?.[0],
    variant.mediaVarient?.[0]?.imageUrl,
    variant.mediaVarient?.[0]?.mediaUrl,
    variant.mediaVarient?.[0]?.publicUrl,
    thumbnail?.imageUrl,
    thumbnail?.mediaUrl,
    thumbnail?.publicUrl,
    product.imageUrl,
    product.images?.[0]?.imageUrl,
    product.images?.[0]?.mediaUrl,
    product.images?.[0]?.publicUrl,
    product.media?.[0]?.imageUrl,
    product.media?.[0]?.mediaUrl,
    product.media?.[0]?.publicUrl,
  ]
  return candidates.map(normalized).find(Boolean) || ""
}

export function getGiftWrapDetails(item: GiftWrapSource) {
  if (item.giftWraps?.length) {
    return item.giftWraps.map((wrap, index) => ({
      id: wrap.id || `gift-${index + 1}`,
      message: normalized(wrap.giftMessage),
      charge: wrap.charge,
    }))
  }

  const legacyMessage = normalized(item.giftMessage)
  return legacyMessage ? [{ id: "legacy", message: legacyMessage, charge: item.giftWrapCharge }] : []
}

export function hasOrderGiftWrap(items: GiftWrapSource[]) {
  return items.some(
    (item) =>
      item.giftWrap === true ||
      Boolean(item.giftWraps?.length) ||
      Number(item.giftWrapCharge) > 0,
  )
}

export function formatShippingAddress(address?: ShippingAddress | null) {
  if (!address) return ""
  const legacyAddress = normalized(address.address)
  const stateAndPostalCode = [normalized(address.state), normalized(address.postalCode)].filter(Boolean).join(" ")
  const structuredAddress = [
    address.addressLine1,
    address.addressLine2,
    address.landmark,
    address.city,
    stateAndPostalCode,
    address.country,
  ].map(normalized).filter(Boolean).join(", ")
  return structuredAddress || legacyAddress
}

export function shouldShowDeliveryStatus(order: DeliverySource) {
  return Boolean(
    normalized(order.deliveryStatus) ||
    normalized(order.salesChannels).toUpperCase() === "ONLINE" ||
    order.is2HoursDelivery ||
    order.shipments?.length
  )
}

export function shouldShowBillingType(salesChannel?: string | null) {
  return normalized(salesChannel).toUpperCase() !== "ONLINE"
}

export function shouldShowOrderLifecycleStatuses(salesChannel?: string | null) {
  return !["OFFLINE", "POS", "POS_BILLING"].includes(
    normalized(salesChannel).toUpperCase(),
  )
}

export function getShipmentDisplayDetails(shipment: ShipmentSource) {
  return {
    provider: normalized(shipment.provider),
    status: normalized(shipment.status),
    rawStatus: normalized(shipment.rawStatus),
    statusUpdatedAt: normalized(shipment.statusUpdatedAt),
    paymentMode: normalized(shipment.paymentMode),
    totalAmount: shipment.totalAmount,
    awbNumber: normalized(shipment.awbNumber),
    trackingUrl: normalized(shipment.trackingUrl),
  }
}

export function getUnrecordedWalletAmount(payments: PaymentSource[], walletAmount?: PriceValue) {
  const hasWalletPayment = payments.some((payment) => normalized(payment.paymentMethod || payment.paymentType).toUpperCase().includes("WALLET"))
  return hasWalletPayment ? 0 : Number(walletAmount) || 0
}
