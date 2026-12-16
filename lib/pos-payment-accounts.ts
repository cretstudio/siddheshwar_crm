export type PosPaymentMethodWithAccount = "CASH" | "UPI" | "CARD" | ""

type PosPaymentAccountInput = {
  balanceDue: number
  paymentMethod?: PosPaymentMethodWithAccount
  splitPayment?: boolean
  bankAccountId?: string
  upiAmount?: number
  cardAmount?: number
  upiBankAccountId?: string
  cardBankAccountId?: string
}

type PosPaymentAccountPayload = {
  bankAccountId?: string
  upiBankAccountId?: string
  cardBankAccountId?: string
}

const cleanId = (value?: string) => String(value || "").trim()

export function buildPosPaymentAccountPayload(input: PosPaymentAccountInput): { payload: PosPaymentAccountPayload | null; error: string | null } {
  if (!Number.isFinite(Number(input.balanceDue)) || Number(input.balanceDue) <= 0) {
    return { payload: {}, error: null }
  }

  if (input.splitPayment) {
    const upiAmount = Math.max(0, Number(input.upiAmount) || 0)
    const cardAmount = Math.max(0, Number(input.cardAmount) || 0)
    const upiBankAccountId = cleanId(input.upiBankAccountId)
    const cardBankAccountId = cleanId(input.cardBankAccountId)

    if (upiAmount > 0 && !upiBankAccountId) {
      return { payload: null, error: "Choose an account for the UPI payment." }
    }
    if (cardAmount > 0 && !cardBankAccountId) {
      return { payload: null, error: "Choose an account for the Card payment." }
    }

    return {
      payload: {
        ...(upiAmount > 0 ? { upiBankAccountId } : {}),
        ...(cardAmount > 0 ? { cardBankAccountId } : {}),
      },
      error: null,
    }
  }

  if (input.paymentMethod === "CASH" || input.paymentMethod === "UPI" || input.paymentMethod === "CARD") {
    const bankAccountId = cleanId(input.bankAccountId)
    if (!bankAccountId) {
      return {
        payload: null,
        error: input.paymentMethod === "CASH"
          ? "Cash in Hand account is unavailable."
          : `Choose an account for the ${input.paymentMethod === "UPI" ? "UPI" : "Card"} payment.`,
      }
    }
    return { payload: { bankAccountId }, error: null }
  }

  return { payload: {}, error: null }
}
