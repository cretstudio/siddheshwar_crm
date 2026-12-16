export const ORDER_PAYMENT_FILTER_OPTIONS = [
  { value: "pending", label: "Pending" },
  { value: "paymentInitialized", label: "Payment Initialized" },
  { value: "paymentAuthorized", label: "Payment Authorized" },
  { value: "paymentCaptured", label: "Payment Captured" },
  { value: "paid", label: "Paid" },
  { value: "failed", label: "Failed" },
  { value: "refundInitiated", label: "Refund Initiated" },
  { value: "partiallyRefunded", label: "Partially Refunded" },
  { value: "refunded", label: "Refunded" },
  { value: "refundFailed", label: "Refund Failed" },
] as const

export type ApiPaymentStatusFilter = (typeof ORDER_PAYMENT_FILTER_OPTIONS)[number]["value"]
export type OrderPaymentDisplayStatus =
  | "PENDING"
  | "PAYMENT_INITIALIZED"
  | "PAYMENT_AUTHORIZED"
  | "PAYMENT_CAPTURED"
  | "PAID"
  | "FAILED"
  | "REFUND_INITIATED"
  | "PARTIALLY_REFUNDED"
  | "REFUNDED"
  | "REFUND_FAILED"

const PAYMENT_DISPLAY_STATUS: Record<ApiPaymentStatusFilter, OrderPaymentDisplayStatus> = {
  pending: "PENDING",
  paymentInitialized: "PAYMENT_INITIALIZED",
  paymentAuthorized: "PAYMENT_AUTHORIZED",
  paymentCaptured: "PAYMENT_CAPTURED",
  paid: "PAID",
  failed: "FAILED",
  refundInitiated: "REFUND_INITIATED",
  partiallyRefunded: "PARTIALLY_REFUNDED",
  refunded: "REFUNDED",
  refundFailed: "REFUND_FAILED",
}

export function normalizeOrderPaymentStatus(value?: string): OrderPaymentDisplayStatus {
  const match = ORDER_PAYMENT_FILTER_OPTIONS.find((option) => option.value.toLowerCase() === String(value || "").toLowerCase())
  return match ? PAYMENT_DISPLAY_STATUS[match.value] : "PENDING"
}

const PAYMENT_FILTER_VALUES = new Set(ORDER_PAYMENT_FILTER_OPTIONS.map((option) => option.value))
const LEGACY_PAYMENT_FILTERS: Record<string, ApiPaymentStatusFilter> = {
  PAID: "paid",
  PENDING: "pending",
  FAILED: "failed",
  REFUNDED: "refunded",
}

export function normalizePaymentFilter(value: string): "ALL" | ApiPaymentStatusFilter {
  if (value === "ALL") return "ALL"
  if (value in LEGACY_PAYMENT_FILTERS) return LEGACY_PAYMENT_FILTERS[value]
  return PAYMENT_FILTER_VALUES.has(value as ApiPaymentStatusFilter)
    ? value as ApiPaymentStatusFilter
    : "ALL"
}

export const ORDER_STATUS_FILTER_OPTIONS = [
  { value: "PENDING", label: "Pending" },
  { value: "PLACED", label: "Placed" },
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLATION_REQUESTED", label: "Cancellation Requested" },
  { value: "PROCESSING", label: "Processing" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "RETURN_REQUESTED", label: "Return Requested" },
  { value: "RETURNED", label: "Returned" },
  { value: "PARTIALLY_RETURNED", label: "Partially Returned" },
  { value: "REFUNDED", label: "Refunded" },
  { value: "EXCHANGED", label: "Exchanged" },
] as const

export type ApiOrderStatusFilter = (typeof ORDER_STATUS_FILTER_OPTIONS)[number]["value"]
export type DeliveryTypeFilter = "ALL" | "STANDARD" | "2HOURS"

export function deliveryTypeValue(value: DeliveryTypeFilter) {
  if (value === "2HOURS") return true
  if (value === "STANDARD") return false
  return undefined
}

