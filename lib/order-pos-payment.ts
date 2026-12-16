export type PosPaymentMethod = "CASH" | "UPI" | "CARD"

type PendingOfflineOrder = {
  salesChannels?: string | null
  billingType?: string | null
  orderStatus?: string | null
  paymentStatus?: string | null
  deliveryStatus?: string | null
}

export type PosRecordPaymentInput = {
  total: number
  paymentMethod?: PosPaymentMethod | ""
  transactionId?: string
  splitPayment?: boolean
  cashAmount?: number
  upiAmount?: number
  cardAmount?: number
  bankAccountId?: string
  upiBankAccountId?: string
  cardBankAccountId?: string
  upiTransactionId?: string
  cardTransactionId?: string
  walletAmount?: number
  customerName?: string
  mobileNumber?: string
}

type PosRecordPaymentPayload = {
  customerName?: string
  mobileNumber?: string
  walletAmount?: number
  paymentMethod?: PosPaymentMethod
  transactionId?: string
  isSplitPayment?: true
  cashAmount?: number
  upiAmount?: number
  cardAmount?: number
  bankAccountId?: string
  upiBankAccountId?: string
  cardBankAccountId?: string
  upiTransactionId?: string
  cardTransactionId?: string
}

type PaymentPayloadResult = {
  payload: PosRecordPaymentPayload | null
  error: string | null
}

const normalized = (value?: string | null) => String(value || "").trim()
const upper = (value?: string | null) => normalized(value).toUpperCase()
const toPaise = (value: number) => Math.round((value + Number.EPSILON) * 100)

const isPosBillingOrder = (order: PendingOfflineOrder) => {
  const billingType = upper(order.billingType)
  const channel = upper(order.salesChannels)
  if (channel) return ["OFFLINE", "POS", "POS_BILLING"].includes(channel) && (!billingType || billingType === "POS_BILLING")
  return billingType === "POS_BILLING"
}

export function isPendingOfflinePosOrder(order: PendingOfflineOrder) {
  return (
    isPosBillingOrder(order) &&
    ["PENDING", "CONFIRMED"].includes(upper(order.orderStatus)) &&
    upper(order.paymentStatus) === "PENDING" &&
    upper(order.deliveryStatus) === "NOT_CREATED"
  )
}

const customerForWallet = (input: PosRecordPaymentInput) => {
  const customerName = normalized(input.customerName)
  const digits = normalized(input.mobileNumber).replace(/\D/g, "")
  const mobileNumber = digits.length >= 10 ? digits.slice(-10) : digits
  if (!customerName || mobileNumber.length !== 10 || mobileNumber === "0000000000") {
    return null
  }
  return { customerName, mobileNumber }
}

export function buildPosRecordPaymentPayload(
  input: PosRecordPaymentInput,
): PaymentPayloadResult {
  const total = Number(input.total)
  const walletAmount = Math.max(0, Number(input.walletAmount) || 0)

  if (!Number.isFinite(total) || total <= 0) {
    return { payload: null, error: "The order total must be greater than zero." }
  }
  if (toPaise(walletAmount) > toPaise(total)) {
    return { payload: null, error: "Wallet amount cannot exceed the order total." }
  }

  const payload: PosRecordPaymentPayload = {}
  if (walletAmount > 0) {
    const customer = customerForWallet(input)
    if (!customer) {
      return {
        payload: null,
        error: "A valid customer name and mobile number are required to use wallet payment.",
      }
    }
    Object.assign(payload, customer, { walletAmount })
  }

  const balanceDue = Math.max(0, total - walletAmount)
  if (toPaise(balanceDue) === 0) {
    return { payload, error: null }
  }

  if (input.splitPayment) {
    const cashAmount = Math.max(0, Number(input.cashAmount) || 0)
    const upiAmount = Math.max(0, Number(input.upiAmount) || 0)
    const cardAmount = Math.max(0, Number(input.cardAmount) || 0)
    const usedMethods = [cashAmount, upiAmount, cardAmount].filter((amount) => amount > 0).length
    const splitTotal = toPaise(cashAmount) + toPaise(upiAmount) + toPaise(cardAmount)

    if (usedMethods < 2) {
      return { payload: null, error: "Use at least two payment methods for a split payment." }
    }
    if (splitTotal !== toPaise(balanceDue)) {
      return { payload: null, error: "Split payment total must match the balance due." }
    }

    const upiTransactionId = normalized(input.upiTransactionId)
    const cardTransactionId = normalized(input.cardTransactionId)
    const upiBankAccountId = normalized(input.upiBankAccountId)
    const cardBankAccountId = normalized(input.cardBankAccountId)
    if (upiAmount > 0 && !upiBankAccountId) {
      return { payload: null, error: "Choose an account for the UPI payment." }
    }
    if (cardAmount > 0 && !cardBankAccountId) {
      return { payload: null, error: "Choose an account for the Card payment." }
    }
    if (upiAmount > 0 && !upiTransactionId) {
      return { payload: null, error: "Enter the UPI transaction ID." }
    }
    if (cardAmount > 0 && !cardTransactionId) {
      return { payload: null, error: "Enter the Card transaction ID." }
    }

    return {
      payload: {
        ...payload,
        isSplitPayment: true,
        cashAmount,
        upiAmount,
        cardAmount,
        ...(upiAmount > 0 ? { upiBankAccountId } : {}),
        ...(cardAmount > 0 ? { cardBankAccountId } : {}),
        ...(upiAmount > 0 ? { upiTransactionId } : {}),
        ...(cardAmount > 0 ? { cardTransactionId } : {}),
      },
      error: null,
    }
  }

  if (!input.paymentMethod) {
    return { payload: null, error: "Select a payment method." }
  }

  const transactionId = normalized(input.transactionId)
  const bankAccountId = normalized(input.bankAccountId)
  if (input.paymentMethod === "CASH" && !bankAccountId) {
    return { payload: null, error: "Cash in Hand account is unavailable." }
  }
  if ((input.paymentMethod === "UPI" || input.paymentMethod === "CARD") && !bankAccountId) {
    return { payload: null, error: `Choose an account for the ${input.paymentMethod === "UPI" ? "UPI" : "Card"} payment.` }
  }
  if (input.paymentMethod === "UPI" && !transactionId) {
    return { payload: null, error: "Enter the UPI transaction ID." }
  }
  if (input.paymentMethod === "CARD" && !transactionId) {
    return { payload: null, error: "Enter the Card transaction ID." }
  }

  return {
    payload: {
      ...payload,
      paymentMethod: input.paymentMethod,
      bankAccountId,
      ...(input.paymentMethod !== "CASH" ? { transactionId } : {}),
    },
    error: null,
  }
}
