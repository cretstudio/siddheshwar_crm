import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import {
  buildPosRecordPaymentPayload,
  isPendingOfflinePosOrder,
} from "./order-pos-payment.ts"

const pendingOfflineOrder = {
  salesChannels: "offline",
  billingType: "POS_BILLING",
  orderStatus: "PENDING",
  paymentStatus: "pending",
  deliveryStatus: "NOT_CREATED",
}

test("only unpaid pending offline POS orders can record payment", () => {
  assert.equal(isPendingOfflinePosOrder(pendingOfflineOrder), true)
  assert.equal(isPendingOfflinePosOrder({ ...pendingOfflineOrder, orderStatus: "CONFIRMED" }), true)
  assert.equal(isPendingOfflinePosOrder({ ...pendingOfflineOrder, salesChannels: "online" }), false)
  assert.equal(isPendingOfflinePosOrder({ ...pendingOfflineOrder, paymentStatus: "paid" }), false)
  assert.equal(isPendingOfflinePosOrder({ ...pendingOfflineOrder, orderStatus: "COMPLETED" }), false)
  assert.equal(isPendingOfflinePosOrder({ ...pendingOfflineOrder, deliveryStatus: "DELIVERED" }), false)
  assert.equal(isPendingOfflinePosOrder({ ...pendingOfflineOrder, salesChannels: null }), true)
  assert.equal(isPendingOfflinePosOrder({ ...pendingOfflineOrder, billingType: "INSTORE_BILLING" }), false)
})

test("builds cash, UPI, and card payment payloads", () => {
  assert.deepEqual(
    buildPosRecordPaymentPayload({ total: 6500, paymentMethod: "CASH", bankAccountId: " cash-in-hand " }),
    { payload: { paymentMethod: "CASH", bankAccountId: "cash-in-hand" }, error: null },
  )
  assert.deepEqual(
    buildPosRecordPaymentPayload({ total: 6500, paymentMethod: "UPI", bankAccountId: " bank-1 ", transactionId: " UPI-1 " }),
    { payload: { paymentMethod: "UPI", bankAccountId: "bank-1", transactionId: "UPI-1" }, error: null },
  )
  assert.deepEqual(
    buildPosRecordPaymentPayload({ total: 6500, paymentMethod: "CARD", bankAccountId: " bank-2 ", transactionId: " CARD-1 " }),
    { payload: { paymentMethod: "CARD", bankAccountId: "bank-2", transactionId: "CARD-1" }, error: null },
  )
})

test("builds exact split-payment payloads and rejects invalid splits", () => {
  assert.deepEqual(
    buildPosRecordPaymentPayload({
      total: 6500,
      splitPayment: true,
      cashAmount: 500,
      upiAmount: 3000,
      cardAmount: 3000,
      upiBankAccountId: "upi-bank",
      cardBankAccountId: "card-bank",
      upiTransactionId: "UPI-1",
      cardTransactionId: "CARD-1",
    }),
    {
      payload: {
        isSplitPayment: true,
        cashAmount: 500,
        upiAmount: 3000,
        cardAmount: 3000,
        upiBankAccountId: "upi-bank",
        cardBankAccountId: "card-bank",
        upiTransactionId: "UPI-1",
        cardTransactionId: "CARD-1",
      },
      error: null,
    },
  )

  assert.equal(
    buildPosRecordPaymentPayload({
      total: 6500,
      splitPayment: true,
      cashAmount: 500,
      upiAmount: 3000,
      cardAmount: 0,
      upiTransactionId: "UPI-1",
    }).error,
    "Split payment total must match the balance due.",
  )
})

test("supports wallet-only and wallet plus normal payment", () => {
  const customer = { customerName: "Asha Shah", mobileNumber: "9876543210" }
  assert.deepEqual(
    buildPosRecordPaymentPayload({ total: 6500, walletAmount: 6500, ...customer }),
    { payload: { ...customer, walletAmount: 6500 }, error: null },
  )
  assert.deepEqual(
    buildPosRecordPaymentPayload({ total: 6500, walletAmount: 1000, paymentMethod: "CASH", bankAccountId: "cash-in-hand", ...customer }),
    { payload: { ...customer, walletAmount: 1000, paymentMethod: "CASH", bankAccountId: "cash-in-hand" }, error: null },
  )
})

