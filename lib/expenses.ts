export type ExpenseSort = "newest" | "oldest"
export type ExpenseCategoryStatusFilter = "all" | "active" | "inactive"
export type TransactionCategoryMode = "full" | "dropdown"

const appendTrimmed = (query: URLSearchParams, name: string, value?: string) => {
  const normalized = value?.trim()
  if (normalized) query.set(name, normalized)
}

export function buildExpenseHistoryQuery({
  page,
  limit,
  transactionCategoryId,
  bankAccountId,
  keyword,
  startDate,
  endDate,
}: {
  page: number
  limit: number
  transactionCategoryId?: string
  bankAccountId?: string
  keyword?: string
  startDate?: string
  endDate?: string
}) {
  const query = new URLSearchParams({ page: String(page), limit: String(limit) })
  appendTrimmed(query, "transactionCategoryId", transactionCategoryId)
  appendTrimmed(query, "bankAccountId", bankAccountId)
  appendTrimmed(query, "keyword", keyword)
  appendTrimmed(query, "startDate", startDate)
  appendTrimmed(query, "endDate", endDate)
  return query
}

export function isExpenseTransaction(transaction: {
  direction?: string | null
  type?: string | null
  transferId?: string | null
  orderId?: string | null
  paymentId?: string | null
  reversalOfTransactionId?: string | null
}) {
  return transaction.direction === "DEBIT" &&
    transaction.type === "WITHDRAWAL" &&
    !transaction.transferId &&
    !transaction.orderId &&
    !transaction.paymentId &&
    !transaction.reversalOfTransactionId
}

export function getExpenseEditMode(transaction: {
  createdAt?: string | null
  hasLifetimeCategoryEdit?: boolean
} | null, now = Date.now()): "full" | "category" | "locked" {
  const createdAt = Date.parse(transaction?.createdAt ?? "")
  const pastEditWindow = now - createdAt >= 30 * 24 * 60 * 60 * 1000
  if (!pastEditWindow) return "full"
  return transaction?.hasLifetimeCategoryEdit ? "category" : "locked"
}

export function buildTransactionCategoriesQuery({
  mode,
  page,
  limit,
  sort = "newest",
  search,
}: {
  mode: TransactionCategoryMode
  page: number
  limit: number
  sort?: ExpenseSort
  search?: string
}) {
  const query = new URLSearchParams({ mode, page: String(page), limit: String(limit), sort })
  appendTrimmed(query, "search", search)
  return query
}

export function buildExpensePayload({
  categoryId,
  amount,
  counterpartyId,
  counterpartyName,
  referenceNumber,
  description,
}: {
  categoryId: string
  amount: string
  counterpartyId?: string
  counterpartyName: string
  referenceNumber: string
  description: string
}, previousReceiver?: { counterpartyId?: string | null; counterpartyName?: string | null } | null) {
  const savedReceiverId = counterpartyId?.trim()
  const receiver = counterpartyName.trim()
  const receiverChanged = Boolean(previousReceiver?.counterpartyId) ||
    receiver !== (previousReceiver?.counterpartyName?.trim() || "")
  const reference = referenceNumber.trim()
  const note = description.trim()
  const transactionCategoryId = categoryId.trim()

  return {
    direction: "DEBIT" as const,
    amount: amount.trim(),
    ...(savedReceiverId
      ? { counterpartyId: savedReceiverId }
      : receiverChanged ? { counterpartyName: receiver || null } : {}),
    ...(transactionCategoryId ? { transactionCategoryId } : {}),
    ...(reference ? { referenceNumber: reference } : {}),
    ...(note ? { description: note } : {}),
  }
}

export function formatExpenseAmountInput(value: string) {
  const amount = value.trim()
  return /^\d+$/.test(amount) ? amount + ".00" : amount
}

export function isValidExpenseAmount(value: string) {
  const normalized = value.trim()
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return false
  const amount = Number(normalized)
  return Number.isFinite(amount) && amount > 0
}

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatExpenseMoney(value: string | number | null | undefined) {
  const amount = Number(value)
  return Number.isFinite(amount) ? inr.format(amount) : "—"
}
