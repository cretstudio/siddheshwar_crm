"use client"

import type { Dispatch, ReactNode, SetStateAction } from "react"
import { useCallback, useEffect, useState } from "react"
import { ArrowDownCircle, ArrowUpCircle, Eye, Loader2, MoreHorizontal, RotateCcw, Search, User, Wallet } from "lucide-react"

import { DateRangeFilter } from "@/components/date-range-filter"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
import { apiFetch, apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { formatAdminPhone } from "@/lib/admin-phone-display"
import { formatDisplayDate } from "@/lib/date"

const transactionTypes = ["Referral Reward", "Manual Credit", "Manual Debit", "Wallet Redemption", "Refund Credit"] as const
type TransactionType = (typeof transactionTypes)[number]
type WalletFormMode = "credit" | "debit"
type TransactionSort = "createdAt" | "transactionType" | "amount" | "balanceAfterTransaction" | "customerName"
type BalanceSort = "customerName" | "walletBalance" | "totalCredits" | "totalDebits" | "totalRedemptions" | "lastActivity"
type Customer = { id: string; name: string; mobileNumber: string; walletBalance: number }
type Transaction = { id?: string; customerId?: string; customerName: string; mobileNumber: string; transactionType: TransactionType; amount: number; balanceAfterTransaction: number; reference: string; remarks: string; createdAt: string; remainingAmount?: number | null; availableAt?: string | null; expiresAt?: string | null }
type Balance = { customerId?: string; customerName: string; mobileNumber: string; walletBalance: number; totalCredits: number; totalDebits: number; totalRedemptions: number; lastActivity: string | null }
type Summary = { walletBalance: number; credits: number; debits: number; redemptions: number }
type WalletForm = { customerId: string; amount: number; reason: string; remark: string }

const pageSize = 10
const emptySummary: Summary = { walletBalance: 0, credits: 0, debits: 0, redemptions: 0 }
const emptyForm: WalletForm = { customerId: "", amount: 0, reason: "", remark: "" }
const number = (value: unknown) => Number.isFinite(Number(value)) ? Number(value) : 0
const errorMessage = (data: any, fallback: string) => typeof data?.message === "string" ? data.message : fallback
const list = (data: any, key: string): any[] => { const value = data?.[key] ?? data?.data?.[key] ?? data?.data; return Array.isArray(value) ? value : [] }
const isType = (value: unknown): value is TransactionType => typeof value === "string" && transactionTypes.includes(value as TransactionType)
const debitType = (type: TransactionType) => type === "Manual Debit" || type === "Wallet Redemption"
const signedAmount = (item: Transaction) => debitType(item.transactionType) ? -Math.abs(item.amount) : item.amount
const currency = (amount: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount || 0)
const date = (value?: string | null) => formatDisplayDate(value)
const typeClass = (type: TransactionType) => debitType(type) ? "border-red-200 bg-red-50 text-red-700" : type === "Referral Reward" ? "border-blue-200 bg-blue-50 text-blue-700" : "border-emerald-200 bg-emerald-50 text-emerald-700"

function normalizeTransaction(item: any): Transaction {
  const customer = item?.customer && typeof item.customer === "object" ? item.customer : {}
  return { id: item?.id || item?._id || item?.transactionId, customerId: item?.customerId || customer?.id || customer?._id, customerName: item?.customerName || (typeof item?.customer === "string" ? item.customer : "") || customer?.fullName || customer?.name || "Unknown customer", mobileNumber: formatAdminPhone(item?.customerMobileNumber || item?.mobileNumber || customer?.phone), transactionType: isType(item?.transactionType) ? item.transactionType : "Manual Credit", amount: number(item?.amount), balanceAfterTransaction: number(item?.balanceAfterTransaction), reference: item?.reference || "—", remarks: item?.remarks || item?.remark || "", createdAt: item?.transactionDate || item?.createdAt || new Date(0).toISOString(), remainingAmount: item?.remainingAmount ?? null, availableAt: item?.availableAt ?? null, expiresAt: item?.expiresAt ?? null }
}
function normalizeBalance(item: any): Balance {
  const customer = item?.customer && typeof item.customer === "object" ? item.customer : {}
  return { customerId: item?.customerId || item?.id || customer?.id || customer?._id, customerName: item?.customerName || customer?.fullName || customer?.name || "Unknown customer", mobileNumber: formatAdminPhone(item?.customerMobileNumber || customer?.phone), walletBalance: number(item?.walletBalance), totalCredits: number(item?.totalCredits), totalDebits: number(item?.totalDebits), totalRedemptions: number(item?.totalRedemptions), lastActivity: item?.lastActivity || null }
}
function normalizeCustomer(item: any): Customer | null { const id = item?.id || item?._id || item?.mobileNumber; return id ? { id, name: item?.fullName || item?.name || "Unnamed customer", mobileNumber: formatAdminPhone(item?.phone || item?.mobileNumber), walletBalance: number(item?.walletBalance) } : null }

export default function WalletPage() {
  const { toast } = useToast()
  const route = "/wallet"
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [transactionState, setTransactionState] = useState({ total: 0, pages: 1, loading: true, error: "" })
  const [search, setSearch] = useFilterPrefs(route, "search", "")
  const [transactionType, setTransactionType] = useFilterPrefs(route, "transactionType", "all" as "all" | TransactionType)
  const [from, setFrom] = useFilterPrefs(route, "from", "")
  const [to, setTo] = useFilterPrefs(route, "to", "")
  const [transactionPage, setTransactionPage] = useFilterPrefs(route, "transactionPage", 1)

  const [balances, setBalances] = useState<Balance[]>([])
  const [balanceState, setBalanceState] = useState({ total: 0, pages: 1, loading: true, error: "" })
  const [balanceSearch, setBalanceSearch] = useFilterPrefs(route, "balanceSearch", "")
  const [balanceSort, setBalanceSort] = useFilterPrefs(route, "balanceSort", "lastActivity" as BalanceSort)
  const [balanceOrder, setBalanceOrder] = useFilterPrefs(route, "balanceOrder", "desc" as "asc" | "desc")
  const [balancePage, setBalancePage] = useFilterPrefs(route, "balancePage", 1)

  const [summary, setSummary] = useState<Summary>(emptySummary)
  const [summaryLoading, setSummaryLoading] = useState(true)
  const [customers, setCustomers] = useState<Customer[]>([])
  const [customersLoading, setCustomersLoading] = useState(false)
  const [customerSearch, setCustomerSearch] = useState("")
  const [formMode, setFormMode] = useState<WalletFormMode | null>(null)
  const [form, setForm] = useState<WalletForm>(emptyForm)
  const [formError, setFormError] = useState("")
  const [saving, setSaving] = useState(false)
  const [confirmDebit, setConfirmDebit] = useState(false)
  const [viewing, setViewing] = useState<Transaction | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const selectedCustomer = customers.find((customer) => customer.id === form.customerId) || null

  const loadTransactions = useCallback(async () => {
    const query = new URLSearchParams({ page: String(transactionPage), itemPerPage: String(pageSize), sortBy: "createdAt" satisfies TransactionSort, order: "desc" })
    if (search.trim()) query.set("search", search.trim())
    if (transactionType !== "all") query.set("transactionType", transactionType)
    if (from) query.set("startDate", from)
    if (to) query.set("endDate", to)
    setTransactionState((state) => ({ ...state, loading: true, error: "" }))
    try {
      const response = await apiFetchDeduped(`${API_ROUTES.wallet.base}/transactions?${query}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(errorMessage(data, "Unable to load wallet transactions."))
      setTransactions(list(data, "transactions").map(normalizeTransaction))
      setTransactionState({ total: number(data?.total ?? data?.data?.total), pages: Math.max(1, number(data?.pages ?? data?.data?.pages) || 1), loading: false, error: "" })
    } catch (error) { setTransactions([]); setTransactionState({ total: 0, pages: 1, loading: false, error: error instanceof Error ? error.message : "Unable to load wallet transactions." }) }
  }, [from, search, to, transactionPage, transactionType])

  const loadBalances = useCallback(async () => {
    const query = new URLSearchParams({ page: String(balancePage), itemPerPage: String(pageSize), sortBy: balanceSort, order: balanceOrder })
    if (balanceSearch.trim()) query.set("search", balanceSearch.trim())
    setBalanceState((state) => ({ ...state, loading: true, error: "" }))
    try {
      const response = await apiFetchDeduped(`${API_ROUTES.wallet.base}/balances?${query}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(errorMessage(data, "Unable to load wallet balances."))
      setBalances(list(data, "balances").map(normalizeBalance))
      setBalanceState({ total: number(data?.total ?? data?.data?.total), pages: Math.max(1, number(data?.pages ?? data?.data?.pages) || 1), loading: false, error: "" })
    } catch (error) { setBalances([]); setBalanceState({ total: 0, pages: 1, loading: false, error: error instanceof Error ? error.message : "Unable to load wallet balances." }) }
  }, [balanceOrder, balancePage, balanceSearch, balanceSort])

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true)
    try {
      const response = await apiFetchDeduped(`${API_ROUTES.wallet.base}/summary`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(errorMessage(data, "Unable to load wallet summary."))
      const item = data?.data ?? data
      setSummary({ walletBalance: number(item?.totalWalletBalance), credits: number(item?.totalWalletCredits), debits: number(item?.totalWalletDebits), redemptions: number(item?.totalWalletRedemptions) })
    } catch (error) { setSummary(emptySummary); toast({ title: "Wallet summary unavailable", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" }) } finally { setSummaryLoading(false) }
  }, [toast])

  const loadCustomers = useCallback(async (searchQuery = "") => {
    setCustomersLoading(true)
    try {
      const params = new URLSearchParams({ page: "1", itemPerPage: "20", sortBy: "fullName", order: "asc" })
      if (searchQuery.trim()) params.set("search", searchQuery.trim())
      const response = await apiFetchDeduped(`${API_ROUTES.users.base}/customers?${params}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(errorMessage(data, "Unable to load customers."))
      setCustomers(list(data, "customers").map(normalizeCustomer).filter(Boolean) as Customer[])
    } catch (error) { toast({ title: "Customers unavailable", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" }) } finally { setCustomersLoading(false) }
  }, [toast])

  useEffect(() => { void loadTransactions() }, [loadTransactions])
  useEffect(() => { void loadBalances() }, [loadBalances])
  useEffect(() => { void loadSummary() }, [loadSummary])

  useEffect(() => {
    if (!formMode) return
    const timer = window.setTimeout(() => void loadCustomers(customerSearch), 300)
    return () => window.clearTimeout(timer)
  }, [customerSearch, formMode, loadCustomers])

  const openForm = async (mode: WalletFormMode, customerId = "") => { setFormMode(mode); setForm({ ...emptyForm, customerId }); setFormError(""); setConfirmDebit(false); setCustomerSearch(""); if (!customers.length) await loadCustomers() }
  const closeForm = () => { if (!saving) { setFormMode(null); setFormError(""); setConfirmDebit(false) } }
  const resetFilters = () => { setSearch(""); setTransactionType("all"); setFrom(""); setTo(""); setTransactionPage(1) }
  const submit = async () => {
    if (!formMode) return
    if (!form.customerId) return setFormError("Customer is required.")
    if (form.amount <= 0) return setFormError(`${formMode === "credit" ? "Credit" : "Debit"} amount must be greater than zero.`)
    if (!form.reason.trim()) return setFormError("Reason is required.")
    if (formMode === "debit" && selectedCustomer && form.amount > selectedCustomer.walletBalance) return setFormError("Debit amount cannot exceed the available wallet balance.")
    if (formMode === "debit" && !confirmDebit) { setConfirmDebit(true); return }
    setSaving(true); setFormError("")
    const credit = formMode === "credit"
    const payload = credit ? { customerId: form.customerId, creditAmount: form.amount, reason: form.reason.trim(), ...(form.remark.trim() ? { remark: form.remark.trim() } : {}) } : { customerId: form.customerId, debitAmount: form.amount, reason: form.reason.trim(), ...(form.remark.trim() ? { remark: form.remark.trim() } : {}) }
    try {
      const response = await apiFetch(`${API_ROUTES.wallet.base}/${credit ? "credit" : "debit"}`, { method: "POST", body: JSON.stringify(payload) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(errorMessage(data, `Unable to ${credit ? "credit" : "debit"} wallet.`))
      toast({ title: credit ? "Wallet credited" : "Wallet debited", description: errorMessage(data, "Wallet balance updated successfully.") })
      setFormMode(null); setConfirmDebit(false)
      await Promise.all([loadTransactions(), loadBalances(), loadSummary()])
    } catch (error) { setFormError(error instanceof Error ? error.message : "Unable to update wallet.") } finally { setSaving(false) }
  }
  const view = async (transaction: Transaction) => {
    setViewing(transaction)
    if (!transaction.id) return
    setDetailLoading(true)
    try {
      const response = await apiFetch(`${API_ROUTES.wallet.base}/transactions/${encodeURIComponent(transaction.id)}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(errorMessage(data, "Unable to load wallet transaction."))
      setViewing(normalizeTransaction(data?.data ?? data))
    } catch (error) { toast({ title: "Transaction details unavailable", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" }) } finally { setDetailLoading(false) }
  }
  const hasFilters = Boolean(search || from || to || transactionType !== "all")

  return <div className="space-y-6">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-3xl font-bold tracking-tight">Wallet Management</h1><p className="text-muted-foreground">Manage customer wallet balances and transactions.</p></div><div className="flex flex-col gap-2 sm:flex-row"><Button className="bg-emerald-600 hover:bg-emerald-700" onClick={() => void openForm("credit")}><ArrowUpCircle className="h-4 w-4" /> Credit Wallet</Button><Button variant="outline" className="border-red-200 text-red-700 hover:bg-red-50" onClick={() => void openForm("debit")}><ArrowDownCircle className="h-4 w-4" /> Debit Wallet</Button></div></div>
    <div className="grid gap-4 md:grid-cols-4"><Kpi title="Total Wallet Balance" value={currency(summary.walletBalance)} icon={Wallet} loading={summaryLoading} /><Kpi title="Total Wallet Credits" value={currency(summary.credits)} icon={ArrowUpCircle} loading={summaryLoading} /><Kpi title="Total Wallet Debits" value={currency(summary.debits)} icon={ArrowDownCircle} loading={summaryLoading} /><Kpi title="Total Wallet Redemptions" value={currency(summary.redemptions)} icon={Wallet} loading={summaryLoading} /></div>
    <Tabs defaultValue="transactions" className="space-y-4"><TabsList className="grid w-full max-w-md grid-cols-2"><TabsTrigger value="transactions">Wallet Transactions</TabsTrigger><TabsTrigger value="balances">Wallet Balances</TabsTrigger></TabsList>
      <TabsContent value="transactions" className="mt-0"><Card><CardHeader><CardTitle>Wallet Transactions</CardTitle><CardDescription>Every wallet balance change creates a transaction record.</CardDescription></CardHeader><CardContent className="space-y-5"><div className="grid gap-3 xl:grid-cols-[minmax(260px,1fr)_220px_300px_auto]"><SearchField value={search} onChange={(value) => { setSearch(value); setTransactionPage(1) }} placeholder="Search customer or mobile number" /><Select value={transactionType} onValueChange={(value: "all" | TransactionType) => { setTransactionType(value); setTransactionPage(1) }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All types</SelectItem>{transactionTypes.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select><DateRangeFilter from={from} to={to} onChange={(nextFrom, nextTo) => { setFrom(nextFrom); setTo(nextTo); setTransactionPage(1) }} /><Button variant="outline" onClick={resetFilters} disabled={!hasFilters}><RotateCcw className="h-4 w-4" /> Reset</Button></div><TransactionTable rows={transactions} state={transactionState} onRetry={loadTransactions} onView={view} /><Pager state={transactionState} page={transactionPage} setPage={setTransactionPage} label="transactions" /></CardContent></Card></TabsContent>
      <TabsContent value="balances" className="mt-0"><Card><CardHeader><CardTitle>Customer Wallet Balances</CardTitle><CardDescription>Current wallet balances and activity by customer.</CardDescription></CardHeader><CardContent className="space-y-5"><div className="grid gap-3 lg:grid-cols-[minmax(260px,1fr)_220px_160px]"><SearchField value={balanceSearch} onChange={(value) => { setBalanceSearch(value); setBalancePage(1) }} placeholder="Search customer or mobile number" /><Select value={balanceSort} onValueChange={(value: BalanceSort) => { setBalanceSort(value); setBalancePage(1) }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="lastActivity">Last activity</SelectItem><SelectItem value="customerName">Customer</SelectItem><SelectItem value="walletBalance">Wallet balance</SelectItem><SelectItem value="totalCredits">Total credits</SelectItem><SelectItem value="totalDebits">Total debits</SelectItem><SelectItem value="totalRedemptions">Total redemptions</SelectItem></SelectContent></Select><Button variant="outline" onClick={() => { setBalanceOrder((order) => order === "asc" ? "desc" : "asc"); setBalancePage(1) }}>{balanceOrder === "asc" ? "Ascending" : "Descending"}</Button></div><BalanceTable rows={balances} state={balanceState} onRetry={loadBalances} onCredit={(id) => void openForm("credit", id)} onDebit={(id) => void openForm("debit", id)} /><Pager state={balanceState} page={balancePage} setPage={setBalancePage} label="customer wallets" /></CardContent></Card></TabsContent>
    </Tabs>
    <AdjustmentDialog mode={formMode} form={form} setForm={setForm} customers={customers} customersLoading={customersLoading} customerSearch={customerSearch} setCustomerSearch={setCustomerSearch} selectedCustomer={selectedCustomer} error={formError} confirmDebit={confirmDebit} saving={saving} onClose={closeForm} onSubmit={submit} />
    <DetailSheet transaction={viewing} loading={detailLoading} onOpenChange={(open) => !open && setViewing(null)} />
  </div>
}

function Kpi({ title, value, icon: Icon, loading }: { title: string; value: string; icon: typeof Wallet; loading: boolean }) { return <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">{title}</CardTitle><Icon className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{loading ? <Loader2 className="h-5 w-5 animate-spin" /> : value}</div></CardContent></Card> }
function SearchField({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) { return <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="pl-10" /></div> }
function State({ state, empty, icon: Icon, onRetry }: { state: { loading: boolean; error: string }; empty: string; icon: typeof Wallet; onRetry: () => void }) { if (state.loading) return <div className="flex min-h-48 items-center justify-center gap-2 rounded-xl border border-dashed text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>; if (state.error) return <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-center"><p className="text-sm text-destructive">{state.error}</p><Button variant="outline" className="mt-3" onClick={onRetry}>Try again</Button></div>; return <div className="rounded-xl border border-dashed py-12 text-center"><Icon className="mx-auto mb-3 h-10 w-10 text-muted-foreground" /><p className="font-semibold">{empty}</p></div> }
function TransactionTable({ rows, state, onRetry, onView }: { rows: Transaction[]; state: { loading: boolean; error: string }; onRetry: () => void; onView: (item: Transaction) => void }) {
  if (state.loading || state.error || !rows.length) return <State state={state} empty="No transactions found" icon={Wallet} onRetry={onRetry} />
  return <><div className="hidden overflow-x-auto rounded-xl border lg:block"><Table><TableHeader><TableRow><TableHead>Customer</TableHead><TableHead>Transaction Type</TableHead><TableHead>Amount</TableHead><TableHead>Balance After</TableHead><TableHead>Reference</TableHead><TableHead>Transaction Date</TableHead><TableHead className="text-center">Actions</TableHead></TableRow></TableHeader><TableBody>{rows.map((item, index) => <TableRow key={item.id || `${item.customerName}-${item.createdAt}-${index}`}><TableCell><p className="font-medium">{item.customerName}</p><p className="text-sm text-muted-foreground">{formatAdminPhone(item.mobileNumber, "—")}</p></TableCell><TableCell><Badge variant="outline" className={typeClass(item.transactionType)}>{item.transactionType}</Badge></TableCell><TableCell className={signedAmount(item) < 0 ? "font-semibold text-red-700" : "font-semibold text-emerald-700"}>{currency(signedAmount(item))}</TableCell><TableCell>{currency(item.balanceAfterTransaction)}</TableCell><TableCell>{item.reference}</TableCell><TableCell>{date(item.createdAt)}</TableCell><TableCell><Menu label={`Actions for ${item.reference}`}><DropdownMenuItem onClick={() => onView(item)}><Eye className="h-4 w-4" /> View transaction</DropdownMenuItem></Menu></TableCell></TableRow>)}</TableBody></Table></div><div className="space-y-3 lg:hidden">{rows.map((item, index) => <div key={item.id || `${item.customerName}-${item.createdAt}-${index}`} className="rounded-xl border bg-white p-4 shadow-sm"><div className="flex items-start justify-between gap-3"><div><p className="font-semibold">{item.customerName}</p><p className="text-sm text-muted-foreground">{formatAdminPhone(item.mobileNumber, "—")}</p></div><Menu label={`Actions for ${item.reference}`}><DropdownMenuItem onClick={() => onView(item)}><Eye className="h-4 w-4" /> View transaction</DropdownMenuItem></Menu></div><Metrics values={[["Type", item.transactionType], ["Amount", currency(signedAmount(item))], ["Balance", currency(item.balanceAfterTransaction)], ["Date", date(item.createdAt)]]} /></div>)}</div></>
}
function BalanceTable({ rows, state, onRetry, onCredit, onDebit }: { rows: Balance[]; state: { loading: boolean; error: string }; onRetry: () => void; onCredit: (id: string) => void; onDebit: (id: string) => void }) {
  const actions = (item: Balance) => <Menu label={`Wallet actions for ${item.customerName}`}><DropdownMenuItem onClick={() => onCredit(item.customerId || "")}><ArrowUpCircle className="h-4 w-4" /> Credit wallet</DropdownMenuItem><DropdownMenuItem onClick={() => onDebit(item.customerId || "")}><ArrowDownCircle className="h-4 w-4" /> Debit wallet</DropdownMenuItem></Menu>
  if (state.loading || state.error || !rows.length) return <State state={state} empty="No customer wallets found" icon={User} onRetry={onRetry} />
  return <><div className="hidden overflow-x-auto rounded-xl border lg:block"><Table><TableHeader><TableRow><TableHead>Customer</TableHead><TableHead>Wallet Balance</TableHead><TableHead>Total Credits</TableHead><TableHead>Total Debits</TableHead><TableHead>Total Redemptions</TableHead><TableHead>Last Activity</TableHead><TableHead className="text-center">Actions</TableHead></TableRow></TableHeader><TableBody>{rows.map((item, index) => <TableRow key={item.customerId || `${item.customerName}-${item.mobileNumber}-${index}`}><TableCell><p className="font-medium">{item.customerName}</p><p className="text-sm text-muted-foreground">{item.mobileNumber || "—"}</p></TableCell><TableCell className="font-semibold text-emerald-700">{currency(item.walletBalance)}</TableCell><TableCell>{currency(item.totalCredits)}</TableCell><TableCell>{currency(item.totalDebits)}</TableCell><TableCell>{currency(item.totalRedemptions)}</TableCell><TableCell>{date(item.lastActivity)}</TableCell><TableCell>{actions(item)}</TableCell></TableRow>)}</TableBody></Table></div><div className="space-y-3 lg:hidden">{rows.map((item, index) => <div key={item.customerId || `${item.customerName}-${item.mobileNumber}-${index}`} className="rounded-xl border bg-white p-4 shadow-sm"><div className="flex items-start justify-between gap-3"><div><p className="font-semibold">{item.customerName}</p><p className="text-sm text-muted-foreground">{item.mobileNumber || "—"}</p></div>{actions(item)}</div><Metrics values={[["Wallet balance", currency(item.walletBalance)], ["Credits", currency(item.totalCredits)], ["Debits", currency(item.totalDebits)], ["Last activity", date(item.lastActivity)]]} /></div>)}</div></>
}
function Menu({ label, children }: { label: string; children: ReactNode }) { return <div className="flex justify-center"><DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8" aria-label={label}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end">{children}</DropdownMenuContent></DropdownMenu></div> }
function Metrics({ values }: { values: [string, string][] }) { return <div className="mt-3 grid grid-cols-2 gap-3 text-sm">{values.map(([label, value]) => <div key={label} className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 truncate font-medium">{value}</p></div>)}</div> }
function Pager({ state, page, setPage, label }: { state: { total: number; pages: number }; page: number; setPage: Dispatch<SetStateAction<number>>; label: string }) { if (!state.total) return null; const start = (page - 1) * pageSize + 1; return <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-muted-foreground">Showing {start}–{Math.min(page * pageSize, state.total)} of {state.total} {label}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page === 1}>Previous</Button><Button variant="outline" size="sm" onClick={() => setPage((value) => Math.min(state.pages, value + 1))} disabled={page >= state.pages}>Next</Button></div></div> }
function AdjustmentDialog({ mode, form, setForm, customers, customersLoading, customerSearch, setCustomerSearch, selectedCustomer, error, confirmDebit, saving, onClose, onSubmit }: { mode: WalletFormMode | null; form: WalletForm; setForm: Dispatch<SetStateAction<WalletForm>>; customers: Customer[]; customersLoading: boolean; customerSearch: string; setCustomerSearch: Dispatch<SetStateAction<string>>; selectedCustomer: Customer | null; error: string; confirmDebit: boolean; saving: boolean; onClose: () => void; onSubmit: () => void }) {
  const credit = mode === "credit"
  return <Dialog open={Boolean(mode)} onOpenChange={(open) => !open && onClose()}><DialogContent className="max-w-xl"><DialogHeader><DialogTitle>{credit ? "Credit Wallet" : "Debit Wallet"}</DialogTitle><DialogDescription>{credit ? "Increase a customer wallet balance." : "Reduce a customer wallet balance after confirmation."}</DialogDescription></DialogHeader><div className="space-y-4">{error && <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}{confirmDebit && <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">Confirm this debit to deduct {currency(form.amount)} from {selectedCustomer?.name || "this customer"}&apos;s wallet.</div>}<div className="space-y-2"><Label>Customer *</Label><div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={customerSearch} onChange={(event) => setCustomerSearch(event.target.value)} placeholder="Search by name or mobile number…" className="pl-9" /></div><Select value={form.customerId} onValueChange={(customerId) => setForm((current) => ({ ...current, customerId }))} disabled={customersLoading}><SelectTrigger><SelectValue placeholder={customersLoading ? "Loading customers…" : "Select a customer"} /></SelectTrigger><SelectContent>{customers.length ? customers.map((customer) => <SelectItem key={customer.id} value={customer.id}>{customer.name}{customer.mobileNumber ? ` — ${customer.mobileNumber}` : ""}</SelectItem>) : <div className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground">{customersLoading ? (<><Loader2 className="h-4 w-4 animate-spin" /> Loading…</>) : "No customers found"}</div>}</SelectContent></Select></div><div className="rounded-xl border bg-slate-50 p-4"><p className="text-sm text-muted-foreground">Current Wallet Balance</p><p className="mt-1 text-2xl font-bold text-emerald-700">{selectedCustomer ? currency(selectedCustomer.walletBalance) : "—"}</p></div><Field label={`${credit ? "Credit" : "Debit"} Amount *`} id="wallet-amount"><Input id="wallet-amount" type="number" min="0" step="0.01" value={form.amount || ""} onChange={(event) => setForm((current) => ({ ...current, amount: Number.parseFloat(event.target.value) || 0 }))} /></Field><Field label="Reason *" id="wallet-reason"><Input id="wallet-reason" value={form.reason} onChange={(event) => setForm((current) => ({ ...current, reason: event.target.value }))} /></Field><Field label="Remark" id="wallet-remark"><Textarea id="wallet-remark" rows={3} value={form.remark} onChange={(event) => setForm((current) => ({ ...current, remark: event.target.value }))} /></Field></div><DialogFooter><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button className={credit ? "bg-emerald-600 hover:bg-emerald-700" : ""} variant={credit ? "default" : "destructive"} onClick={onSubmit} disabled={saving || customersLoading}>{saving && <Loader2 className="h-4 w-4 animate-spin" />}{credit ? "Credit Wallet" : confirmDebit ? "Confirm Debit" : "Debit Wallet"}</Button></DialogFooter></DialogContent></Dialog>
}
function Field({ label, id, children }: { label: string; id: string; children: ReactNode }) { return <div className="space-y-2"><Label htmlFor={id}>{label}</Label>{children}</div> }
function DetailSheet({ transaction, loading, onOpenChange }: { transaction: Transaction | null; loading: boolean; onOpenChange: (open: boolean) => void }) { if (!transaction) return null; const items: [string, string][] = [["Customer Name", transaction.customerName], ["Mobile Number", formatAdminPhone(transaction.mobileNumber, "—")], ["Transaction Type", transaction.transactionType], ["Amount", currency(signedAmount(transaction))], ["Balance After Transaction", currency(transaction.balanceAfterTransaction)], ["Transaction Date", date(transaction.createdAt)], ["Reference", transaction.reference], ["Remarks", transaction.remarks || "—"]]; if (transaction.remainingAmount != null) items.push(["Remaining Amount", currency(number(transaction.remainingAmount))]); if (transaction.availableAt) items.push(["Available At", date(transaction.availableAt)]); if (transaction.expiresAt) items.push(["Expires At", date(transaction.expiresAt)]); return <Sheet open={Boolean(transaction)} onOpenChange={onOpenChange}><SheetContent className="w-full overflow-y-auto sm:max-w-2xl"><SheetHeader><SheetTitle>{transaction.reference}</SheetTitle><SheetDescription>Wallet transaction details and audit information.</SheetDescription></SheetHeader>{loading ? <div className="flex min-h-48 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin" /></div> : <div className="mt-6 grid gap-3 sm:grid-cols-2">{items.map(([label, value]) => <div key={label} className="rounded-xl border bg-white p-4"><p className="text-xs font-medium uppercase text-muted-foreground">{label}</p><p className="mt-1 font-semibold">{value}</p></div>)}</div>}</SheetContent></Sheet> }
