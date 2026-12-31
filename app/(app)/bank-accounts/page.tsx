"use client"

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import {
  ArrowRightLeft,
  BookOpen,
  CircleDollarSign,
  Landmark,
  Loader2,
  MoreHorizontal,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react"

import { TablePagination } from "@/components/table-pagination"
import { BRAND_NAME } from "@/lib/brand"
import { BankAccountOptionLabel } from "@/components/bank-account-option-label"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { useAuth } from "@/hooks/use-auth"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
import { useToast } from "@/hooks/use-toast"
import { apiFetch, apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import {
  buildBankAccountTransactionPayload,
  buildBankAccountsQuery,
  findCashInHandAccountId,
  formatBankAccountMoney,
  isCashInHandAccount,
  isProtectedBankAccount,
  isValidBankAccountAmount,
  maskBankAccountNumber,
  sortBankAccounts,
  type BankAccountSort,
  type BankAccountStatusFilter,
} from "@/lib/bank-accounts"
import { getAuthAccessElements } from "@/lib/navigation"
import { isSuperAdminUser } from "@/lib/store/auth-slice"
import { getBankAccountUpiId, type BankAccountUpiFields } from "@/lib/upi-payment"

type BankAccountStatus = "ACTIVE" | "INACTIVE"

type BankAccount = {
  id: string
  ownerName: string | null
  handlerName: string | null
  bankName: string | null
  accountNumber: string
  upiId: string | null
  openingAmount: string
  currentBalance: string
  totalCredits?: string
  totalDebits?: string
  status: BankAccountStatus
  createdBy?: { id: string; name: string } | null
  createdAt: string
}

type BankAccountListItem = Omit<BankAccount, "upiId"> & BankAccountUpiFields

type BankAccountDropdownItem = {
  id: string
  bankName: string | null
  name: string | null
  accountNumber?: string | null
}

type Pagination = {
  page: number
  limit: number
  total: number
  totalPages: number
  hasNextPage: boolean
  hasPreviousPage: boolean
}

type BankAccountTotals = {
  totalCurrentBalance?: string | number | null
  totalCredits?: string | number | null
  totalDebits?: string | number | null
}

type BankAccountListResponse<T> = BankAccountTotals & {
  success?: boolean
  data?: T[]
  pagination?: Partial<Pagination>
  message?: string
  error?: string
}

type MutationResponse = {
  success?: boolean
  message?: string
  data?: BankAccount
  error?: string
}

type AccountForm = {
  ownerName: string
  handlerName: string
  bankName: string
  accountNumber: string
  upiId: string
  openingAmount: string
  note: string
  status: BankAccountStatus
}

type TransferForm = {
  fromBankAccountId: string
  toBankAccountId: string
  amount: string
  referenceNumber: string
  description: string
}

type AddFundForm = {
  amount: string
  counterpartyName: string
  referenceNumber: string
  description: string
}

const emptyAccountForm: AccountForm = {
  ownerName: "",
  handlerName: "",
  bankName: "",
  accountNumber: "",
  upiId: "",
  openingAmount: "0",
  note: "",
  status: "ACTIVE",
}

const emptyTransferForm: TransferForm = {
  fromBankAccountId: "",
  toBankAccountId: "",
  amount: "",
  referenceNumber: "",
  description: "",
}

const emptyAddFundForm: AddFundForm = {
  amount: "",
  counterpartyName: "",
  referenceNumber: "",
  description: "",
}

const apiError = (data: { message?: string; error?: string }, fallback: string) =>
  data.message || data.error || fallback

const optionalText = (value: string) => value.trim() || null

const createIdempotencyKey = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? `bank-transfer-${crypto.randomUUID()}`
    : `bank-transfer-${Date.now()}-${Math.random().toString(36).slice(2)}`

const createAddFundIdempotencyKey = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? `bank-credit-${crypto.randomUUID()}`
    : `bank-credit-${Date.now()}-${Math.random().toString(36).slice(2)}`

function BankAccountTotal({ label, amount, className }: {
  label: string
  amount?: string | number | null
  className: string
}) {
  return (
    <div className={`rounded-lg border px-4 py-3 ${className}`}>
      <p className="text-sm font-medium">{label}</p>
      <p className="text-2xl font-bold tabular-nums">
        {amount == null ? "—" : formatBankAccountMoney(amount)}
      </p>
    </div>
  )
}

export default function BankAccountsPage() {
  const { user } = useAuth()
  const { toast } = useToast()
  const route = "/bank-accounts"
  const [accounts, setAccounts] = useState<BankAccount[]>([])
  const [accountTotals, setAccountTotals] = useState<BankAccountTotals>({})
  const [page, setPage] = useFilterPrefs(route, "page", 1)
  const [pageSize, setPageSize] = useFilterPrefs(route, "pageSize", 20)
  const [status, setStatus] = useFilterPrefs<BankAccountStatusFilter>(route, "status", "ALL")
  const [sort, setSort] = useFilterPrefs<BankAccountSort>(route, "sort", "newest")
  const [keyword, setKeyword] = useFilterPrefs(route, "keyword", "")
  const search = keyword.trim()
  const total = accounts.length
  const cashAccountId = findCashInHandAccountId(accounts)
  const sortedAccounts = useMemo(() => sortBankAccounts(accounts, sort, cashAccountId), [accounts, sort, cashAccountId])
  const currentPage = Math.min(page, Math.max(1, Math.ceil(total / pageSize)))
  const pageStart = (currentPage - 1) * pageSize
  const visibleAccounts = sortedAccounts.slice(pageStart, pageStart + pageSize)
  const accountsRequest = useRef(0)
  const accountFilters = useRef({ search, status })
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [statusUpdatingIds, setStatusUpdatingIds] = useState<string[]>([])

  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState<AccountForm>(emptyAccountForm)
  const [editingAccount, setEditingAccount] = useState<BankAccount | null>(null)

  const [transferOpen, setTransferOpen] = useState(false)
  const [transferForm, setTransferForm] = useState<TransferForm>(emptyTransferForm)
  const [transferAccounts, setTransferAccounts] = useState<BankAccountDropdownItem[]>([])
  const [transferAccountsLoading, setTransferAccountsLoading] = useState(false)
  const [transferSourceLocked, setTransferSourceLocked] = useState(false)
  const [transferKey, setTransferKey] = useState("")

  const [addFundAccount, setAddFundAccount] = useState<BankAccount | null>(null)
  const [addFundForm, setAddFundForm] = useState<AddFundForm>(emptyAddFundForm)
  const [addFundKey, setAddFundKey] = useState("")
  const [addFundSubmitting, setAddFundSubmitting] = useState(false)

  const accessibleElements = useMemo(() => getAuthAccessElements(user), [user])
  const hasPermission = useCallback(
    (permission: string) => isSuperAdminUser(user) || accessibleElements.has("bank accounts") || accessibleElements.has(permission),
    [accessibleElements, user],
  )

  const canCreate = hasPermission("bank-account-create")
  const canUpdate = hasPermission("bank-account-update")
  const canTransfer = hasPermission("bank-account-transfer")
  const canReadTransactions = hasPermission("bank-account-transaction-read")
  const canCreateTransactions = hasPermission("bank-account-transaction-create")
  const hasBookAction = canReadTransactions || canCreateTransactions
  const hasFundActions = canCreateTransactions || canTransfer
  const hasAccountActions = hasBookAction || hasFundActions || canUpdate
  const selectedTransferFromAccount = transferAccounts.find((account) => account.id === transferForm.fromBankAccountId)
  const selectedTransferToAccount = transferAccounts.find((account) => account.id === transferForm.toBankAccountId)

  const loadAccounts = useCallback(async () => {
    const { search, status } = accountFilters.current
    const request = ++accountsRequest.current
    setLoading(true)
    try {
      const rows: BankAccount[] = []
      let totals: BankAccountTotals = {}
      let nextPage = 1
      let hasNextPage = true
      while (hasNextPage) {
        const query = buildBankAccountsQuery({
          page: nextPage,
          limit: search ? 20 : 100,
          status,
          sort: "newest",
          keyword: search,
        })
        const response = await apiFetchDeduped(`${API_ROUTES.bankAccounts.base}?${query.toString()}`)
        const data: BankAccountListResponse<BankAccountListItem> = await response.json().catch(() => ({}))
        if (request !== accountsRequest.current) return
        if (!response.ok) throw new Error(apiError(data, "Unable to load bank accounts."))
        if (nextPage === 1) {
          totals = {
            totalCurrentBalance: data.totalCurrentBalance,
            totalCredits: data.totalCredits,
            totalDebits: data.totalDebits,
          }
        }

        const pageRows = Array.isArray(data.data) ? data.data : []
        rows.push(...pageRows.map((account) => ({ ...account, upiId: getBankAccountUpiId(account) || null })))
        hasNextPage = pageRows.length > 0 && (data.pagination?.hasNextPage ??
          (nextPage < (data.pagination?.totalPages ?? 1) || rows.length < (data.pagination?.total ?? 0)))
        nextPage += 1
      }

      setAccounts(rows)
      setAccountTotals(totals)
    } catch (error) {
      if (request !== accountsRequest.current) return
      setAccounts([])
      setAccountTotals({})
      toast({
        title: "Unable to load bank accounts",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      if (request === accountsRequest.current) setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    accountFilters.current = { search, status }
    setLoading(true)
    const timer = window.setTimeout(() => void loadAccounts(), 250)
    return () => {
      window.clearTimeout(timer)
      accountsRequest.current += 1
    }
  }, [loadAccounts, search, status])

  const openCreate = () => {
    setEditingAccount(null)
    setForm(emptyAccountForm)
    setFormOpen(true)
  }

  const openEdit = (account: BankAccount) => {
    if (isProtectedBankAccount(account)) return
    setEditingAccount(account)
    setForm({
      ownerName: account.ownerName || "",
      handlerName: account.handlerName || "",
      bankName: account.bankName || "",
      accountNumber: account.accountNumber,
      upiId: account.upiId || "",
      openingAmount: account.openingAmount,
      note: "",
      status: account.status,
    })
    setFormOpen(true)
  }

  const saveAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (editingAccount && isProtectedBankAccount(editingAccount)) return
    const accountNumber = form.accountNumber.trim()
    if (!accountNumber) {
      toast({ title: "Account number is required", variant: "destructive" })
      return
    }
    if (!editingAccount && !isValidBankAccountAmount(form.openingAmount, { allowZero: true })) {
      toast({
        title: "Enter a valid opening amount",
        description: "Use a non-negative amount with no more than two decimal places.",
        variant: "destructive",
      })
      return
    }

    const mutableValues = {
      ownerName: optionalText(form.ownerName),
      handlerName: optionalText(form.handlerName),
      bankName: optionalText(form.bankName),
      accountNumber,
      upiId: optionalText(form.upiId),
      status: form.status,
    }

    let body: Record<string, string | null>
    let method: "POST" | "PATCH"
    let endpoint: string

    if (editingAccount) {
      body = {}
      if (mutableValues.ownerName !== editingAccount.ownerName) body.ownerName = mutableValues.ownerName
      if (mutableValues.handlerName !== editingAccount.handlerName) body.handlerName = mutableValues.handlerName
      if (mutableValues.bankName !== editingAccount.bankName) body.bankName = mutableValues.bankName
      if (mutableValues.accountNumber !== editingAccount.accountNumber) body.accountNumber = mutableValues.accountNumber
      if (mutableValues.upiId !== editingAccount.upiId) body["upi_Id"] = mutableValues.upiId
      if (mutableValues.status !== editingAccount.status) body.status = mutableValues.status

      if (Object.keys(body).length === 0) {
        toast({ title: "No changes to save" })
        return
      }
      method = "PATCH"
      endpoint = `${API_ROUTES.bankAccounts.base}/${encodeURIComponent(editingAccount.id)}`
    } else {
      const { upiId, ...createValues } = mutableValues
      body = { ...createValues, "upi_Id": upiId, openingAmount: form.openingAmount.trim() }
      delete body.status
      method = "POST"
      endpoint = API_ROUTES.bankAccounts.base
    }

    setSubmitting(true)
    try {
      const response = await apiFetch(endpoint, { method, body: JSON.stringify(body) })
      const data: MutationResponse = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(apiError(data, `Unable to ${editingAccount ? "update" : "create"} bank account.`))

      toast({
        title: editingAccount ? "Bank account updated" : "Bank account created",
        description: data.message,
      })
      setFormOpen(false)
      setEditingAccount(null)
      setForm(emptyAccountForm)
      if (!editingAccount && page !== 1) setPage(1)
      await loadAccounts()
    } catch (error) {
      toast({
        title: editingAccount ? "Unable to update bank account" : "Unable to create bank account",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setSubmitting(false)
    }
  }

  const toggleAccountStatus = async (account: BankAccount) => {
    if (!canUpdate || isCashInHandAccount(account) || statusUpdatingIds.includes(account.id)) return

    const nextStatus: BankAccountStatus = account.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"
    setStatusUpdatingIds((current) => [...current, account.id])

    try {
      const response = await apiFetch(`${API_ROUTES.bankAccounts.base}/${encodeURIComponent(account.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      })
      const data: MutationResponse = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(apiError(data, "Unable to update bank account status."))

      setAccounts((current) => current.map((item) => (
        item.id === account.id ? { ...item, status: nextStatus } : item
      )))
      toast({
        title: `Bank account ${nextStatus === "ACTIVE" ? "activated" : "deactivated"}`,
        description: data.message,
      })

      if (status !== "ALL") await loadAccounts()
    } catch (error) {
      toast({
        title: "Unable to update bank account status",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setStatusUpdatingIds((current) => current.filter((id) => id !== account.id))
    }
  }

  const loadTransferAccounts = async () => {
    setTransferAccountsLoading(true)
    try {
      const rows: BankAccountDropdownItem[] = []
      let nextPage = 1
      let hasNextPage = true

      while (hasNextPage) {
        const query = new URLSearchParams({
          mode: "DROPDOWN",
          page: String(nextPage),
          limit: "100",
          sort: "newest",
        })
        const response = await apiFetchDeduped(`${API_ROUTES.bankAccounts.base}?${query.toString()}`)
        const data: BankAccountListResponse<BankAccountDropdownItem> = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(apiError(data, "Unable to load accounts for transfer."))
        rows.push(...(Array.isArray(data.data) ? data.data : []))
        hasNextPage = Boolean(data.pagination?.hasNextPage)
        nextPage += 1
      }

      setTransferAccounts(rows)
    } catch (error) {
      setTransferAccounts([])
      toast({
        title: "Unable to load transfer accounts",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setTransferAccountsLoading(false)
    }
  }

  const openTransfer = (sourceAccount?: BankAccount) => {
    setTransferForm({ ...emptyTransferForm, fromBankAccountId: sourceAccount?.id || "" })
    setTransferSourceLocked(Boolean(sourceAccount))
    setTransferKey(createIdempotencyKey())
    setTransferOpen(true)
    void loadTransferAccounts()
  }

  const submitTransfer = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!transferForm.fromBankAccountId || !transferForm.toBankAccountId) {
      toast({ title: "Choose both accounts", variant: "destructive" })
      return
    }
    if (transferForm.fromBankAccountId === transferForm.toBankAccountId) {
      toast({ title: "Choose two different accounts", variant: "destructive" })
      return
    }
    if (!isValidBankAccountAmount(transferForm.amount, { allowZero: false })) {
      toast({
        title: "Enter a valid transfer amount",
        description: "The amount must be greater than zero with no more than two decimal places.",
        variant: "destructive",
      })
      return
    }

    setSubmitting(true)
    try {
      const response = await apiFetch(API_ROUTES.bankAccounts.transfer, {
        method: "POST",
        headers: { "Idempotency-Key": transferKey },
        body: JSON.stringify({
          fromBankAccountId: transferForm.fromBankAccountId,
          toBankAccountId: transferForm.toBankAccountId,
          amount: transferForm.amount.trim(),
          ...(transferForm.referenceNumber.trim()
            ? { referenceNumber: transferForm.referenceNumber.trim() }
            : {}),
          ...(transferForm.description.trim()
            ? { description: transferForm.description.trim() }
            : {}),
        }),
      })
      const data: MutationResponse = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(apiError(data, "Unable to transfer funds."))

      toast({ title: "Transfer completed", description: data.message })
      setTransferOpen(false)
      setTransferForm(emptyTransferForm)
      await loadAccounts()
    } catch (error) {
      toast({
        title: "Unable to complete transfer",
        description: error instanceof Error ? error.message : "Please try again with the same request.",
        variant: "destructive",
      })
    } finally {
      setSubmitting(false)
    }
  }

  const openAddFund = (account: BankAccount) => {
    setAddFundAccount(account)
    setAddFundForm(emptyAddFundForm)
    setAddFundKey(createAddFundIdempotencyKey())
  }

  const submitAddFund = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!addFundAccount) return
    if (!isValidBankAccountAmount(addFundForm.amount, { allowZero: false })) {
      toast({
        title: "Enter a valid fund amount",
        description: "The amount must be greater than zero with no more than two decimal places.",
        variant: "destructive",
      })
      return
    }

    setAddFundSubmitting(true)
    try {
      const response = await apiFetch(API_ROUTES.bankAccounts.transactions(addFundAccount.id), {
        method: "POST",
        headers: { "Idempotency-Key": addFundKey },
        body: JSON.stringify(buildBankAccountTransactionPayload({
          direction: "CREDIT",
          ...addFundForm,
        })),
      })
      const data: MutationResponse = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(apiError(data, "Unable to add funds."))

      toast({ title: "Funds added", description: data.message })
      setAddFundAccount(null)
      setAddFundForm(emptyAddFundForm)
      setAddFundKey(createAddFundIdempotencyKey())
      await loadAccounts()
    } catch (error) {
      toast({
        title: "Unable to add funds",
        description: error instanceof Error ? error.message : "Please retry with the same request.",
        variant: "destructive",
      })
    } finally {
      setAddFundSubmitting(false)
    }
  }

  return (
    <div className="container mx-auto space-y-6 py-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <Landmark className="h-4 w-4" />
            Finance
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Bank Accounts</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage bank account masters, balances, and internal transfers.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canTransfer ? (
            <Button type="button" variant="outline" onClick={() => openTransfer()}>
              <ArrowRightLeft className="mr-2 h-4 w-4" />
              Transfer funds
            </Button>
          ) : null}
          {canCreate ? (
            <Button type="button" onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" />
              Add bank account
            </Button>
          ) : null}
        </div>
      </div>

      {!loading && Object.values(accountTotals).some((amount) => amount != null) && (
        <div className="grid gap-3 sm:grid-cols-3">
          <BankAccountTotal label="Total Balance" amount={accountTotals.totalCurrentBalance} className="border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100" />
          <BankAccountTotal label="Total Credits" amount={accountTotals.totalCredits} className="border-sky-200 bg-sky-50 text-sky-950 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-100" />
          <BankAccountTotal label="Total Debits" amount={accountTotals.totalDebits} className="border-rose-200 bg-rose-50 text-rose-950 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-100" />
        </div>
      )}

      <Card>
        <CardHeader className="gap-4 border-b sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Accounts</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">{total} bank accounts</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                aria-label="Search bank accounts"
                placeholder="Search bank accounts"
                className="w-full pl-9 sm:w-52"
                maxLength={150}
                value={keyword}
                onChange={(event) => {
                  setKeyword(event.target.value)
                  setPage(1)
                }}
              />
            </div>
            <Select
              value={status}
              onValueChange={(value: BankAccountStatusFilter) => {
                setStatus(value)
                setPage(1)
              }}
            >
              <SelectTrigger className="w-full sm:w-40" aria-label="Filter by status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All statuses</SelectItem>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="INACTIVE">Inactive</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={sort}
              onValueChange={(value: BankAccountSort) => {
                setSort(value)
                setPage(1)
              }}
            >
              <SelectTrigger className="w-full sm:w-40" aria-label="Sort accounts">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">Newest first</SelectItem>
                <SelectItem value="oldest">Oldest first</SelectItem>
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => void loadAccounts()}
              disabled={loading}
              aria-label="Refresh bank accounts"
            >
              <RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="m-4 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-40 text-left">Name</TableHead>
                  <TableHead className="min-w-64 text-left">Account</TableHead>
                  <TableHead className="min-w-40 text-center">Current balance</TableHead>
                  <TableHead className="min-w-44 text-center">Status</TableHead>
                  {hasAccountActions ? <TableHead className="w-20 text-right">Actions</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={hasAccountActions ? 5 : 4} className="h-52 text-center text-muted-foreground">
                      <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />
                      Loading bank accounts…
                    </TableCell>
                  </TableRow>
                ) : visibleAccounts.length ? (
                  visibleAccounts.map((account) => (
                    <TableRow
                      key={account.id}
                      className={account.status === "INACTIVE" ? "bg-muted/50 text-muted-foreground" : undefined}
                    >
                      <TableCell>
                        <p className="flex items-center gap-1.5 text-left font-medium">
                          {account.handlerName || "—"}
                          {account.id === cashAccountId && (
                            <>
                              <Pin className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                              <span className="sr-only">Pinned</span>
                            </>
                          )}
                        </p>
                      </TableCell>
                      <TableCell className="text-left">
                        {account.id === cashAccountId || isCashInHandAccount(account) ? (
                          <span className="text-muted-foreground">-</span>
                        ) : (
                          <div className="flex min-w-48 items-center justify-start gap-3 whitespace-nowrap">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border bg-muted/50">
                              <Landmark className="h-4 w-4 text-muted-foreground" />
                            </span>
                            <div className="space-y-0.5 text-left">
                              <div className="flex items-baseline gap-2">
                                <span className="font-mono text-xs text-muted-foreground">
                                  {maskBankAccountNumber(account.accountNumber)}
                                </span>
                                <span className="font-medium">{account.bankName || "Unnamed bank"}</span>
                              </div>
                              {account.upiId && (
                                <p className="whitespace-normal break-all text-xs text-muted-foreground">UPI ID: {account.upiId}</p>
                              )}
                            </div>
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-center font-semibold tabular-nums">
                        {formatBankAccountMoney(account.currentBalance)}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-center gap-2">
                          <Switch
                            checked={account.status === "ACTIVE"}
                            onCheckedChange={() => void toggleAccountStatus(account)}
                            disabled={!canUpdate || isCashInHandAccount(account) || statusUpdatingIds.includes(account.id)}
                            aria-label={`Mark ${account.bankName || "bank account"} as ${account.status === "ACTIVE" ? "inactive" : "active"}`}
                          />
                          <span className="text-sm text-muted-foreground">
                            {account.status === "ACTIVE" ? "Active" : "Inactive"}
                          </span>
                        </div>
                      </TableCell>
                      {hasAccountActions ? (
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" aria-label={`Actions for ${account.bankName || "bank account"}`}>
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                              align="end"
                              className="[&_[role=menuitem]:not([data-disabled])]:cursor-pointer [&_[role=menuitem][data-disabled]]:cursor-not-allowed"
                            >
                              {hasBookAction ? (
                                <DropdownMenuItem asChild>
                                  <Link href={`/bank-accounts/${encodeURIComponent(account.id)}/account-book`}>
                                    <BookOpen className="h-4 w-4" />
                                    Account book
                                  </Link>
                                </DropdownMenuItem>
                              ) : null}
                              {hasBookAction && (hasFundActions || canUpdate) ? <DropdownMenuSeparator /> : null}
                              {canCreateTransactions ? (
                                <DropdownMenuItem onClick={() => openAddFund(account)} disabled={account.status !== "ACTIVE"}>
                                  <CircleDollarSign className="h-4 w-4" />
                                  Add Fund
                                </DropdownMenuItem>
                              ) : null}
                              {canTransfer ? (
                                <DropdownMenuItem
                                  onClick={() => openTransfer(account)}
                                  disabled={account.status !== "ACTIVE"}
                                >
                                  <ArrowRightLeft className="h-4 w-4" />
                                  Transfer funds
                                </DropdownMenuItem>
                              ) : null}
                              {hasFundActions && canUpdate ? <DropdownMenuSeparator /> : null}
                              {canUpdate ? (
                                <DropdownMenuItem
                                  className="data-[disabled]:pointer-events-auto"
                                  title={account.accountNumber.trim() === "0000" ? "The protected Cash account cannot be edited." : undefined}
                                  onClick={() => openEdit(account)}
                                  disabled={isProtectedBankAccount(account)}
                                >
                                  <Pencil className="h-4 w-4" />
                                  Edit account
                                </DropdownMenuItem>
                              ) : null}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={hasAccountActions ? 5 : 4} className="h-52 text-center">
                      <Landmark className="mx-auto mb-3 h-8 w-8 text-muted-foreground/60" />
                      <p className="font-medium">No bank accounts found</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {search ? "Try a different search term." : status === "ALL"
                          ? "Add the first bank account to get started."
                          : `No ${status.toLowerCase()} accounts match this filter.`}
                      </p>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
          {!loading ? (
            <TablePagination
              page={currentPage}
              totalItems={total}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              itemLabel="bank accounts"
            />
          ) : null}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(addFundAccount)}
        onOpenChange={(open) => {
          if (!open) {
            setAddFundAccount(null)
            setAddFundForm(emptyAddFundForm)
            setAddFundKey("")
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add fund</DialogTitle>
            <DialogDescription>
              {addFundAccount
                ? `Record a credit in ${addFundAccount.bankName || "this bank account"} (${maskBankAccountNumber(addFundAccount.accountNumber)}). Current balance: ${formatBankAccountMoney(addFundAccount.currentBalance)}.`
                : "Record a bank-account credit."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitAddFund} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="add-fund-amount">Amount</Label>
              <Input
                id="add-fund-amount"
                value={addFundForm.amount}
                onChange={(event) => setAddFundForm((current) => ({ ...current, amount: event.target.value }))}
                inputMode="decimal"
                placeholder="0.00"
                autoFocus
                required
                disabled={addFundSubmitting}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-fund-counterparty">Payment source</Label>
              <Input
                id="add-fund-counterparty"
                value={addFundForm.counterpartyName}
                onChange={(event) => setAddFundForm((current) => ({ ...current, counterpartyName: event.target.value }))}
                maxLength={200}
                placeholder="Retail collection"
                disabled={addFundSubmitting}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-fund-reference">Reference number</Label>
              <Input
                id="add-fund-reference"
                value={addFundForm.referenceNumber}
                onChange={(event) => setAddFundForm((current) => ({ ...current, referenceNumber: event.target.value }))}
                maxLength={191}
                placeholder="Deposit or UTR reference"
                disabled={addFundSubmitting}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-fund-description">Description</Label>
              <Textarea
                id="add-fund-description"
                value={addFundForm.description}
                onChange={(event) => setAddFundForm((current) => ({ ...current, description: event.target.value }))}
                maxLength={5000}
                placeholder="Optional note"
                disabled={addFundSubmitting}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddFundAccount(null)} disabled={addFundSubmitting}>Cancel</Button>
              <Button type="submit" disabled={addFundSubmitting}>
                {addFundSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CircleDollarSign className="mr-2 h-4 w-4" />}
                Add fund
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open)
          if (!open) {
            setEditingAccount(null)
            setForm(emptyAccountForm)
          }
        }}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editingAccount ? "Edit bank account" : "Add bank account"}</DialogTitle>
            <DialogDescription>
              {editingAccount
                ? "Update account details or change whether the account can be used for new transfers."
                : "Opening balance is recorded once and cannot be changed later."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveAccount} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="handler-name">Name</Label>
                <Input
                  id="handler-name"
                  value={form.handlerName}
                  onChange={(event) => setForm((current) => ({ ...current, handlerName: event.target.value }))}
                  placeholder="Rahul Sharma"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="owner-name">Account holder</Label>
                <Input
                  id="owner-name"
                  value={form.ownerName}
                  onChange={(event) => setForm((current) => ({ ...current, ownerName: event.target.value }))}
                  placeholder={BRAND_NAME}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bank-name">Bank name</Label>
                <Input
                  id="bank-name"
                  value={form.bankName}
                  onChange={(event) => setForm((current) => ({ ...current, bankName: event.target.value }))}
                  placeholder="HDFC Bank"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="account-number">Account number</Label>
                <Input
                  id="account-number"
                  value={form.accountNumber}
                  onChange={(event) => setForm((current) => ({ ...current, accountNumber: event.target.value.replace(/\s/g, "") }))}
                  placeholder="001234567890"
                  inputMode="numeric"
                  autoComplete="off"
                  required
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="upi-id">UPI ID</Label>
                <Input
                  id="upi-id"
                  value={form.upiId}
                  onChange={(event) => setForm((current) => ({ ...current, upiId: event.target.value }))}
                  placeholder="merchant@bank"
                  autoComplete="off"
                />
              </div>
              {!editingAccount ? (
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="opening-amount">Opening balance</Label>
                  <Input
                    id="opening-amount"
                    value={form.openingAmount}
                    onChange={(event) => setForm((current) => ({ ...current, openingAmount: event.target.value }))}
                    placeholder="0.00"
                    inputMode="decimal"
                    required
                  />
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <Label>Opening balance</Label>
                    <Input value={formatBankAccountMoney(editingAccount.openingAmount)} disabled />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="account-status">Status</Label>
                    <Select
                      value={form.status}
                      onValueChange={(value: BankAccountStatus) => setForm((current) => ({ ...current, status: value }))}
                    >
                      <SelectTrigger id="account-status"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ACTIVE">Active</SelectItem>
                        <SelectItem value="INACTIVE">Inactive</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </>
              )}
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="account-note">Note</Label>
                <Textarea
                  id="account-note"
                  value={form.note}
                  onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))}
                  maxLength={5000}
                  placeholder="Optional note"
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)} disabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {editingAccount ? "Save changes" : "Create account"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={transferOpen}
        onOpenChange={(open) => {
          setTransferOpen(open)
          if (!open) setTransferSourceLocked(false)
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Transfer funds</DialogTitle>
            <DialogDescription>
              Move funds between two active internal accounts. This does not contact an external banking network.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitTransfer} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="from-account">From account</Label>
              <Select
                value={transferForm.fromBankAccountId}
                onValueChange={(value) => setTransferForm((current) => ({ ...current, fromBankAccountId: value }))}
                disabled={transferAccountsLoading || transferSourceLocked}
              >
                <SelectTrigger id="from-account">
                  <SelectValue placeholder={transferAccountsLoading ? "Loading accounts…" : "Select source account"}>
                    {selectedTransferFromAccount ? <BankAccountOptionLabel account={selectedTransferFromAccount} /> : undefined}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {transferAccounts.map((account) => (
                    <SelectItem key={account.id} value={account.id} disabled={account.id === transferForm.toBankAccountId}>
                      <BankAccountOptionLabel account={account} />
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="to-account">To account</Label>
              <Select
                value={transferForm.toBankAccountId}
                onValueChange={(value) => setTransferForm((current) => ({ ...current, toBankAccountId: value }))}
                disabled={transferAccountsLoading}
              >
                <SelectTrigger id="to-account">
                  <SelectValue placeholder={transferAccountsLoading ? "Loading accounts…" : "Select destination account"}>
                    {selectedTransferToAccount ? <BankAccountOptionLabel account={selectedTransferToAccount} /> : undefined}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {transferAccounts.map((account) => (
                    <SelectItem key={account.id} value={account.id} disabled={account.id === transferForm.fromBankAccountId}>
                      <BankAccountOptionLabel account={account} />
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="transfer-amount">Amount</Label>
                <Input
                  id="transfer-amount"
                  value={transferForm.amount}
                  onChange={(event) => setTransferForm((current) => ({ ...current, amount: event.target.value }))}
                  placeholder="0.00"
                  inputMode="decimal"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="reference-number">Reference number</Label>
                <Input
                  id="reference-number"
                  value={transferForm.referenceNumber}
                  onChange={(event) => setTransferForm((current) => ({ ...current, referenceNumber: event.target.value }))}
                  maxLength={191}
                  placeholder="UTR or reference"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="transfer-description">Description</Label>
              <Textarea
                id="transfer-description"
                value={transferForm.description}
                onChange={(event) => setTransferForm((current) => ({ ...current, description: event.target.value }))}
                maxLength={5000}
                placeholder="Optional transfer note"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTransferOpen(false)} disabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting || transferAccountsLoading || transferAccounts.length < 2}>
                {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ArrowRightLeft className="mr-2 h-4 w-4" />}
                Transfer funds
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