test("rejects empty, incomplete, and wallet-without-customer payments", () => {
  assert.equal(
    buildPosRecordPaymentPayload({ total: 6500 }).error,
    "Select a payment method.",
  )
  assert.equal(
    buildPosRecordPaymentPayload({ total: 6500, paymentMethod: "UPI" }).error,
    "Choose an account for the UPI payment.",
  )
  assert.equal(
    buildPosRecordPaymentPayload({ total: 6500, paymentMethod: "UPI", bankAccountId: "bank-1" }).error,
    "Enter the UPI transaction ID.",
  )
  assert.equal(
    buildPosRecordPaymentPayload({ total: 6500, walletAmount: 1000, paymentMethod: "CASH" }).error,
    "A valid customer name and mobile number are required to use wallet payment.",
  )
  assert.equal(
    buildPosRecordPaymentPayload({ total: 0, paymentMethod: "CASH" }).error,
    "The order total must be greater than zero.",
  )
  assert.equal(
    buildPosRecordPaymentPayload({ total: 6500, walletAmount: 7000, customerName: "Asha", mobileNumber: "9876543210" }).error,
    "Wallet amount cannot exceed the order total.",
  )
  assert.equal(
    buildPosRecordPaymentPayload({ total: 6500, paymentMethod: "CARD" }).error,
    "Choose an account for the Card payment.",
  )
  assert.equal(
    buildPosRecordPaymentPayload({ total: 6500, paymentMethod: "CARD", bankAccountId: "bank-2" }).error,
    "Enter the Card transaction ID.",
  )
  assert.equal(
    buildPosRecordPaymentPayload({ total: 6500, paymentMethod: "CASH" }).error,
    "Cash in Hand account is unavailable.",
  )
  assert.equal(
    buildPosRecordPaymentPayload({ total: 6500, splitPayment: true, cashAmount: 6500 }).error,
    "Use at least two payment methods for a split payment.",
  )
})

test("record payment requires component accounts for split UPI and Card", () => {
  assert.equal(
    buildPosRecordPaymentPayload({
      total: 6500,
      splitPayment: true,
      cashAmount: 500,
      upiAmount: 6000,
      upiTransactionId: "UPI-1",
    }).error,
    "Choose an account for the UPI payment.",
  )
  assert.equal(
    buildPosRecordPaymentPayload({
      total: 6500,
      splitPayment: true,
      cashAmount: 500,
      cardAmount: 6000,
      cardTransactionId: "CARD-1",
    }).error,
    "Choose an account for the Card payment.",
  )
})

test("order details replaces invoice download with the record-payment flow", () => {
  const detailPage = readFileSync(
    new URL("../app/(app)/orders/[id]/page.tsx", import.meta.url),
    "utf8",
  )

  assert.match(detailPage, /isPendingOfflinePosOrder\(order\)/)
  assert.match(detailPage, /API_ROUTES\.pos\.recordPayment\(order\.id\)/)
  assert.match(detailPage, /method: "PATCH"/)
  assert.match(detailPage, /Record Payment/)
  assert.match(detailPage, /Download Invoice/)
  assert.match(detailPage, /onRecorded=\{\(\) => window\.location\.reload\(\)\}/)
})

test("record-payment popup does not expose wallet payment", () => {
  const detailPage = readFileSync(
    new URL("../app/(app)/orders/[id]/page.tsx", import.meta.url),
    "utf8",
  )
  const popup = detailPage.slice(
    detailPage.indexOf("function RecordPosPaymentDialog"),
    detailPage.indexOf("function PaymentAmountField"),
  )

  assert.doesNotMatch(popup, /Use wallet|Wallet amount|walletAmount|useWallet/)
  assert.match(popup, /Cash/)
  assert.match(popup, /Card/)
  assert.match(popup, /UPI/)
  assert.match(popup, /Split/)
})

test("record-payment popup loads full active accounts and selects them before transaction IDs", () => {
  const detailPage = readFileSync(
    new URL("../app/(app)/orders/[id]/page.tsx", import.meta.url),
    "utf8",
  )
  const popup = detailPage.slice(
    detailPage.indexOf("function RecordPosPaymentDialog"),
    detailPage.indexOf("function PaymentAmountField"),
  )

  assert.match(popup, /const \[bankAccountId, setBankAccountId\] = useState\(""\)/)
  assert.match(popup, /const \[upiBankAccountId, setUpiBankAccountId\] = useState\(""\)/)
  assert.match(popup, /const \[cardBankAccountId, setCardBankAccountId\] = useState\(""\)/)
  assert.match(popup, /new URLSearchParams\(\{ mode: "FULL", status: "ACTIVE"/)
  assert.match(popup, /bankAccountId,\s*upiBankAccountId,\s*cardBankAccountId,/)
  assert.match(popup, /Collection account \*/)
  assert.match(popup, /disabled=\{!bankAccountId\}/)
  assert.match(popup, /disabled=\{!upiBankAccountId\}/)
  assert.match(popup, /disabled=\{!cardBankAccountId\}/)
})

test("record-payment popup automatically routes Cash to Cash in Hand", () => {
  const detailPage = readFileSync(
    new URL("../app/(app)/orders/[id]/page.tsx", import.meta.url),
    "utf8",
  )
  const popup = detailPage.slice(
    detailPage.indexOf("function RecordPosPaymentDialog"),
    detailPage.indexOf("function PaymentAmountField"),
  )

  assert.match(popup, /const cashBankAccountId = findCashInHandAccountId\(bankAccounts\)/)
  assert.match(popup, /paymentMethod === "CASH"\) setBankAccountId\(cashBankAccountId\)/)
})
