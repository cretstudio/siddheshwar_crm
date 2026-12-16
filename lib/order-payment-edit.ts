export type EditablePayment = {
  id?: string
  paymentMethod?: string
  paymentType?: string
  transactionId?: string | null
  amount?: string | number
  status?: string
  razorpayOrderId?: string | null
  razorpayPaymentId?: string | null
}
export type PaymentEditableOrder = {
  id: string
  employeeId?: string | null
  salesChannels?: string | null
  billingType?: string | null
  orderStatus?: string | null
  paymentStatus?: string | null
  deliveryStatus?: string | null
  invoiceNumber?: string | null
  invoiceUrl?: string | null
  deliveredAt?: string | null
  paymentMethod?: string | null
  transactionId?: string | null
  selectedPaymentMethod?: string | null
  selectedPaymentReference?: string | null
  selectedBankAccountId?: string | null
  payments?: EditablePayment[]
  bankAccountTransactions?: Array<{
    id?: string
    amount?: string | number
    direction?: string
    type?: string
    bankAccount?: {
      id?: string
      accountNumber?: string | null
      ownerName?: string | null
      handlerName?: string | null
    } | null
  }>
}
const upper = (value?: string | null) => String(value || "").trim().toUpperCase()
export function isPosBillingOrder(order: Pick<PaymentEditableOrder, "salesChannels" | "billingType">) {
  const channel = upper(order.salesChannels)
  const billingType = upper(order.billingType)

  // `OFFLINE` is shared by POS and in-store sales. When the backend provides
  // a billing type, use it as the authoritative discriminator so in-store
  // orders are not sent to the POS-only mutation endpoint.
  if (channel) return ["OFFLINE", "POS", "POS_BILLING"].includes(channel) && (!billingType || billingType === "POS_BILLING")
  return billingType === "POS_BILLING"
}

export function canOfferPosPaymentActions(order: Omit<PaymentEditableOrder, "id">) {
  return isPosBillingOrder(order)
}
export function getCurrentPaymentSelection(order: Partial<PaymentEditableOrder>) {
  const selectedMethod = upper(order.selectedPaymentMethod)
  if (selectedMethod) {
    return { method: selectedMethod, reference: order.selectedPaymentReference?.trim() || null }
  }

  const payments = order.payments || []
  const settled = payments.filter((payment) => ["PAID", "SUCCESS", "COMPLETED", "CAPTURED"].includes(upper(payment.status)))
  const recorded = settled.find((payment) => ["CASH", "UPI", "CARD"].includes(upper(payment.paymentMethod || payment.paymentType)))
    || settled[0]
    || payments.find((payment) => !["FAILED", "CANCELLED", "REFUNDED"].includes(upper(payment.status)))
    || payments[0]
  return {
    method: upper(order.paymentMethod || recorded?.paymentMethod || recorded?.paymentType) || null,
    reference: String(order.transactionId || recorded?.transactionId || "").trim() || null,
  }
}

export function getCurrentPaymentBankAccountId(order: Partial<PaymentEditableOrder>) {
  const selected = order.selectedBankAccountId?.trim()
  if (selected) return selected

  const accounts = new Set((order.bankAccountTransactions || [])
    .filter((transaction) => transaction.direction === "CREDIT" && transaction.type === "POS_PAYMENT")
    .flatMap((transaction) => transaction.bankAccount?.id?.trim() || []))

  return accounts.size === 1 ? accounts.values().next().value ?? null : null
}
export function buildPaymentSelection(method: string, reference: string) {
  if (!["CASH", "UPI", "CARD"].includes(method)) throw new Error("Select Cash, UPI or Card.")
  const transactionId = reference.trim()
  if (transactionId.length > 150) throw new Error("Transaction reference must be at most 150 characters.")
  return { action: "UPDATE_PAYMENT_METHOD", paymentMethod: method, ...(transactionId ? { transactionId } : {}) }
}
export function buildPaymentReset() {
  return { action: "RESET_PAYMENT" as const }
}
