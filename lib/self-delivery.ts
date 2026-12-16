type SelfDeliverySource = {
  is2HoursDelivery?: boolean | string | null
  orderStatus?: string | null
  deliveryStatus?: string | null
}

export type SelfDeliveryPaymentSource = {
  paymentType?: string | null
  paymentMethod?: string | null
  paymentStatus?: string | null
  payments?: Array<{ paymentType?: string | null; paymentMethod?: string | null; status?: string | null }> | null
}

const normalize = (value?: string | null) => String(value || "").trim().toUpperCase()

export function requiresSelfDeliveryCollectionAccount(order: SelfDeliveryPaymentSource) {
  if (normalize(order.paymentType) === "COD") return true
  if (order.payments?.length) {
    return order.payments.some((payment) =>
      normalize(payment.paymentType) === "COD" || normalize(payment.paymentMethod) === "COD",
    )
  }
  return normalize(order.paymentMethod) === "COD"
}

export function buildSelfDeliveryCompletionPayload(order: SelfDeliveryPaymentSource, bankAccountId: string) {
  if (!requiresSelfDeliveryCollectionAccount(order)) return {}
  const accountId = bankAccountId.trim()
  return accountId ? { bankAccountId: accountId } : null
}

export function isActiveSelfDelivery(order: SelfDeliverySource) {
  const isTwoHour =
    order.is2HoursDelivery === true ||
    String(order.is2HoursDelivery || "").toLowerCase() === "true"

  return (
    isTwoHour &&
    normalize(order.orderStatus) === "PROCESSING" &&
    normalize(order.deliveryStatus) === "OUT_FOR_DELIVERY"
  )
}

export function buildSelfDeliveryOrdersPath({
  page,
  itemPerPage,
  search = "",
}: {
  page: number
  itemPerPage: number
  search?: string
}) {
  const params = new URLSearchParams({
    page: String(page),
    itemPerPage: String(itemPerPage),
    is2HoursDelivery: "true",
    deliveryStatus: "OUT_FOR_DELIVERY",
  })
  if (search.trim()) params.set("search", search.trim())
  return `/v1/orders?${params.toString()}`
}
