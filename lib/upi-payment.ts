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
  payeeName = "LN & Co.",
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
    pn: String(payeeName || "LN & Co.").trim() || "LN & Co.",
    am: normalizedAmount.toFixed(2),
    cu: "INR",
  })
  return `upi://pay?${query.toString()}`
}
