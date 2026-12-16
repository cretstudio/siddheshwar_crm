export type BankAccountStatusFilter = "ALL" | "ACTIVE" | "INACTIVE"
export type BankAccountSort = "newest" | "oldest"
export type BankAccountTransactionDirection = "CREDIT" | "DEBIT"
export type BankAccountTransactionType = "ALL" | BankAccountTransactionDirection
export type BankAccountDatePreset =
  | "TODAY"
  | "YESTERDAY"
  | "LAST_7_DAYS"
  | "LAST_30_DAYS"
  | "THIS_MONTH"
  | "LAST_MONTH"
  | "THIS_MONTH_LAST_YEAR"
  | "THIS_YEAR"
  | "LAST_YEAR"
  | "CURRENT_FINANCIAL_YEAR"
  | "LAST_FINANCIAL_YEAR"
  | "SINGLE_DATE"
  | "CUSTOM_RANGE"

export function isCashInHandAccount(account: {
  name?: string | null
  handlerName?: string | null
  bankName?: string | null
  ownerName?: string | null
}) {
  return [account.name, account.handlerName, account.bankName, account.ownerName]
    .some((value) => value?.trim().toLowerCase() === "cash in hand")
}

export function isProtectedBankAccount(account: Parameters<typeof isCashInHandAccount>[0] & { accountNumber?: string | null }) {
  return /^0{3,4}$/.test(account.accountNumber?.trim() || "") || isCashInHandAccount(account)
}

export function sortBankAccounts<T extends { id: string; createdAt: string }>(
  accounts: T[],
  sort: BankAccountSort,
  cashAccountId: string,
) {
  const direction = sort === "oldest" ? 1 : -1
  return [...accounts].sort((left, right) => {
    if (left.id === cashAccountId) return right.id === cashAccountId ? 0 : -1
    if (right.id === cashAccountId) return 1

    const leftTime = Date.parse(left.createdAt)
    const rightTime = Date.parse(right.createdAt)
    if (Number.isNaN(leftTime) !== Number.isNaN(rightTime)) return Number.isNaN(leftTime) ? 1 : -1
    return direction * ((leftTime - rightTime) || left.id.localeCompare(right.id))
  })
}

export function findCashInHandAccountId(accounts: Array<{
  id?: string | null
  accountNumber?: string | null
  name?: string | null
  handlerName?: string | null
  bankName?: string | null
  ownerName?: string | null
}>) {
  const account = accounts.find((candidate) => candidate.accountNumber?.replace(/\s/g, "").endsWith("0000"))
    ?? accounts.find((candidate) => isCashInHandAccount(candidate))
  return account?.id?.trim() || ""
}

const formatLocalDate = (date: Date) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

export function getBankAccountDateRange(preset: BankAccountDatePreset, today = new Date()) {
  const year = today.getFullYear()
  const month = today.getMonth()
  const day = today.getDate()
  const current = new Date(year, month, day)
  const range = (from: Date, to: Date) => ({ fromDate: formatLocalDate(from), toDate: formatLocalDate(to) })

  switch (preset) {
    case "TODAY":
    case "SINGLE_DATE":
      return range(current, current)
    case "YESTERDAY": {
      const yesterday = new Date(year, month, day - 1)
      return range(yesterday, yesterday)
    }
    case "LAST_7_DAYS":
      return range(new Date(year, month, day - 6), current)
    case "LAST_30_DAYS":
      return range(new Date(year, month, day - 29), current)
    case "THIS_MONTH":
      return range(new Date(year, month, 1), current)
    case "LAST_MONTH":
      return range(new Date(year, month - 1, 1), new Date(year, month, 0))
    case "THIS_MONTH_LAST_YEAR":
      return range(new Date(year - 1, month, 1), new Date(year - 1, month + 1, 0))
    case "THIS_YEAR":
      return range(new Date(year, 0, 1), current)
    case "LAST_YEAR":
      return range(new Date(year - 1, 0, 1), new Date(year - 1, 11, 31))
    case "CURRENT_FINANCIAL_YEAR": {
      const startYear = month >= 3 ? year : year - 1
      return range(new Date(startYear, 3, 1), current)
    }
    case "LAST_FINANCIAL_YEAR": {
      const currentStartYear = month >= 3 ? year : year - 1
      return range(new Date(currentStartYear - 1, 3, 1), new Date(currentStartYear, 2, 31))
    }
    case "CUSTOM_RANGE":
      return { fromDate: "", toDate: "" }
  }
}

export function buildBankAccountsQuery({
  page,
  limit,
  status,
  sort,
  keyword,
}: {
  page: number
  limit: number
  status: BankAccountStatusFilter
  sort: BankAccountSort
  keyword?: string
}) {
  const query = new URLSearchParams({
    mode: "FULL",
    status,
    page: String(page),
    limit: String(limit),
    sort,
  })
  const search = keyword?.trim()
  if (search) query.set("keyword", search)
  return query
}

export function buildBankAccountTransactionsQuery({
  page,
  limit,
  sort,
  type,
  keyword,
  fromDate,
  toDate,
}: {
  page: number
  limit: number
  sort: BankAccountSort
  type: BankAccountTransactionType
  keyword?: string
  fromDate?: string
  toDate?: string
}) {
  const query = new URLSearchParams({
    page: String(page),
    limit: String(limit),
    sort,
    type,
  })
  if (keyword?.trim()) query.set("keyword", keyword.trim())
  if (fromDate?.trim()) query.set("fromDate", fromDate.trim())
  if (toDate?.trim()) query.set("toDate", toDate.trim())
  return query
}

export function buildBankAccountTransactionPayload({
  direction,
  amount,
  counterpartyName,
  referenceNumber,
  description,
}: {
  direction: BankAccountTransactionDirection
  amount: string
  counterpartyName: string
  referenceNumber: string
  description: string
}) {
  return {
    direction,
    amount: amount.trim(),
    ...(counterpartyName.trim() ? { counterpartyName: counterpartyName.trim() } : {}),
    ...(referenceNumber.trim() ? { referenceNumber: referenceNumber.trim() } : {}),
    ...(description.trim() ? { description: description.trim() } : {}),
  }
}

export function maskBankAccountNumber(value: string | null | undefined) {
  const normalized = value?.trim() || ""
  if (!normalized) return "Unavailable"
  return `•••• ${normalized.slice(-4).padStart(4, "•")}`
}

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatBankAccountMoney(value: string | number | null | undefined) {
  const amount = Number(value)
  return Number.isFinite(amount) ? inr.format(amount) : "Unavailable"
}

export function getBankAccountInitiatorName(
  createdBy: { id?: string | null; name?: string | null } | null | undefined,
) {
  return createdBy?.name?.trim() || "—"
}

export function isValidBankAccountAmount(
  value: string,
  { allowZero }: { allowZero: boolean },
) {
  const normalized = value.trim()
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return false
  const amount = Number(normalized)
  return Number.isFinite(amount) && (allowZero ? amount >= 0 : amount > 0)
}
