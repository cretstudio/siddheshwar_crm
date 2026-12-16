"use client"

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, ArrowRightLeft, BookOpen, CircleDollarSign, Download, Loader2, Pencil, Search, Trash2 } from "lucide-react"

import { TablePagination } from "@/components/table-pagination"
import { BankAccountOptionLabel } from "@/components/bank-account-option-label"
import { DateInput } from "@/components/date-input"
import { IstTimestamp } from "@/components/ist-timestamp"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { useAuth } from "@/hooks/use-auth"
import { useToast } from "@/hooks/use-toast"
import { apiFetch, apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import {
  buildBankAccountTransactionPayload,
  buildBankAccountTransactionsQuery,
  formatBankAccountMoney,
  getBankAccountDateRange,
  getBankAccountInitiatorName,
  isValidBankAccountAmount,
  type BankAccountDatePreset,
  type BankAccountSort,
  type BankAccountTransactionDirection,
  type BankAccountTransactionType,
} from "@/lib/bank-accounts"
import { getAuthAccessElements } from "@/lib/navigation"
import { isSuperAdminUser } from "@/lib/store/auth-slice"

type Pagination = {
  page: number
  limit: number
  total: number
  totalPages: number
  hasNextPage: boolean
  hasPreviousPage: boolean
}

type BankAccountTransaction = {
  id: string
  transferId?: string | null
  orderId?: string | null
  paymentId?: string | null
  type: "OPENING_BALANCE" | "DEPOSIT" | "WITHDRAWAL" | "TRANSFER_IN" | "TRANSFER_OUT" | "ADJUSTMENT" | "REVERSAL" | "POS_PAYMENT" | "RAZORPAY_PAYMENT"
  direction: BankAccountTransactionDirection
  amount: string
  recordCode?: string | null
  counterpartyName: string | null
  referenceNumber: string | null
  description: string | null
  balanceBefore: string
  balanceAfter: string
  createdById: string
  createdBy?: { id: string; name: string } | null
  createdAt: string
  canDelete?: boolean
}

const isOrderTransaction = (transaction: BankAccountTransaction) =>
  Boolean(transaction.orderId || transaction.paymentId) ||
  transaction.type === "POS_PAYMENT" ||
  transaction.type === "RAZORPAY_PAYMENT"

type AccountBookResponse = {
  success?: boolean
  account?: {
    id: string
    name?: string | null
    bankName: string | null
    accountNumber: string
    openingBalance: string
    currentBalance: string
  }
  summary?: {
    totalCredits: string
    totalDebits: string
    transactionCount: number
  }
  transactions?: BankAccountTransaction[]
  pagination?: Partial<Pagination>
  message?: string
  error?: string
}

type AddFundForm = {
  amount: string
  counterpartyName: string
  referenceNumber: string
  description: string
}

type TransferForm = {
  fromBankAccountId: string
  toBankAccountId: string
  amount: string
  referenceNumber: string
  description: string
}

type BankAccountDropdownItem = {
  id: string
  bankName: string | null
  name: string | null
  accountNumber?: string | null
}

type BankAccountListResponse = {
  data?: BankAccountDropdownItem[]
  pagination?: Partial<Pagination>
  message?: string
  error?: string
}

const emptyAddFundForm: AddFundForm = {
  amount: "",
  counterpartyName: "",
  referenceNumber: "",
  description: "",
}

const emptyTransferForm: TransferForm = {
  fromBankAccountId: "",
  toBankAccountId: "",
  amount: "",
  referenceNumber: "",
  description: "",
}

const apiError = (data: { message?: string; error?: string }, fallback: string) =>
  data.message || data.error || fallback

const createAddFundIdempotencyKey = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? `bank-credit-${crypto.randomUUID()}`
    : `bank-credit-${Date.now()}-${Math.random().toString(36).slice(2)}`

const createTransferIdempotencyKey = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? `bank-transfer-${crypto.randomUUID()}`
    : `bank-transfer-${Date.now()}-${Math.random().toString(36).slice(2)}`

export default function BankAccountBookPage() {
  const params = useParams<{ id: string }>()
  const accountId = params.id
  const { user } = useAuth()
  const { toast } = useToast()
  const accessibleElements = useMemo(() => getAuthAccessElements(user), [user])
  const hasPermission = useCallback(
    (permission: string) => isSuperAdminUser(user) || accessibleElements.has("bank accounts") || accessibleElements.has(permission),
    [accessibleElements, user],
  )
  const canReadTransactions = hasPermission("bank-account-transaction-read")
  const canCreateTransactions = hasPermission("bank-account-transaction-create")
  const canDeleteTransactions = canCreateTransactions
  const canTransfer = hasPermission("bank-account-transfer")

  const [accountBookData, setAccountBookData] = useState<AccountBookResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [sort, setSort] = useState<BankAccountSort>("newest")
  const [type, setType] = useState<BankAccountTransactionType>("ALL")
  const [search, setSearch] = useState("")
  const [datePreset, setDatePreset] = useState<BankAccountDatePreset>("LAST_7_DAYS")
  const [fromDate, setFromDate] = useState(() => getBankAccountDateRange("LAST_7_DAYS").fromDate)
  const [toDate, setToDate] = useState(() => getBankAccountDateRange("LAST_7_DAYS").toDate)
  const [addFundOpen, setAddFundOpen] = useState(false)
  const [addFundForm, setAddFundForm] = useState<AddFundForm>(emptyAddFundForm)
  const [addFundKey, setAddFundKey] = useState(createAddFundIdempotencyKey)
  const [transferOpen, setTransferOpen] = useState(false)
  const [transferForm, setTransferForm] = useState<TransferForm>(emptyTransferForm)
  const [transferAccounts, setTransferAccounts] = useState<BankAccountDropdownItem[]>([])
  const [transferAccountsLoading, setTransferAccountsLoading] = useState(false)
  const [transferKey, setTransferKey] = useState(createTransferIdempotencyKey)
  const [submitting, setSubmitting] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<BankAccountTransaction | null>(null)
  const [deleting, setDeleting] = useState(false)
  const showTransactionActions = canDeleteTransactions || accountBookData?.transactions?.some(isOrderTransaction)
  const transactionColumnCount = showTransactionActions ? 9 : 8
  const dateFilterGridColumns = datePreset === "SINGLE_DATE"
    ? "xl:grid-cols-5"
    : datePreset === "CUSTOM_RANGE"
      ? "xl:grid-cols-6"
      : "xl:grid-cols-4"
  const selectedTransferToAccount = transferAccounts.find((account) => account.id === transferForm.toBankAccountId)
  const selectedTransferFromAccount = transferAccounts.find((account) => account.id === accountId)
    ?? (accountBookData?.account
      ? {
          id: accountBookData.account.id,
          name: accountBookData.account.name ?? null,
          bankName: accountBookData.account.bankName,
          accountNumber: accountBookData.account.accountNumber,
        }
      : undefined)

  const loadAccountBook = useCallback(async (requestedPage = page) => {
    if (!accountId || !canReadTransactions) return
    setLoading(true)
    setError(null)
    try {
      const query = buildBankAccountTransactionsQuery({
        page: requestedPage,
        limit: pageSize,
        sort,
        type,
        keyword: search,
        fromDate,
        toDate,
      })
      const response = await apiFetch(`${API_ROUTES.bankAccounts.transactions(accountId)}?${query.toString()}`)
      const data: AccountBookResponse = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(apiError(data, "Unable to load account book."))
      setAccountBookData(data)
    } catch (requestError) {
      setAccountBookData(null)
      setError(requestError instanceof Error ? requestError.message : "Unable to load account book.")
    } finally {
      setLoading(false)
    }
  }, [accountId, canReadTransactions, fromDate, page, pageSize, search, sort, toDate, type])

  useEffect(() => {
    void loadAccountBook()
  }, [loadAccountBook])

  const deleteTransaction = async () => {
    if (!canDeleteTransactions || !deleteTarget?.canDelete || isOrderTransaction(deleteTarget) || deleting) return
    setDeleting(true)
    try {
      const response = await apiFetch(API_ROUTES.bankAccounts.transaction(accountId, deleteTarget.id), { method: "DELETE" })
      const data: { message?: string; error?: string } = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(apiError(data, "Unable to delete transaction."))

      setDeleteTarget(null)
      toast({ title: "Transaction deleted" })
      if (page > 1 && accountBookData?.transactions?.length === 1) {
        setPage(page - 1)
      } else {
        await loadAccountBook()
      }
    } catch (requestError) {
      toast({
        title: "Unable to delete transaction",
        description: requestError instanceof Error ? requestError.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setDeleting(false)
    }
  }

  const changeDatePreset = (value: BankAccountDatePreset) => {
    const range = getBankAccountDateRange(value)
    setDatePreset(value)
    setFromDate(range.fromDate)
    setToDate(range.toDate)
    setPage(1)
  }

  const openAddFund = () => {
    setAddFundForm(emptyAddFundForm)
    setAddFundKey(createAddFundIdempotencyKey())
    setAddFundOpen(true)
  }

  const exportTransactions = async () => {
    if (!accountId || exporting) return
    setExporting(true)
    try {
      const query = buildBankAccountTransactionsQuery({
        page: 1,
        limit: 1,
        sort,
        type,
        keyword: search,
        fromDate,
        toDate,
      })
      query.delete("page")
      query.delete("limit")
      const response = await apiFetch(`${API_ROUTES.bankAccounts.transactionsExport(accountId)}?${query.toString()}`)
      if (!response.ok) {
        const data: { message?: string; error?: string } = await response.json().catch(() => ({}))
        throw new Error(apiError(data, "Unable to export transactions."))
      }

      const blob = await response.blob()
      const contentDisposition = response.headers.get("content-disposition")
      const filenameMatch = contentDisposition?.match(/filename\*?=(?:UTF-8''|\")?([^\";]+)/i)
      const filename = filenameMatch?.[1] ? decodeURIComponent(filenameMatch[1]) : "bank-account-transactions.xlsx"
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = filename
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
      toast({ title: "Export ready", description: "Transactions were exported to Excel." })
    } catch (requestError) {
      toast({
        title: "Unable to export transactions",
        description: requestError instanceof Error ? requestError.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setExporting(false)
    }
  }

  const submitAddFund = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!accountId) return
    if (!isValidBankAccountAmount(addFundForm.amount, { allowZero: false })) {
      toast({
        title: "Enter a valid fund amount",
        description: "The amount must be greater than zero with no more than two decimal places.",
        variant: "destructive",
      })
      return
    }

    setSubmitting(true)
    try {
      const response = await apiFetch(API_ROUTES.bankAccounts.transactions(accountId), {
        method: "POST",
        headers: { "Idempotency-Key": addFundKey },
        body: JSON.stringify(buildBankAccountTransactionPayload({
          direction: "CREDIT",
          ...addFundForm,
        })),
      })
      const data: { message?: string; error?: string } = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(apiError(data, "Unable to add funds."))

      toast({ title: "Funds added", description: data.message })
      setAddFundOpen(false)
      setAddFundForm(emptyAddFundForm)
      setAddFundKey(createAddFundIdempotencyKey())
      setPage(1)
      if (canReadTransactions) await loadAccountBook(1)
    } catch (requestError) {
      toast({
        title: "Unable to add funds",
        description: requestError instanceof Error ? requestError.message : "Please retry with the same request.",
        variant: "destructive",
      })
    } finally {
      setSubmitting(false)
    }
  }

  const loadTransferAccounts = async () => {
    setTransferAccountsLoading(true)
    try {
      const rows: BankAccountDropdownItem[] = []
      let nextPage = 1
      let hasNextPage = true

      while (hasNextPage) {
        const query = new URLSearchParams({ mode: "DROPDOWN", page: String(nextPage), limit: "100", sort: "newest" })
        const response = await apiFetchDeduped(`${API_ROUTES.bankAccounts.base}?${query.toString()}`)
        const data: BankAccountListResponse = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(apiError(data, "Unable to load accounts for transfer."))
        rows.push(...(Array.isArray(data.data) ? data.data : []))
        hasNextPage = Boolean(data.pagination?.hasNextPage)
        nextPage += 1
      }
      setTransferAccounts(rows)
    } catch (requestError) {
      setTransferAccounts([])
      toast({
        title: "Unable to load transfer accounts",
        description: requestError instanceof Error ? requestError.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setTransferAccountsLoading(false)
    }
  }

  const openTransfer = () => {
    setTransferForm({ ...emptyTransferForm, fromBankAccountId: accountId })
    setTransferKey(createTransferIdempotencyKey())
    setTransferOpen(true)
    void loadTransferAccounts()
  }

  const submitTransfer = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!transferForm.toBankAccountId) {
      toast({ title: "Choose a destination account", variant: "destructive" })
      return
    }
    if (transferForm.fromBankAccountId === transferForm.toBankAccountId) {
      toast({ title: "Choose a different destination account", variant: "destructive" })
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
          ...(transferForm.referenceNumber.trim() ? { referenceNumber: transferForm.referenceNumber.trim() } : {}),
          ...(transferForm.description.trim() ? { description: transferForm.description.trim() } : {}),
        }),
      })
      const data: { message?: string; error?: string } = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(apiError(data, "Unable to transfer funds."))

      toast({ title: "Transfer completed", description: data.message })
      setTransferOpen(false)
      setTransferForm(emptyTransferForm)
      setPage(1)
      if (canReadTransactions) await loadAccountBook(1)
    } catch (requestError) {
      toast({
        title: "Unable to complete transfer",
        description: requestError instanceof Error ? requestError.message : "Please try again with the same request.",
        variant: "destructive",
      })
    } finally {
      setSubmitting(false)
    }
  }

  if (!canReadTransactions && !canCreateTransactions && !canTransfer) {
    return <div className="container mx-auto py-6"><Card><CardContent className="flex min-h-64 flex-col items-center justify-center text-center"><BookOpen className="mb-3 h-9 w-9 text-muted-foreground" /><h1 className="text-xl font-semibold">Account book access required</h1><p className="mt-1 text-sm text-muted-foreground">You do not have permission to view or create bank-account transactions.</p><Button asChild variant="outline" className="mt-4"><Link href="/bank-accounts"><ArrowLeft className="mr-2 h-4 w-4" />Back to bank accounts</Link></Button></CardContent></Card></div>
  }

  return (
    <div className="container mx-auto space-y-6 py-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Button asChild variant="ghost" className="mb-2 -ml-3 h-8 px-3 text-muted-foreground">
            <Link href="/bank-accounts"><ArrowLeft className="mr-2 h-4 w-4" />Back to bank accounts</Link>
          </Button>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">Account Book</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {accountBookData?.account
              ? `${accountBookData.account.bankName || "Unnamed bank"} · ${accountBookData.account.accountNumber}`
              : "Review ledger activity, add funds, and transfer balances."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canReadTransactions ? <Button type="button" variant="outline" onClick={() => void exportTransactions()} disabled={loading || exporting}><Download className={exporting ? "mr-2 h-4 w-4 animate-pulse" : "mr-2 h-4 w-4"} />{exporting ? "Exporting…" : "Export Excel"}</Button> : null}
          {canTransfer ? <Button type="button" variant="outline" onClick={openTransfer}><ArrowRightLeft className="mr-2 h-4 w-4" />Transfer Fund</Button> : null}
          {canCreateTransactions ? <Button type="button" onClick={openAddFund}><CircleDollarSign className="mr-2 h-4 w-4" />Add Fund</Button> : null}
        </div>
      </div>

      {canReadTransactions ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card><CardContent className="p-5"><p className="text-xs font-medium text-muted-foreground">Current balance</p><p className="mt-1 text-xl font-semibold tabular-nums">{formatBankAccountMoney(accountBookData?.account?.currentBalance)}</p></CardContent></Card>
          <Card className="border-sky-200 bg-sky-50/40"><CardContent className="p-5"><p className="text-xs font-medium text-sky-700">Opening balance</p><p className="mt-1 text-xl font-semibold tabular-nums text-sky-900">{formatBankAccountMoney(accountBookData?.account?.openingBalance)}</p></CardContent></Card>
          <Card className="border-emerald-200 bg-emerald-50/40"><CardContent className="p-5"><p className="text-xs font-medium text-emerald-700">Total credits</p><p className="mt-1 text-xl font-semibold tabular-nums text-emerald-800">{formatBankAccountMoney(accountBookData?.summary?.totalCredits ?? "0")}</p></CardContent></Card>
          <Card className="border-rose-200 bg-rose-50/40"><CardContent className="p-5"><p className="text-xs font-medium text-rose-700">Total debits</p><p className="mt-1 text-xl font-semibold tabular-nums text-rose-800">{formatBankAccountMoney(accountBookData?.summary?.totalDebits ?? "0")}</p></CardContent></Card>
        </div>
      ) : null}

      <div className="space-y-6">
        {canReadTransactions ? (
          <Card className="min-w-0">
            <CardHeader className="gap-4 border-b">
              <CardTitle>Transactions</CardTitle>
              <div className={`grid gap-3 sm:grid-cols-2 ${dateFilterGridColumns}`}>
                <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Search transactions" aria-label="Search transactions" className="pl-10" /></div>
                <Select value={type} onValueChange={(value: BankAccountTransactionType) => { setType(value); setPage(1) }}><SelectTrigger aria-label="Filter transactions by direction"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ALL">All entries</SelectItem><SelectItem value="CREDIT">Credits</SelectItem><SelectItem value="DEBIT">Debits</SelectItem></SelectContent></Select>
                <Select value={sort} onValueChange={(value: BankAccountSort) => { setSort(value); setPage(1) }}><SelectTrigger aria-label="Sort transactions"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="newest">Newest first</SelectItem><SelectItem value="oldest">Oldest first</SelectItem></SelectContent></Select>
                <Select value={datePreset} onValueChange={(value: BankAccountDatePreset) => changeDatePreset(value)}>
                  <SelectTrigger aria-label="Filter transactions by date"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TODAY">Today</SelectItem>
                    <SelectItem value="YESTERDAY">Yesterday</SelectItem>
                    <SelectItem value="LAST_7_DAYS">Last 7 Days</SelectItem>
                    <SelectItem value="LAST_30_DAYS">Last 30 Days</SelectItem>
                    <SelectItem value="THIS_MONTH">This Month</SelectItem>
                    <SelectItem value="LAST_MONTH">Last Month</SelectItem>
                    <SelectItem value="THIS_MONTH_LAST_YEAR">This month last year</SelectItem>
                    <SelectItem value="THIS_YEAR">This Year</SelectItem>
                    <SelectItem value="LAST_YEAR">Last Year</SelectItem>
                    <SelectItem value="CURRENT_FINANCIAL_YEAR">Current financial year</SelectItem>
                    <SelectItem value="LAST_FINANCIAL_YEAR">Last financial year</SelectItem>
                    <SelectItem value="SINGLE_DATE">Single Date</SelectItem>
                    <SelectItem value="CUSTOM_RANGE">Custom Range</SelectItem>
                  </SelectContent>
                </Select>
                {datePreset === "SINGLE_DATE" ? (
                  <DateInput
                    value={fromDate}
                    onChange={(value) => { setFromDate(value); setToDate(value); setPage(1) }}
                    ariaLabel="Transaction date"
                  />
                ) : null}
                {datePreset === "CUSTOM_RANGE" ? (
                  <>
                    <DateInput value={fromDate} onChange={(value) => { setFromDate(value); setPage(1) }} ariaLabel="Transactions from date" />
                    <DateInput value={toDate} min={fromDate || undefined} onChange={(value) => { setToDate(value); setPage(1) }} ariaLabel="Transactions to date" />
                  </>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="my-4 overflow-x-auto">
                <Table>
                  <TableHeader><TableRow><TableHead>Record Code</TableHead><TableHead>Date</TableHead><TableHead>Details</TableHead><TableHead>Initiated By</TableHead><TableHead>Type</TableHead><TableHead className="text-right">Credit</TableHead><TableHead className="text-right">Debit</TableHead><TableHead className="text-right">Balance</TableHead>{showTransactionActions && <TableHead className="text-right">Actions</TableHead>}</TableRow></TableHeader>
                  <TableBody>
                    {loading ? <TableRow><TableCell colSpan={transactionColumnCount} className="h-52 text-center text-muted-foreground"><Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />Loading transactions…</TableCell></TableRow> : error ? <TableRow><TableCell colSpan={transactionColumnCount} className="h-52 text-center"><p className="text-sm text-destructive">{error}</p><Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => void loadAccountBook()}>Try again</Button></TableCell></TableRow> : accountBookData?.transactions?.length ? accountBookData.transactions.map((transaction) => <TableRow key={transaction.id}><TableCell className="whitespace-nowrap">{transaction.recordCode || "—"}</TableCell><TableCell className="whitespace-nowrap"><IstTimestamp value={transaction.createdAt} fallback="Unavailable" /></TableCell><TableCell className="min-w-52"><p className="font-medium">{transaction.counterpartyName || transaction.description || "Bank transaction"}</p><p className="text-xs text-muted-foreground">{transaction.referenceNumber || transaction.description || "No reference"}</p></TableCell><TableCell className="whitespace-nowrap">{getBankAccountInitiatorName(transaction.createdBy)}</TableCell><TableCell><Badge variant="outline">{transaction.type.replaceAll("_", " ")}</Badge></TableCell><TableCell className="text-right font-semibold tabular-nums text-emerald-700">{transaction.direction === "CREDIT" ? formatBankAccountMoney(transaction.amount) : "—"}</TableCell><TableCell className="text-right font-semibold tabular-nums text-rose-700">{transaction.direction === "DEBIT" ? formatBankAccountMoney(transaction.amount) : "—"}</TableCell><TableCell className="text-right font-medium tabular-nums">{formatBankAccountMoney(transaction.balanceAfter)}</TableCell>
                      {showTransactionActions && (
                        <TableCell className="text-right">
                          {isOrderTransaction(transaction) ? (
                            <div className="inline-flex gap-1" title="Order-linked transactions are locked">
                              <Button type="button" variant="ghost" size="icon" disabled aria-label="Edit transaction (order-linked)">
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button type="button" variant="ghost" size="icon" disabled aria-label="Delete transaction (order-linked)">
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          ) : canDeleteTransactions && transaction.canDelete && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="text-destructive"
                              onClick={() => setDeleteTarget(transaction)}
                              aria-label={transaction.recordCode ? `Delete transaction ${transaction.recordCode}` : "Delete transaction"}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </TableCell>
                      )}
                    </TableRow>) : <TableRow><TableCell colSpan={transactionColumnCount} className="h-52 text-center"><BookOpen className="mx-auto mb-2 h-8 w-8 text-muted-foreground/60" /><p className="font-medium">No transactions found</p><p className="mt-1 text-sm text-muted-foreground">Adjust the filters or use Add Fund to record the first credit.</p></TableCell></TableRow>}
                    {!loading && !error ? <TableRow className="border-t-2 bg-muted/40 font-semibold"><TableCell colSpan={5} className="text-right">Total</TableCell><TableCell className="text-right tabular-nums text-emerald-700">{formatBankAccountMoney(accountBookData?.summary?.totalCredits ?? "0")}</TableCell><TableCell className="text-right tabular-nums text-rose-700">{formatBankAccountMoney(accountBookData?.summary?.totalDebits ?? "0")}</TableCell><TableCell colSpan={showTransactionActions ? 2 : 1} /></TableRow> : null}
                  </TableBody>
                </Table>
              </div>
              {!loading && !error ? <TablePagination page={page} totalItems={Number(accountBookData?.pagination?.total) || 0} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(value) => { setPageSize(value); setPage(1) }} itemLabel="transactions" /> : null}
            </CardContent>
          </Card>
        ) : null}

      </div>

      <Dialog open={addFundOpen} onOpenChange={setAddFundOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add fund</DialogTitle>
            <DialogDescription>
              Record a credit in {accountBookData?.account?.bankName || "this bank account"}. Current balance: {formatBankAccountMoney(accountBookData?.account?.currentBalance)}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitAddFund} className="space-y-4">
            <div className="space-y-2"><Label htmlFor="add-fund-amount">Amount</Label><Input id="add-fund-amount" value={addFundForm.amount} onChange={(event) => setAddFundForm((current) => ({ ...current, amount: event.target.value }))} inputMode="decimal" placeholder="0.00" autoFocus required disabled={submitting} /></div>
            <div className="space-y-2"><Label htmlFor="add-fund-counterparty">Payment source</Label><Input id="add-fund-counterparty" value={addFundForm.counterpartyName} onChange={(event) => setAddFundForm((current) => ({ ...current, counterpartyName: event.target.value }))} maxLength={200} placeholder="Retail customer" disabled={submitting} /></div>
            <div className="space-y-2"><Label htmlFor="add-fund-reference">Reference number</Label><Input id="add-fund-reference" value={addFundForm.referenceNumber} onChange={(event) => setAddFundForm((current) => ({ ...current, referenceNumber: event.target.value }))} maxLength={191} placeholder="Deposit or UTR reference" disabled={submitting} /></div>
            <div className="space-y-2"><Label htmlFor="add-fund-description">Description</Label><Textarea id="add-fund-description" value={addFundForm.description} onChange={(event) => setAddFundForm((current) => ({ ...current, description: event.target.value }))} maxLength={5000} placeholder="Optional note" disabled={submitting} /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddFundOpen(false)} disabled={submitting}>Cancel</Button>
              <Button type="submit" disabled={submitting}>{submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CircleDollarSign className="mr-2 h-4 w-4" />}Add fund</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={transferOpen} onOpenChange={setTransferOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Transfer funds</DialogTitle>
            <DialogDescription>Move funds from this account to another active internal account.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitTransfer} className="space-y-4">
            <div className="space-y-2"><Label>From account</Label><div className="flex h-10 items-center rounded-md border border-input bg-muted/40 px-3 text-sm">{selectedTransferFromAccount ? <BankAccountOptionLabel account={selectedTransferFromAccount} /> : "Loading account…"}</div></div>
            <div className="space-y-2">
              <Label htmlFor="to-account">To account</Label>
              <Select value={transferForm.toBankAccountId} onValueChange={(value) => setTransferForm((current) => ({ ...current, toBankAccountId: value }))} disabled={transferAccountsLoading || submitting}>
                <SelectTrigger id="to-account"><SelectValue placeholder={transferAccountsLoading ? "Loading accounts…" : "Select destination account"}>{selectedTransferToAccount ? <BankAccountOptionLabel account={selectedTransferToAccount} /> : undefined}</SelectValue></SelectTrigger>
                <SelectContent>{transferAccounts.map((account) => <SelectItem key={account.id} value={account.id} disabled={account.id === accountId}><BankAccountOptionLabel account={account} /></SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="transfer-amount">Amount</Label><Input id="transfer-amount" value={transferForm.amount} onChange={(event) => setTransferForm((current) => ({ ...current, amount: event.target.value }))} inputMode="decimal" placeholder="0.00" required disabled={submitting} /></div>
              <div className="space-y-2"><Label htmlFor="transfer-reference">Reference number</Label><Input id="transfer-reference" value={transferForm.referenceNumber} onChange={(event) => setTransferForm((current) => ({ ...current, referenceNumber: event.target.value }))} maxLength={191} placeholder="UTR or reference" disabled={submitting} /></div>
            </div>
            <div className="space-y-2"><Label htmlFor="transfer-description">Description</Label><Textarea id="transfer-description" value={transferForm.description} onChange={(event) => setTransferForm((current) => ({ ...current, description: event.target.value }))} maxLength={5000} placeholder="Optional transfer note" disabled={submitting} /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTransferOpen(false)} disabled={submitting}>Cancel</Button>
              <Button type="submit" disabled={submitting || transferAccountsLoading || !transferAccounts.some((account) => account.id !== accountId)}>{submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ArrowRightLeft className="mr-2 h-4 w-4" />}Transfer funds</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && !deleting && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete transaction?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget && `This will permanently remove the ${formatBankAccountMoney(deleteTarget.amount)} ${deleteTarget.direction.toLowerCase()}${deleteTarget.recordCode ? ` (record ${deleteTarget.recordCode})` : ""} and recalculate the account balance.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleting}
              onClick={(event) => { event.preventDefault(); void deleteTransaction() }}
            >
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete transaction
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
