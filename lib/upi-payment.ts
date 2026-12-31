import { BRAND_NAME } from "./brand.js"

export type BankAccountUpiFields = {
  upi_Id?: string | null
  upiId?: string | null
}

export function getBankAccountUpiId(account: BankAccountUpiFields) {
  return String(account.upi_Id || account.upiId || "").trim()
}

export function shouldShowUpiPaymentQr(transactionId: string) {
  return String(transactionId || "").trim().length === 0
}

export function buildUpiPaymentUri({
  upiId,
  amount,
  payeeName = BRAND_NAME,
}: {
  upiId: string
  amount: number
  payeeName?: string
}) {
  const normalizedUpiId = String(upiId || "").trim()
  const normalizedAmount = Number(amount)
  if (!normalizedUpiId || !Number.isFinite(normalizedAmount) || normalizedAmount <= 0) return null

  const query = new URLSearchParams({
    pa: normalizedUpiId,
    pn: String(payeeName || BRAND_NAME).trim() || BRAND_NAME,
    am: normalizedAmount.toFixed(2),
    cu: "INR",
  })
  return `upi://pay?${query.toString()}`
}
