import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { canOfferPosPaymentActions, getCurrentPaymentBankAccountId, getCurrentPaymentSelection, buildPaymentSelection, buildPaymentReset, isPosBillingOrder } from "./order-payment-edit.ts"

const order = { salesChannels: "offline", employeeId: "employee", orderStatus: "PENDING", paymentStatus: "pending", deliveryStatus: "NOT_CREATED" }
test("offers payment actions for POS orders without pre-empting backend status and permission validation", () => {
  assert.equal(canOfferPosPaymentActions(order), true)
  for (const change of [
    { employeeId: "other" },
    { orderStatus: "COMPLETED", paymentStatus: "PAID" },
    { orderStatus: "CANCELLED" },
    { deliveryStatus: "DELIVERED" },
    { invoiceNumber: "INV-1" },
    { payments: [{ razorpayOrderId: "gateway" }] },
  ]) assert.equal(canOfferPosPaymentActions({ ...order, ...change }), true)
  assert.equal(canOfferPosPaymentActions({ ...order, salesChannels: "ONLINE" }), false)
  assert.equal(canOfferPosPaymentActions({ ...order, salesChannels: null, billingType: "POS_BILLING" }), true)
})
test("does not route explicit in-store orders through the POS endpoint", () => {
  assert.equal(isPosBillingOrder({ salesChannels: "OFFLINE", billingType: "INSTORE_BILLING" }), false)
  assert.equal(canOfferPosPaymentActions({ salesChannels: "OFFLINE", billingType: "INSTORE_BILLING" }), false)
})
test("payment selection trims references and rejects invalid methods and oversized references", () => {
  assert.deepEqual(buildPaymentSelection("UPI", " UPI-123 "), { action: "UPDATE_PAYMENT_METHOD", paymentMethod: "UPI", transactionId: "UPI-123" })
  assert.deepEqual(buildPaymentSelection("CASH", ""), { action: "UPDATE_PAYMENT_METHOD", paymentMethod: "CASH" })
  assert.throws(() => buildPaymentSelection("COD", ""))
  assert.throws(() => buildPaymentSelection("CARD", "x".repeat(151)))
})

test("current payment selection falls back to a recorded payment when top-level fields are absent", () => {
  assert.deepEqual(getCurrentPaymentSelection({
    payments: [
      { paymentMethod: "CARD", transactionId: "CARD-9", status: "PAID" },
      { paymentMethod: "UPI", transactionId: "FAILED-1", status: "FAILED" },
    ],
  }), { method: "CARD", reference: "CARD-9" })
  assert.deepEqual(getCurrentPaymentSelection({
    paymentMethod: "upi",
    transactionId: "UPI-TOP",
    payments: [{ paymentMethod: "CARD", transactionId: "CARD-9", status: "PAID" }],
  }), { method: "UPI", reference: "UPI-TOP" })
  assert.deepEqual(getCurrentPaymentSelection({
    payments: [{ paymentType: "CASH", status: "PENDING" }],
  }), { method: "CASH", reference: null })
  assert.deepEqual(getCurrentPaymentSelection({
    payments: [{ paymentMethod: "UPI", transactionId: "OLD-FAILED", status: "FAILED" }],
  }), { method: "UPI", reference: "OLD-FAILED" })
  assert.deepEqual(getCurrentPaymentSelection({}), { method: null, reference: null })
})

test("reset uses the backend contract without frontend-invented payment corrections", () => {
  assert.deepEqual(buildPaymentReset(), { action: "RESET_PAYMENT" })
})

test("prefills the proposed bank account or the existing POS payment credit", () => {
  const credit = { direction: "CREDIT", type: "POS_PAYMENT", bankAccount: { id: "ledger-account" } }
  assert.equal(getCurrentPaymentBankAccountId({
    selectedBankAccountId: "proposed-account",
    bankAccountTransactions: [credit],
  }), "proposed-account")
  assert.equal(getCurrentPaymentBankAccountId({
    selectedBankAccountId: null,
    bankAccountTransactions: [
      { ...credit, type: "REVERSAL", bankAccount: { id: "old-account" } },
      credit,
    ],
  }), "ledger-account")
  assert.equal(getCurrentPaymentBankAccountId({ selectedBankAccountId: null }), null)
  assert.deepEqual(getCurrentPaymentSelection({
    selectedPaymentMethod: "UPI",
    selectedPaymentReference: null,
    transactionId: "legacy-reference",
  }), { method: "UPI", reference: null })
})

test("edit order shows every current payment record with its receiving account", () => {
  const editorSource = readFileSync(
    new URL("../components/orders/order-payment-editor.tsx", import.meta.url),
    "utf8",
  )

  assert.match(editorSource, /Current payment records/)
  assert.match(editorSource, /const paymentRecords = order\.payments \|\| \[\]/)
  assert.match(editorSource, /matchReceivedTransactionsToPayments\(paymentRecords, receivedTransactions\)/)
  assert.match(editorSource, /paymentRecords\.map\(\(payment, index\)/)
  assert.match(editorSource, /Received : \{receivedAccount\?\.handlerName/)
  assert.match(editorSource, /\(••••\{receivedAccountLastFour\}\)/)
  assert.match(editorSource, /currency\.format\(Number\(payment\.amount \|\| 0\)\)/)
  assert.match(editorSource, /<SelectTrigger id="edit-payment-bank-account">/)
  assert.match(editorSource, /account\.accountNumber === "0000"/)
})
