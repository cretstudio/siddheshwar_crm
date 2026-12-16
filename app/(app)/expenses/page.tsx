"use client"

import { FormEvent, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ChevronLeft, ChevronRight, Download, Loader2, Pencil, Plus, Trash2 } from "lucide-react"
import { useSearchParams } from "next/navigation"

import { BankAccountOptionLabel } from "@/components/bank-account-option-label"
import { DateInput } from "@/components/date-input"
import { IstTimestamp } from "@/components/ist-timestamp"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { useAuth } from "@/hooks/use-auth"
import { useToast } from "@/hooks/use-toast"
import { apiFetch, apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { getBankAccountDateRange, getBankAccountInitiatorName, type BankAccountDatePreset } from "@/lib/bank-accounts"
import { buildExpenseHistoryQuery, buildExpensePayload, buildTransactionCategoriesQuery, formatExpenseAmountInput, formatExpenseMoney, getExpenseEditMode, isExpenseTransaction, isValidExpenseAmount } from "@/lib/expenses"
import { getAuthAccessElements } from "@/lib/navigation"
import { isSuperAdminUser } from "@/lib/store/auth-slice"

type BankAccountOption = { id: string; name: string | null; bankName: string | null; accountNumber?: string | null }
type TransactionCategory = { id: string; name: string }
type Counterparty = { id: string; name: string }
type Pagination = { hasNextPage?: boolean }
type ListResponse<T> = { data?: T[]; pagination?: Pagination; message?: string; error?: string }
type BankTransaction = {
  id: string
  direction: "CREDIT" | "DEBIT"
  amount: string
  counterpartyName?: string | null
  counterpartyId?: string | null
  description?: string | null
  referenceNumber?: string | null
  type?: string | null
  transferId?: string | null
  orderId?: string | null
  paymentId?: string | null
  reversalOfTransactionId?: string | null
  recordCode?: string | null
  createdAt?: string | null
  createdBy?: { id: string; name: string } | null
  transactionCategoryId?: string | null
  hasLifetimeCategoryEdit?: boolean
  transactionCategory?: { id?: string | null; name?: string | null } | null
  categoryId?: string | null
  category?: { id?: string | null; name?: string | null } | null
  bankAccountId: string
  bankAccount?: { handlerName?: string | null; bankName?: string | null; ownerName?: string | null } | null
}
type TransactionHistoryResponse = {
  transactions?: BankTransaction[]
  category?: TransactionCategory | null
  pagination?: { totalPages?: number }
  summary?: { filteredTotalExpenseAmount?: string | number | null }
  message?: string
  error?: string
}
type ExpenseDatePreset = BankAccountDatePreset | "ALL_TIME"
type TransactionForm = {
  bankAccountId: string
  amount: string
  counterpartyName: string
  receiverSelection: string
  categoryId: string
  referenceNumber: string
  description: string
}

const NO_RECEIVER = "NO_RECEIVER"
const CUSTOM_RECEIVER = "CUSTOM_RECEIVER"
const ALL_BANKS = "ALL_BANKS"
const ALL_CATEGORIES = "ALL_CATEGORIES"
const emptyTransactionForm: TransactionForm = {
  bankAccountId: "",
  amount: "",
  counterpartyName: "",
  receiverSelection: NO_RECEIVER,
  categoryId: "",
  referenceNumber: "",
  description: "",
}
const apiError = (data: { message?: string; error?: string }, fallback: string) => data.message || data.error || fallback
const createIdempotencyKey = () => typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
  ? `bank-transaction-${crypto.randomUUID()}`
  : `bank-transaction-${Date.now()}-${Math.random().toString(36).slice(2)}`

async function fetchEveryPage<T>(urlForPage: (page: number) => string) {
  const rows: T[] = []
  let page = 1
  let hasNextPage = true
  while (hasNextPage) {
    const response = await apiFetchDeduped(urlForPage(page))
    const data: ListResponse<T> = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(apiError(data, "Unable to load expense options."))
    if (Array.isArray(data.data)) rows.push(...data.data)
    hasNextPage = Boolean(data.pagination?.hasNextPage)
    page += 1
  }
  return rows
}

async function fetchExpenseHistory(query: string) {
  const response = await apiFetchDeduped(`${API_ROUTES.transactionCategories.transactions}?${query}`)
  const data: TransactionHistoryResponse = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(apiError(data, "Unable to load expenses."))
  return data
}

export default function ExpensesPage() {
  return (
    <Suspense fallback={<p className="py-6 text-sm text-muted-foreground">Loading expenses…</p>}>
      <ExpenseHistoryFromUrl />
    </Suspense>
  )
}

function ExpenseHistoryFromUrl() {
  const searchParams = useSearchParams()
  const initialCategoryId = searchParams.get("transactionCategoryId")?.trim() || ALL_CATEGORIES
  return <ExpensesPageContent key={initialCategoryId} initialCategoryId={initialCategoryId} />
}

function ExpensesPageContent({ initialCategoryId }: { initialCategoryId: string }) {
  const { user } = useAuth()
  const { toast } = useToast()
  const [accounts, setAccounts] = useState<BankAccountOption[]>([])
  const [categories, setCategories] = useState<TransactionCategory[]>([])
  const [counterparties, setCounterparties] = useState<Counterparty[]>([])
  const [optionsLoading, setOptionsLoading] = useState(false)
  const [accountsError, setAccountsError] = useState("")
  const [categoriesError, setCategoriesError] = useState("")
  const [counterpartiesError, setCounterpartiesError] = useState("")
  const optionsStarted = useRef(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [editingTransaction, setEditingTransaction] = useState<BankTransaction | null>(null)
  const [form, setForm] = useState<TransactionForm>(emptyTransactionForm)
  const [idempotencyKey, setIdempotencyKey] = useState("")
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<BankTransaction | null>(null)
  const initialDateRange = useMemo(() => getBankAccountDateRange("LAST_7_DAYS"), [])
  const [historyAccountId, setHistoryAccountId] = useState(ALL_BANKS)
  const [historyCategoryId, setHistoryCategoryId] = useState(initialCategoryId)
  const [keywordInput, setKeywordInput] = useState("")
  const [keyword, setKeyword] = useState("")
  const [historyCategory, setHistoryCategory] = useState<TransactionCategory | null>(null)
  const [datePreset, setDatePreset] = useState<ExpenseDatePreset>("LAST_7_DAYS")
  const [fromDate, setFromDate] = useState(initialDateRange.fromDate)
  const [toDate, setToDate] = useState(initialDateRange.toDate)
  const [transactions, setTransactions] = useState<BankTransaction[]>([])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [totalPages, setTotalPages] = useState(1)
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState("")
  const [historySummary, setHistorySummary] = useState<{ query: string; amount: string | number | null } | null>(null)
  const historyRequestSequence = useRef(0)
  const firstPageQuery = buildExpenseHistoryQuery({
    page: 1,
    limit: pageSize,
    bankAccountId: historyAccountId === ALL_BANKS ? undefined : historyAccountId,
    transactionCategoryId: historyCategoryId === ALL_CATEGORIES ? undefined : historyCategoryId,
    keyword,
    startDate: fromDate,
    endDate: toDate,
  }).toString()
  const filteredTotalExpenseAmount = historySummary?.query === firstPageQuery ? historySummary.amount : null
  const selectedHistoryCategory = historyCategory?.id === historyCategoryId ? historyCategory : null

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setKeyword(keywordInput.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [keywordInput])

  const access = useMemo(() => getAuthAccessElements(user), [user])
  const hasExpenseModule = isSuperAdminUser(user) || access.has("expenses")
  const canCreate = hasExpenseModule || access.has("expense-create") || access.has("bank-account-transaction-create")
  const canUpdate = hasExpenseModule || access.has("expense-update") || access.has("bank-account-transaction-update")
  const canDelete = hasExpenseModule || access.has("expense-delete") || access.has("bank-account-transaction-delete")
  const amountAlignment = canUpdate || canDelete ? "text-center" : "text-right"
  const receiverNames = useMemo(() => new Map(counterparties.map(({ id, name }) => [id, name])), [counterparties])
  const defaultCategoryId = categories.find((category) => category.name.trim().toLowerCase() === "no category")?.id
  const formCategoryId = form.categoryId || (editingTransaction ? "" : defaultCategoryId ?? "")
  const editMode = getExpenseEditMode(editingTransaction)
  const categoryChanged = Boolean(formCategoryId) &&
    formCategoryId !== (editingTransaction?.transactionCategoryId || editingTransaction?.categoryId)

  const loadOptions = useCallback(async () => {
    setOptionsLoading(true)
    setAccountsError("")
    setCategoriesError("")
    setCounterpartiesError("")
    const [bankResult, categoryResult, counterpartyResult] = await Promise.allSettled([
        fetchEveryPage<BankAccountOption>((page) => {
          const query = new URLSearchParams({ mode: "DROPDOWN", page: String(page), limit: "100", sort: "newest" })
          return `${API_ROUTES.bankAccounts.base}?${query}`
        }),
        fetchEveryPage<TransactionCategory>((page) => {
          const query = buildTransactionCategoriesQuery({ mode: "dropdown", page, limit: 100, sort: "newest" })
          return `${API_ROUTES.transactionCategories.base}?${query}`
        }),
        fetchEveryPage<Counterparty>((page) => {
          const query = new URLSearchParams({ mode: "DROPDOWN", page: String(page), limit: "100" })
          return `${API_ROUTES.counterparties.base}?${query}`
        }),
    ])

    if (bankResult.status === "fulfilled") setAccounts(bankResult.value)
    else { setAccounts([]); setAccountsError(bankResult.reason instanceof Error ? bankResult.reason.message : "Unable to load bank accounts.") }

    if (categoryResult.status === "fulfilled") setCategories(categoryResult.value)
    else { setCategories([]); setCategoriesError(categoryResult.reason instanceof Error ? categoryResult.reason.message : "Unable to load expense categories.") }

    if (counterpartyResult.status === "fulfilled") setCounterparties(counterpartyResult.value)
    else {
      setCounterparties([])
      setCounterpartiesError(counterpartyResult.reason instanceof Error ? counterpartyResult.reason.message : "Unable to load receivers.")
    }

    if ([bankResult, categoryResult, counterpartyResult].some((result) => result.status === "rejected")) {
      toast({ title: "Some dropdown options could not be loaded", description: "Use Retry dropdowns after checking the error shown in the form.", variant: "destructive" })
    }
    setOptionsLoading(false)
  }, [toast])

  useEffect(() => {
    if (optionsStarted.current) return
    optionsStarted.current = true
    void loadOptions()
  }, [loadOptions])

  const loadTransactions = useCallback(async (refreshSummary = false) => {
    const requestSequence = ++historyRequestSequence.current
    setHistoryLoading(true)
    setHistoryError("")
    try {
      const query = new URLSearchParams(firstPageQuery)
      query.set("page", String(page))
      const [data, refreshedFirstPage] = await Promise.all([
        fetchExpenseHistory(query.toString()),
        refreshSummary && page > 1 ? fetchExpenseHistory(firstPageQuery).catch(() => null) : null,
      ])
      if (requestSequence !== historyRequestSequence.current) return

      if (page === 1 || refreshSummary) {
        const summary = (page === 1 ? data : refreshedFirstPage)?.summary
        setHistorySummary({ query: firstPageQuery, amount: summary?.filteredTotalExpenseAmount ?? null })
      }
      const nextTotalPages = Math.max(1, data.pagination?.totalPages ?? 1)
      setTotalPages(nextTotalPages)
      setHistoryCategory(data.category ?? null)
      setTransactions((data.transactions ?? []).filter(isExpenseTransaction))
      if (page > nextTotalPages) setPage(nextTotalPages)
    } catch (cause) {
      if (requestSequence === historyRequestSequence.current) {
        setTransactions([])
        setHistoryError(cause instanceof Error ? cause.message : "Unable to load expenses.")
      }
    } finally {
      if (requestSequence === historyRequestSequence.current) setHistoryLoading(false)
    }
  }, [firstPageQuery, page])

  useEffect(() => {
    void loadTransactions()
  }, [loadTransactions])


  const changeDatePreset = (value: ExpenseDatePreset) => {
    const range = value === "ALL_TIME" ? { fromDate: "", toDate: "" } : getBankAccountDateRange(value)
    setDatePreset(value)
    setFromDate(range.fromDate)
    setToDate(range.toDate)
    setPage(1)
  }

  const openCreate = () => {
    setEditingTransaction(null)
    setForm({ ...emptyTransactionForm, bankAccountId: historyAccountId === ALL_BANKS ? "" : historyAccountId })
    setIdempotencyKey(createIdempotencyKey())
    setCreateOpen(true)
  }

  const openEdit = (transaction: BankTransaction) => {
    if (getExpenseEditMode(transaction) === "locked") return
    setEditingTransaction(transaction)
    setForm({
      bankAccountId: transaction.bankAccountId || "",
      amount: formatExpenseAmountInput(transaction.amount || ""),
      counterpartyName: transaction.counterpartyName || "",
      receiverSelection: transaction.counterpartyId || (transaction.counterpartyName ? CUSTOM_RECEIVER : NO_RECEIVER),
      categoryId: transaction.transactionCategoryId || transaction.categoryId || "",
      referenceNumber: transaction.referenceNumber || "",
      description: transaction.description || "",
    })
    setCreateOpen(true)
  }

  const saveTransaction = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const currentEditMode = getExpenseEditMode(editingTransaction)
    if (saving || currentEditMode === "locked") return
    if (currentEditMode === "category" && (!categoryChanged || optionsLoading || categoriesError)) return
    if (currentEditMode === "full" && (!form.bankAccountId || !isValidExpenseAmount(form.amount))) {
      toast({ title: "Complete the required fields", description: "Choose an account, then enter an amount greater than zero.", variant: "destructive" })
      return
    }
    if (currentEditMode === "full" && form.receiverSelection === CUSTOM_RECEIVER && !form.counterpartyName.trim()) {
      toast({ title: "Enter a custom receiver name", variant: "destructive" })
      return
    }
    const savedReceiver = form.receiverSelection !== CUSTOM_RECEIVER && form.receiverSelection !== NO_RECEIVER
    const payload = currentEditMode === "category"
      ? { transactionCategoryId: formCategoryId }
      : buildExpensePayload({
          ...form,
          categoryId: formCategoryId,
          counterpartyId: savedReceiver ? form.receiverSelection : undefined,
          counterpartyName: form.receiverSelection === CUSTOM_RECEIVER ? form.counterpartyName : "",
        }, editingTransaction)

    setSaving(true)
    try {
      const response = await apiFetch(editingTransaction
        ? `${API_ROUTES.bankAccounts.transaction(form.bankAccountId, editingTransaction.id)}/update`
        : API_ROUTES.bankAccounts.transactions(form.bankAccountId), {
        method: "POST",
        ...(editingTransaction ? {} : { headers: { "Idempotency-Key": idempotencyKey } }),
        body: JSON.stringify(payload),
      })
      const data: { message?: string; error?: string } = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(apiError(data, "Unable to save expense."))

      setCreateOpen(false)
      setEditingTransaction(null)
      setForm(emptyTransactionForm)
      await loadTransactions(true)
      toast({ title: editingTransaction ? "Expense updated" : "Expense saved", description: data.message || (editingTransaction ? "The expense was updated successfully." : "The expense was recorded successfully.") })
    } catch (cause) {
      toast({ title: "Unable to save expense", description: cause instanceof Error ? cause.message : "Please try again.", variant: "destructive" })
    } finally {
      setSaving(false)
    }
  }

  const deleteTransaction = async () => {
    if (!deleteTarget?.bankAccountId || deleting) return
    setDeleting(true)
    try {
      const response = await apiFetch(API_ROUTES.bankAccounts.transaction(deleteTarget.bankAccountId, deleteTarget.id), { method: "DELETE" })
      const data: { message?: string; error?: string } = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(apiError(data, "Unable to delete expense."))
      setDeleteTarget(null)
      await loadTransactions(true)
      toast({ title: "Expense deleted", description: data.message || "The expense was deleted successfully." })
    } catch (cause) {
      toast({ title: "Unable to delete expense", description: cause instanceof Error ? cause.message : "Please try again.", variant: "destructive" })
    } finally { setDeleting(false) }
  }

  const exportExpenses = async () => {
    if (exporting) return
    setExporting(true)
    try {
      const query = buildExpenseHistoryQuery({
        page,
        limit: pageSize,
        bankAccountId: historyAccountId === ALL_BANKS ? undefined : historyAccountId,
        transactionCategoryId: historyCategoryId === ALL_CATEGORIES ? undefined : historyCategoryId,
        keyword,
        startDate: fromDate,
        endDate: toDate,
      })
      const response = await apiFetch(`${API_ROUTES.transactionCategories.transactionsExport}?${query.toString()}`, {
        headers: { Accept: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
      })
      if (!response.ok) {
        const data: { message?: string; error?: string } = await response.json().catch(() => ({}))
        throw new Error(apiError(data, "Unable to export expenses."))
      }

      const blob = await response.blob()
      const contentDisposition = response.headers.get("content-disposition")
      const filenameMatch = contentDisposition?.match(/filename\*?=(?:UTF-8''|")?([^";]+)/i)
      const filename = filenameMatch?.[1] ? decodeURIComponent(filenameMatch[1]) : "expenses.xlsx"
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = filename
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      toast({ title: "Export ready", description: "Expenses were exported to Excel." })
    } catch (requestError) {
      toast({ title: "Unable to export expenses", description: requestError instanceof Error ? requestError.message : "Please try again.", variant: "destructive" })
    } finally {
      setExporting(false)
    }
  }

  const getTransactionCategoryName = (transaction: BankTransaction) => {
    const categoryId = transaction.transactionCategoryId || transaction.categoryId
    return transaction.transactionCategory?.name || transaction.category?.name ||
      categories.find((category) => category.id === categoryId)?.name ||
      (selectedHistoryCategory?.id === categoryId ? selectedHistoryCategory?.name : null) || "—"
  }
  const getReceiverName = (transaction: BankTransaction) =>
    transaction.counterpartyName || receiverNames.get(transaction.counterpartyId || "")
  const getBankAccountName = (transaction: BankTransaction) =>
    transaction.bankAccount?.handlerName || transaction.bankAccount?.bankName || transaction.bankAccount?.ownerName

  return <div className="space-y-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div><h1 className="text-3xl font-bold tracking-tight">Expenses</h1><p className="mt-1 text-muted-foreground">Record and review expenses paid from your bank accounts.</p></div>
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" onClick={() => void exportExpenses()} disabled={exporting || historyLoading}>
          {exporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
          Export
        </Button>
        {canCreate && <Button onClick={openCreate}><Plus className="mr-2 h-4 w-4" />Add Expense</Button>}
      </div>
    </div>

    <Card>
      <CardHeader className="gap-4 border-b">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Expense history</CardTitle>
            <CardDescription>Review categorized expenses across all banks or one selected account.</CardDescription>
          </div>
          {!historyError && filteredTotalExpenseAmount != null && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 sm:min-w-44 sm:text-right dark:border-rose-900 dark:bg-rose-950/40">
              <p className="text-xs font-medium text-rose-800 dark:text-rose-200">Total Expenses</p>
              <p className="text-xl font-bold tabular-nums text-rose-950 dark:text-rose-100">{formatExpenseMoney(filteredTotalExpenseAmount)}</p>
            </div>
          )}
        </div>
        <div className={`grid gap-3 sm:grid-cols-2 ${datePreset === "CUSTOM_RANGE" ? "xl:grid-cols-6" : datePreset === "SINGLE_DATE" ? "xl:grid-cols-5" : "xl:grid-cols-4"}`}>
          <div className="space-y-2">
            <Label htmlFor="expense-keyword">Search expenses</Label>
            <Input id="expense-keyword" value={keywordInput} onChange={(event) => setKeywordInput(event.target.value)} placeholder="Search by keyword" />
          </div>
          <div className="space-y-2">
            <Label>Bank account</Label>
            <Select value={historyAccountId} onValueChange={(value) => { setHistoryAccountId(value); setPage(1) }} disabled={optionsLoading || Boolean(accountsError)}>
              <SelectTrigger><SelectValue placeholder={optionsLoading ? "Loading bank accounts…" : "Select bank account"} /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_BANKS}>All banks</SelectItem>
                {optionsLoading ? <SelectItem value="BANK_LOADING" disabled>Loading bank accounts…</SelectItem>
                  : accountsError ? <SelectItem value="BANK_ERROR" disabled>Unable to load bank accounts</SelectItem>
                    : accounts.length ? accounts.map((account) => <SelectItem key={account.id} value={account.id}><BankAccountOptionLabel account={account} /></SelectItem>)
                      : <SelectItem value="BANK_EMPTY" disabled>No bank accounts found</SelectItem>}
              </SelectContent>
            </Select>
            {accountsError && <p className="text-xs text-destructive">{accountsError}</p>}
          </div>
          <div className="space-y-2">
            <Label>Category</Label>
            <Select value={historyCategoryId} onValueChange={(value) => { setHistoryCategoryId(value); setPage(1) }} disabled={optionsLoading || Boolean(categoriesError)}>
              <SelectTrigger aria-label="Filter expenses by category"><SelectValue placeholder={optionsLoading ? "Loading categories…" : "Select category"} /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_CATEGORIES}>All categories</SelectItem>
                {historyCategoryId !== ALL_CATEGORIES && !categories.some((category) => category.id === historyCategoryId) && (
                  <SelectItem value={historyCategoryId}>{selectedHistoryCategory?.name || "Selected category"}</SelectItem>
                )}
                {optionsLoading ? <SelectItem value="HISTORY_CATEGORY_LOADING" disabled>Loading categories…</SelectItem>
                  : categoriesError ? <SelectItem value="HISTORY_CATEGORY_ERROR" disabled>Unable to load categories</SelectItem>
                    : categories.length ? categories.map((category) => <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>)
                      : <SelectItem value="HISTORY_CATEGORY_EMPTY" disabled>No expense categories found</SelectItem>}
              </SelectContent>
            </Select>
            {categoriesError && <p className="text-xs text-destructive">{categoriesError}</p>}
          </div>
          <div className="space-y-2">
            <Label>Date range</Label>
            <Select value={datePreset} onValueChange={(value: ExpenseDatePreset) => changeDatePreset(value)}>
              <SelectTrigger aria-label="Filter expenses by date"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL_TIME">All Time</SelectItem><SelectItem value="TODAY">Today</SelectItem><SelectItem value="YESTERDAY">Yesterday</SelectItem><SelectItem value="LAST_7_DAYS">Last 7 Days</SelectItem><SelectItem value="LAST_30_DAYS">Last 30 Days</SelectItem><SelectItem value="THIS_MONTH">This Month</SelectItem><SelectItem value="LAST_MONTH">Last Month</SelectItem><SelectItem value="THIS_MONTH_LAST_YEAR">This month last year</SelectItem><SelectItem value="THIS_YEAR">This Year</SelectItem><SelectItem value="LAST_YEAR">Last Year</SelectItem><SelectItem value="CURRENT_FINANCIAL_YEAR">Current financial year</SelectItem><SelectItem value="LAST_FINANCIAL_YEAR">Last financial year</SelectItem><SelectItem value="SINGLE_DATE">Single Date</SelectItem><SelectItem value="CUSTOM_RANGE">Custom Range</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {datePreset === "SINGLE_DATE" && <div className="space-y-2"><Label>Date</Label><DateInput value={fromDate} onChange={(value) => { setFromDate(value); setToDate(value); setPage(1) }} ariaLabel="Expense date" /></div>}
          {datePreset === "CUSTOM_RANGE" && <><div className="space-y-2"><Label>From</Label><DateInput value={fromDate} onChange={(value) => { setFromDate(value); setPage(1) }} ariaLabel="Expenses from date" /></div><div className="space-y-2"><Label>To</Label><DateInput value={toDate} min={fromDate || undefined} onChange={(value) => { setToDate(value); setPage(1) }} ariaLabel="Expenses to date" /></div></>}
        </div>
      </CardHeader>
      <CardContent>
        <div className="my-4 overflow-hidden rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-left">Date</TableHead>
                <TableHead className="text-left">Record Code</TableHead>
                <TableHead className="text-center">Bank account</TableHead>
                <TableHead className="text-center">Category</TableHead>
                <TableHead className="text-center">Receiver</TableHead>
                <TableHead className="text-center">Description</TableHead>
                <TableHead className="text-center">Initiated By</TableHead>
                <TableHead className={amountAlignment}>Amount</TableHead>
                {(canUpdate || canDelete) && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
          {historyLoading ? <TableRow><TableCell colSpan={canUpdate || canDelete ? 9 : 8} className="h-40 text-center text-muted-foreground"><Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />Loading expenses…</TableCell></TableRow>
            : historyError ? <TableRow><TableCell colSpan={canUpdate || canDelete ? 9 : 8} className="h-40 text-center"><p className="text-sm text-destructive">{historyError}</p><Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => void loadTransactions()}>Try again</Button></TableCell></TableRow>
              : transactions.length ? transactions.map((transaction) => (
                <TableRow key={`${transaction.bankAccountId}:${transaction.id}`}>
                  <TableCell className="whitespace-nowrap text-left"><IstTimestamp value={transaction.createdAt} fallback="Unavailable" /></TableCell>
                  <TableCell className="whitespace-nowrap text-left">{transaction.recordCode || "—"}</TableCell>
                  <TableCell className="text-center">{getBankAccountName(transaction) || "—"}</TableCell>
                  <TableCell className="text-center">{getTransactionCategoryName(transaction)}</TableCell>
                  <TableCell className="text-center">{getReceiverName(transaction) || "—"}</TableCell>
                  <TableCell className="text-center">{transaction.description || "—"}</TableCell>
                  <TableCell className="whitespace-nowrap text-center">{getBankAccountInitiatorName(transaction.createdBy)}</TableCell>
                  <TableCell className={`${amountAlignment} font-semibold tabular-nums text-rose-700`}>−{formatExpenseMoney(transaction.amount)}</TableCell>
                  {(canUpdate || canDelete) && (
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {canUpdate && <Button type="button" variant="ghost" size="icon" disabled={getExpenseEditMode(transaction) === "locked"} onClick={() => openEdit(transaction)} aria-label="Edit expense"><Pencil className="h-4 w-4" /></Button>}
                        {canDelete && <Button type="button" variant="ghost" size="icon" className="text-destructive" onClick={() => setDeleteTarget(transaction)} aria-label="Delete expense"><Trash2 className="h-4 w-4" /></Button>}
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))
                : <TableRow><TableCell colSpan={canUpdate || canDelete ? 9 : 8} className="h-40 text-center text-muted-foreground">{totalPages > 1 ? "No manual expenses on this page." : "No expenses found for the selected banks, categories, and date range."}</TableCell></TableRow>}
            </TableBody>
          </Table>
        </div>
        {!historyLoading && !historyError && <div className="flex flex-col gap-3 border-t px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground">{transactions.length} {transactions.length === 1 ? "expense" : "expenses"} on this page</p>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={String(pageSize)} onValueChange={(value) => { setPageSize(Number(value)); setPage(1) }}><SelectTrigger className="h-9 w-28" aria-label="Expenses per page"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="10">View 10</SelectItem><SelectItem value="20">View 20</SelectItem><SelectItem value="50">View 50</SelectItem><SelectItem value="100">View 100</SelectItem></SelectContent></Select>
            <Button type="button" variant="outline" size="icon" className="h-9 w-9" aria-label="Previous page" onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1}><ChevronLeft className="h-4 w-4" /></Button>
            <span className="min-w-24 text-center">Page {page} of {totalPages}</span>
            <Button type="button" variant="outline" size="icon" className="h-9 w-9" aria-label="Next page" onClick={() => setPage(Math.min(totalPages, page + 1))} disabled={page >= totalPages}><ChevronRight className="h-4 w-4" /></Button>
          </div>
        </div>}
      </CardContent>
    </Card>

    <Dialog open={createOpen} onOpenChange={(open) => !saving && setCreateOpen(open)}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
        onPointerDownOutside={(event) => event.preventDefault()}
      >
        <form onSubmit={saveTransaction}>
          <DialogHeader>
            <DialogTitle>{editMode === "category" ? "Edit Expense Category" : editingTransaction ? "Edit Expense" : "Add Expense"}</DialogTitle>
            <DialogDescription>
              {editMode === "category" ? "The category stays editable after the 30-day window for other fields." : editingTransaction ? "Update this manual bank transaction." : "Record an expense against the selected bank account."}
            </DialogDescription>
          </DialogHeader>
          {(accountsError || categoriesError || counterpartiesError) && <div className="flex items-center justify-between gap-3 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm"><span>Some dropdowns could not be loaded.</span><Button type="button" variant="outline" size="sm" onClick={() => void loadOptions()} disabled={optionsLoading}>Retry dropdowns</Button></div>}
          <div className="grid gap-4 py-5 sm:grid-cols-2">
            <div className="space-y-2"><Label>Bank account *</Label><Select value={form.bankAccountId} onValueChange={(value) => setForm((current) => ({ ...current, bankAccountId: value }))} disabled={Boolean(editingTransaction) || saving || optionsLoading || Boolean(accountsError)}><SelectTrigger><SelectValue placeholder={optionsLoading ? "Loading bank accounts…" : "Select bank account"} /></SelectTrigger><SelectContent>{optionsLoading ? <SelectItem value="FORM_BANK_LOADING" disabled>Loading bank accounts…</SelectItem> : accountsError ? <SelectItem value="FORM_BANK_ERROR" disabled>Unable to load bank accounts</SelectItem> : accounts.length ? accounts.map((account) => <SelectItem key={account.id} value={account.id}><BankAccountOptionLabel account={account} /></SelectItem>) : <SelectItem value="FORM_BANK_EMPTY" disabled>No bank accounts found</SelectItem>}</SelectContent></Select>{accountsError && <p className="text-xs text-destructive">{accountsError}</p>}</div>
            <div className="space-y-2">
              <Label htmlFor="expense-amount">Amount *</Label>
              <Input
                id="expense-amount"
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                placeholder="0.00"
                value={form.amount}
                onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))}
                onBlur={() => setForm((current) => ({ ...current, amount: formatExpenseAmountInput(current.amount) }))}
                disabled={saving || editMode !== "full"}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="expense-receiver">Receiver</Label>
              <Select
                value={form.receiverSelection}
                onValueChange={(receiverSelection) => setForm((current) => ({ ...current, receiverSelection }))}
                disabled={saving || optionsLoading || editMode !== "full"}
              >
                <SelectTrigger id="expense-receiver"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_RECEIVER}>No receiver</SelectItem>
                  {editingTransaction?.counterpartyId && !receiverNames.has(editingTransaction.counterpartyId) && (
                    <SelectItem value={editingTransaction.counterpartyId} disabled>
                      {getReceiverName(editingTransaction) || "Current receiver"}
                    </SelectItem>
                  )}
                  {counterparties.map((counterparty) => (
                    <SelectItem key={counterparty.id} value={counterparty.id}>{counterparty.name}</SelectItem>
                  ))}
                  <SelectItem value={CUSTOM_RECEIVER}>Custom</SelectItem>
                </SelectContent>
              </Select>
              {counterpartiesError && <p className="text-xs text-destructive">{counterpartiesError} You can still use Custom.</p>}
              {form.receiverSelection === CUSTOM_RECEIVER && (
                <div className="space-y-2">
                  <Label htmlFor="expense-custom-receiver">Custom receiver name</Label>
                  <Input
                    id="expense-custom-receiver"
                    maxLength={150}
                    value={form.counterpartyName}
                    onChange={(event) => setForm((current) => ({ ...current, counterpartyName: event.target.value }))}
                    disabled={saving || editMode !== "full"}
                    placeholder="Enter receiver name"
                  />
                </div>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="expense-category">Category</Label>
              <Select
                value={formCategoryId}
                onValueChange={(categoryId) => setForm((current) => ({ ...current, categoryId }))}
                disabled={saving || optionsLoading || Boolean(categoriesError) || editMode === "locked"}
              >
                <SelectTrigger id="expense-category">
                  <SelectValue placeholder={optionsLoading ? "Loading categories…" : "Select category"} />
                </SelectTrigger>
                <SelectContent>
                  {categories.length ? categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>
                  )) : <SelectItem value="CATEGORY_EMPTY" disabled>No expense categories found</SelectItem>}
                </SelectContent>
              </Select>
              {categoriesError && <p className="text-xs text-destructive">{categoriesError} Category is optional.</p>}
            </div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="expense-reference">Reference number</Label><Input id="expense-reference" maxLength={191} value={form.referenceNumber} onChange={(event) => setForm((current) => ({ ...current, referenceNumber: event.target.value }))} disabled={saving || editMode !== "full"} placeholder="e.g. EXP-20261116-001" /></div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="expense-description">Description</Label><Textarea id="expense-description" maxLength={5000} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} disabled={saving || editMode !== "full"} placeholder="Enter expense description" /></div>
          </div>
          <DialogFooter><Button type="button" variant="outline" onClick={() => setCreateOpen(false)} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving || optionsLoading || editMode === "locked" || (editMode === "category" && (!categoryChanged || Boolean(categoriesError)))}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{editingTransaction ? "Save changes" : "Save Expense"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
    <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && !deleting && setDeleteTarget(null)}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>Delete expense?</AlertDialogTitle><AlertDialogDescription>{deleteTarget ? `Delete this ${formatExpenseMoney(deleteTarget.amount)} expense from ${getBankAccountName(deleteTarget) || "the bank account"}? This action cannot be undone.` : ""}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={deleting} onClick={(event) => { event.preventDefault(); void deleteTransaction() }}>{deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Delete expense</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
}
