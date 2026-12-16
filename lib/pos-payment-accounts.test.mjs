import { test } from "node:test"
import assert from "node:assert/strict"

import { buildPosPaymentAccountPayload } from "./pos-payment-accounts.ts"

test("uses the top-level bank account only for non-split UPI or Card", () => {
  assert.deepEqual(
    buildPosPaymentAccountPayload({ balanceDue: 1200, paymentMethod: "UPI", bankAccountId: "upi-account" }),
    { payload: { bankAccountId: "upi-account" }, error: null },
  )
  assert.deepEqual(
    buildPosPaymentAccountPayload({ balanceDue: 1200, paymentMethod: "CARD", bankAccountId: "card-account" }),
    { payload: { bankAccountId: "card-account" }, error: null },
  )
})

test("attaches the Cash in Hand account to cash payments", () => {
  assert.deepEqual(
    buildPosPaymentAccountPayload({ balanceDue: 1200, paymentMethod: "CASH", bankAccountId: " cash-in-hand " }),
    { payload: { bankAccountId: "cash-in-hand" }, error: null },
  )
  assert.equal(
    buildPosPaymentAccountPayload({ balanceDue: 1200, paymentMethod: "CASH" }).error,
    "Cash in Hand account is unavailable.",
  )
})

test("never attaches a bank account to pending or wallet-only payments", () => {
  assert.deepEqual(
    buildPosPaymentAccountPayload({ balanceDue: 1200, bankAccountId: "ignored" }),
    { payload: {}, error: null },
  )
  assert.deepEqual(
    buildPosPaymentAccountPayload({ balanceDue: 0, paymentMethod: "UPI", bankAccountId: "ignored" }),
    { payload: {}, error: null },
  )
})

test("uses component-specific accounts for split UPI and Card", () => {
  assert.deepEqual(
    buildPosPaymentAccountPayload({
      balanceDue: 6500,
      splitPayment: true,
      upiAmount: 3000,
      cardAmount: 3500,
      upiBankAccountId: "upi-account",
      cardBankAccountId: "card-account",
    }),
    {
      payload: {
        upiBankAccountId: "upi-account",
        cardBankAccountId: "card-account",
      },
      error: null,
    },
  )
})

test("requires an account only for each positive non-cash split component", () => {
  assert.equal(
    buildPosPaymentAccountPayload({ balanceDue: 6500, splitPayment: true, upiAmount: 3000, cardAmount: 3500, cardBankAccountId: "card-account" }).error,
    "Choose an account for the UPI payment.",
  )
  assert.equal(
    buildPosPaymentAccountPayload({ balanceDue: 6500, splitPayment: true, upiAmount: 0, cardAmount: 6500 }).error,
    "Choose an account for the Card payment.",
  )
  assert.deepEqual(
    buildPosPaymentAccountPayload({ balanceDue: 6500, splitPayment: true, upiAmount: 0, cardAmount: 0, upiBankAccountId: "ignored", cardBankAccountId: "ignored" }),
    { payload: {}, error: null },
  )
})

test("requires an account for a non-split UPI or Card payment", () => {
  assert.equal(
    buildPosPaymentAccountPayload({ balanceDue: 1200, paymentMethod: "UPI" }).error,
    "Choose an account for the UPI payment.",
  )
  assert.equal(
    buildPosPaymentAccountPayload({ balanceDue: 1200, paymentMethod: "CARD" }).error,
    "Choose an account for the Card payment.",
  )
})
