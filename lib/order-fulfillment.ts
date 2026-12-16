type PaymentSource = {
  paymentType?: string | null
  paymentMethod?: string | null
  paymentMethods?: Array<string | null | undefined> | null
}

type FulfillmentSource = PaymentSource & {
  fulfillmentMethod?: string | null
  is2HoursDelivery?: boolean | string | null
  paymentStatus?: string | null
  orderStatus?: string | null
  deliveryStatus?: string | null
  shipments?: unknown[] | null
}

type CreateFulfillmentPayloadInput = {
  is2HoursDelivery?: boolean
  isStorePickup?: boolean
  width?: number
  height?: number
  weight?: number
  salesRepresentativeId?: string
  leadSourceIds?: string[]
  bankAccountId?: string
}

export type CreateFulfillmentPayload = {
  width?: number
  height?: number
  weight?: number
  salesRepresentativeId?: string
  leadSourceIds?: string[]
  bankAccountId?: string
}

const normalize = (value?: string | null) => String(value || "").trim().toUpperCase()

const TERMINAL_ORDER_STATUSES = new Set([
  "CANCELLED",
  "DELIVERED",
  "COMPLETED",
  "RETURNED",
  "REFUNDED",
])

const FULFILLMENT_ORDER_STATUSES = new Set([
  "PROCESSING",
  "PACKED",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "COMPLETED",
])

export function isCashOnDelivery(source: PaymentSource) {
  const methods = [
    source.paymentType,
    source.paymentMethod,
    ...(source.paymentMethods || []),
  ]

  return methods.some((method) => normalize(method) === "COD")
}

export function buildCreateFulfillmentPayload({
  is2HoursDelivery = false,
  isStorePickup = false,
  width,
  height,
  weight,
  salesRepresentativeId,
  leadSourceIds = [],
  bankAccountId,
}: CreateFulfillmentPayloadInput): CreateFulfillmentPayload {
  const payload: CreateFulfillmentPayload = {}

  if (!is2HoursDelivery && !isStorePickup) {
    if (width !== undefined) payload.width = width
    if (height !== undefined) payload.height = height
    if (weight !== undefined) payload.weight = weight
  }

  const representativeId = salesRepresentativeId?.trim()
  if (representativeId) payload.salesRepresentativeId = representativeId

  const sourceIds = [...new Set(leadSourceIds.map((id) => id.trim()).filter(Boolean))]
  if (sourceIds.length) payload.leadSourceIds = sourceIds

  const accountId = bankAccountId?.trim()
  if (isStorePickup && accountId) payload.bankAccountId = accountId

  return payload
}

export function getOrderFulfillmentState(source: FulfillmentSource) {
  const orderStatus = normalize(source.orderStatus)
  const deliveryStatus = normalize(source.deliveryStatus)
  const cod = isCashOnDelivery(source)
  const isStorePickup = normalize(source.fulfillmentMethod) === "STORE_PICKUP"
  const isManualDelivery =
    source.is2HoursDelivery === true ||
    String(source.is2HoursDelivery || "").toLowerCase() === "true"
  const hasShipment = Boolean(source.shipments?.length)
  const hasDeliveryProgress = Boolean(
    deliveryStatus && deliveryStatus !== "NOT_CREATED",
  )
  const hasFulfillment =
    hasShipment ||
    hasDeliveryProgress ||
    FULFILLMENT_ORDER_STATUSES.has(orderStatus)
  const isTerminal = TERMINAL_ORDER_STATUSES.has(orderStatus)
  const requiresDecision = cod && orderStatus === "PLACED" && !hasFulfillment
  const canStartFromStatus =
    orderStatus === "PLACED" || orderStatus === "CONFIRMED"

  return {
    isCod: cod,
    isStorePickup,
    isManualDelivery,
    requiresPackageDimensions: !isManualDelivery,
    requiresDecision,
    hasFulfillment,
    canCreateFulfillment:
      !isTerminal && !hasFulfillment && canStartFromStatus,
    canOpenShippingLabel: hasFulfillment && !isManualDelivery && !isStorePickup,
  }
}

export function needsOrderFulfillment(source: FulfillmentSource) {
  return getOrderFulfillmentState(source).canCreateFulfillment
}
