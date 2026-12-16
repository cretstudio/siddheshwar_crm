"use client"

import { useEffect, useRef, useState } from "react"
import { Banknote, CreditCard, Landmark, Loader2, Smartphone } from "lucide-react"

import { useToast } from "@/hooks/use-toast"
import { apiFetch, apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { buildBankAccountsQuery } from "@/lib/bank-accounts"
import { matchReceivedTransactionsToPayments } from "@/lib/order-detail-display"
import { buildPaymentReset, canOfferPosPaymentActions, getCurrentPaymentBankAccountId, getCurrentPaymentSelection, type PaymentEditableOrder } from "@/lib/order-payment-edit"
import { BankAccountOptionLabel, type BankAccountOption } from "@/components/bank-account-option-label"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

type PaymentBankAccount = BankAccountOption & { id: string; handlerName?: string | null; ownerName?: string | null }

type PaymentEditorProps<T extends PaymentEditableOrder> = {
  order: T
  method: string
  reference: string
  bankAccountId: string
  onMethodChange: (method: string) => void
  onReferenceChange: (reference: string) => void
  onBankAccountChange: (bankAccountId: string) => void
  onUpdated: (order: T) => void
  disabled: boolean
  onBusyChange: (busy: boolean) => void
}

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" })
const NO_BANK_ACCOUNT = "NO_BANK_ACCOUNT"

const paymentLabel = (value?: string | null) => {
  const normalized = String(value || "Payment").trim().replace(/[_-]+/g, " ").toLowerCase()
  return normalized.replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function OrderPaymentEditor<T extends PaymentEditableOrder>({
  order,
  method,
  reference,
  bankAccountId,
  onMethodChange,
  onReferenceChange,
  onBankAccountChange,
  onUpdated,
  disabled,
  onBusyChange,
}: PaymentEditorProps<T>) {
  const { toast } = useToast()
  const [resetOpen, setResetOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [bankAccounts, setBankAccounts] = useState<PaymentBankAccount[]>([])
  const [accountsLoading, setAccountsLoading] = useState(true)
  const [accountsError, setAccountsError] = useState("")
  const request = useRef<{ body: string; key: string } | null>(null)
  const inFlight = useRef(false)
  const showActions = canOfferPosPaymentActions(order)
  const locked = busy || disabled
  const showReference = method === "UPI" || method === "CARD"
  const currentPayment = getCurrentPaymentSelection(order)
  const currentMethod = currentPayment.method || "Not recorded"
  const currentReference = currentPayment.reference
  const currentBankAccountId = getCurrentPaymentBankAccountId(order)
  const hadPendingPaymentEdit = method !== currentPayment.method ||
    reference.trim() !== String(currentReference || "").trim() ||
    bankAccountId !== (currentBankAccountId || "")
  const paymentRecords = order.payments || []
  const receivedTransactions = (order.bankAccountTransactions || []).filter(
    (transaction) => String(transaction.direction || "CREDIT").toUpperCase() === "CREDIT",
  )
  const receivedTransactionsByPayment = matchReceivedTransactionsToPayments(paymentRecords, receivedTransactions)
  const cashAccounts = bankAccounts.filter((account) => account.accountNumber === "0000")
  const eligibleAccounts = method === "CASH" ? cashAccounts : bankAccounts
  const showBankAccount = method === "CASH" || showReference
  const currentAccountDetails = receivedTransactions.find((transaction) => transaction.bankAccount?.id === bankAccountId)?.bankAccount
  const hasUnavailableAccount = Boolean(bankAccountId) && !eligibleAccounts.some((account) => account.id === bankAccountId)

  useEffect(() => {
    if (!showActions) return
    let active = true
    const loadAccounts = async () => {
      setAccountsLoading(true)
      setAccountsError("")
      try {
        const accounts: PaymentBankAccount[] = []
        let page = 1
        let hasNextPage = true
        while (hasNextPage) {
          const query = buildBankAccountsQuery({ page, limit: 100, status: "ACTIVE", sort: "newest" })
          const response = await apiFetchDeduped(`${API_ROUTES.bankAccounts.base}?${query}`)
          const data = await response.json().catch(() => ({}))
          if (!active) return
          if (!response.ok) throw new Error(data.message || data.error || "Could not load bank accounts.")
          const rows = Array.isArray(data.data) ? data.data : []
          accounts.push(...rows)
          hasNextPage = rows.length > 0 && (data.pagination?.hasNextPage ?? page < (data.pagination?.totalPages ?? 1))
          page += 1
        }
        setBankAccounts(accounts)
      } catch (cause) {
        if (active) setAccountsError(cause instanceof Error ? cause.message : "Could not load bank accounts.")
      } finally {
        if (active) setAccountsLoading(false)
      }
    }
    void loadAccounts()
    return () => { active = false }
  }, [showActions])

  const resetPayment = async () => {
    if (inFlight.current || disabled) return
    setError("")
    const body = JSON.stringify(buildPaymentReset())
    if (request.current?.body !== body) request.current = { body, key: crypto.randomUUID() }
    const pending = request.current
    inFlight.current = true
    setBusy(true)
    onBusyChange(true)
    try {
      const response = await apiFetch(API_ROUTES.pos.updateOrder(order.id), {
        method: "PATCH",
        headers: { "Idempotency-Key": pending.key },
        body: pending.body,
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.message || result.error || "Could not reset payment.")

      const refresh = await apiFetch(`${API_ROUTES.orders.base}/${encodeURIComponent(order.id)}`)
      const refreshed = await refresh.json().catch(() => ({}))
      if (!refresh.ok || refreshed.data?.id !== order.id) throw new Error("Payment was reset, but refreshing the order failed. Retry to recover the latest state.")

      request.current = null
      setResetOpen(false)
      onUpdated(refreshed.data)
      toast({
        title: "Payment reset",
        description: hadPendingPaymentEdit
          ? "The unsaved payment selection was cleared after reset. Your other unsaved order edits are preserved."
          : "The latest payment state has been loaded. Your other unsaved order edits are preserved.",
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not reset payment.")
    } finally {
      inFlight.current = false
      setBusy(false)
      onBusyChange(false)
    }
  }

  return (
    <section className="space-y-3 rounded-lg border bg-slate-50/60 p-4" aria-label="Edit payment record">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Payment record</h3>
          <p className="text-xs text-muted-foreground">{order.orderStatus || "Order"} / {order.paymentStatus || "Unknown"}</p>
        </div>
        {showActions ? (
          <AlertDialog open={resetOpen} onOpenChange={(next) => { if (!busy) { setResetOpen(next); if (next) setError("") } }}>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="destructive" size="sm" disabled={locked}>Reset payment</Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
              <AlertDialogHeader>
                <AlertDialogTitle>Confirm payment reset</AlertDialogTitle>
                <AlertDialogDescription>
                  Resetting payment clears unsaved changes to the payment method, reference, and bank account.
                </AlertDialogDescription>
              </AlertDialogHeader>
              {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
              <AlertDialogFooter>
                <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  disabled={locked}
                  onClick={(event) => { event.preventDefault(); void resetPayment() }}
                >
                  {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Confirm reset
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : null}
      </div>

      <div className="space-y-2" aria-label="Current payment records">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Current payment records</p>
        {paymentRecords.length ? paymentRecords.map((payment, index) => {
          const paymentMethod = String(payment.paymentMethod || payment.paymentType || "").toUpperCase()
          const Icon = paymentMethod === "UPI" ? Smartphone : paymentMethod === "CARD" ? CreditCard : Banknote
          const paymentReference = payment.transactionId || payment.razorpayPaymentId || payment.razorpayOrderId
          const receivedAccount = receivedTransactionsByPayment[index]?.bankAccount
          const receivedAccountLastFour = String(receivedAccount?.accountNumber || "").slice(-4)
          return (
            <div key={payment.id || index} className="rounded-md border border-slate-200 bg-white p-3">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-600">
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-semibold">{paymentLabel(paymentMethod)}</p>
                    <p className="shrink-0 text-sm font-semibold">{currency.format(Number(payment.amount || 0))}</p>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {[payment.status ? paymentLabel(payment.status) : "", paymentReference || "No reference"].filter(Boolean).join(" · ")}
                  </p>
                  {receivedAccount ? (
                    <div className="mt-2 inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">
                      <Landmark className="h-3.5 w-3.5 shrink-0" />
                      <span>Received : {receivedAccount?.handlerName || receivedAccount?.ownerName || "Bank account"}</span>
                      {receivedAccountLastFour ? <span className="font-mono">(••••{receivedAccountLastFour})</span> : null}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          )
        }) : (
          <p className="rounded-md border border-dashed border-slate-200 bg-white p-3 text-xs text-muted-foreground">
            No payment records available.
          </p>
        )}
      </div>

      {showActions ? (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Payment method</Label>
            <div className="grid grid-cols-3 gap-2">
              <Button
                type="button"
                variant="outline"
                aria-pressed={method === "CASH"}
                disabled={locked}
                onClick={() => onMethodChange("CASH")}
                className="flex h-auto flex-col items-center gap-1 border-emerald-200 bg-emerald-50 py-2 text-xs font-medium text-emerald-950 hover:border-emerald-300 hover:bg-emerald-100 hover:text-emerald-950 aria-pressed:border-emerald-700 aria-pressed:bg-emerald-700 aria-pressed:text-white aria-pressed:shadow-sm aria-pressed:hover:bg-emerald-800"
              >
                <Banknote className="h-4 w-4" /> Cash
              </Button>
              <Button
                type="button"
                variant="outline"
                aria-pressed={method === "CARD"}
                disabled={locked}
                onClick={() => onMethodChange("CARD")}
                className="flex h-auto flex-col items-center gap-1 border-sky-200 bg-sky-50 py-2 text-xs font-medium text-sky-950 hover:border-sky-300 hover:bg-sky-100 hover:text-sky-950 aria-pressed:border-sky-700 aria-pressed:bg-sky-700 aria-pressed:text-white aria-pressed:shadow-sm aria-pressed:hover:bg-sky-800"
              >
                <CreditCard className="h-4 w-4" /> Card
              </Button>
              <Button
                type="button"
                variant="outline"
                aria-pressed={method === "UPI"}
                disabled={locked}
                onClick={() => onMethodChange("UPI")}
                className="flex h-auto flex-col items-center gap-1 border-amber-200 bg-amber-50 py-2 text-xs font-medium text-amber-950 hover:border-amber-300 hover:bg-amber-100 hover:text-amber-950 aria-pressed:border-amber-700 aria-pressed:bg-amber-700 aria-pressed:text-white aria-pressed:shadow-sm aria-pressed:hover:bg-amber-800"
              >
                <Smartphone className="h-4 w-4" /> UPI
              </Button>
            </div>
          </div>
          {showBankAccount ? (
            <div className="space-y-1.5">
              <Label htmlFor="edit-payment-bank-account">Bank account</Label>
              <Select
                value={bankAccountId || NO_BANK_ACCOUNT}
                onValueChange={(value) => onBankAccountChange(value === NO_BANK_ACCOUNT ? "" : value)}
                disabled={locked || accountsLoading || Boolean(accountsError)}
              >
                <SelectTrigger id="edit-payment-bank-account"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_BANK_ACCOUNT}>No bank account</SelectItem>
                  {hasUnavailableAccount ? (
                    <SelectItem value={bankAccountId} disabled>
                      {currentAccountDetails?.handlerName || currentAccountDetails?.ownerName || "Current bank account"}
                    </SelectItem>
                  ) : null}
                  {eligibleAccounts.map((account) => (
                    <SelectItem key={account.id} value={account.id}>
                      <BankAccountOptionLabel account={{ ...account, name: account.name || account.handlerName || account.ownerName || account.bankName }} />
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {accountsLoading ? <p className="text-xs text-muted-foreground">Loading bank accounts…</p> : null}
              {accountsError ? <p role="alert" className="text-xs text-destructive">{accountsError}</p> : null}
              {!accountsLoading && !accountsError && hasUnavailableAccount ? (
                <p className="text-xs text-muted-foreground">
                  {method === "CASH" ? "Cash payments can use only the Cash account." : "The selected account is inactive or unavailable."}
                </p>
              ) : null}
              {!bankAccountId && currentBankAccountId ? (
                <p className="text-xs text-muted-foreground">Saving with no bank account removes the current bank account assignment and any existing bank ledger credit for this payment.</p>
              ) : null}
            </div>
          ) : null}
          {showReference ? (
            <div className="space-y-1.5">
              <Label htmlFor="edit-payment-reference">Transaction reference <span className="font-normal text-muted-foreground">(optional)</span></Label>
              <Input
                id="edit-payment-reference"
                value={reference}
                onChange={(event) => onReferenceChange(event.target.value)}
                maxLength={150}
                disabled={locked}
                placeholder="Enter transaction ID"
              />
            </div>
          ) : null}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Payment actions are available only for POS orders.</p>
      )}
      {error && !resetOpen ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
    </section>
  )
}
