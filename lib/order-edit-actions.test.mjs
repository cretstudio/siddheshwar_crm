import { test } from "node:test"
import assert from "node:assert/strict"

import {
  applyOrderEditMutation,
  buildOnlineOrderEditPayload,
  buildOrderEditMutations,
  normalizeOrderEditSnapshot,
  runOrderEditMutations,
} from "./order-edit-actions.ts"

const original = normalizeOrderEditSnapshot({
  salesRepresentativeId: "rep-1",
  leadSourceIds: ["source-google", "source-meta"],
  leadSourceNote: "Original attribution",
  salesNote: "Customer note",
  staffNote: "Staff note",
  paymentMethod: "UPI",
  transactionId: "UPI-1",
})

test("online order edits combine changed notes, attribution and representative in one payload", () => {
  const payload = buildOnlineOrderEditPayload(original, {
    ...original,
    salesRepresentativeId: "",
    leadSourceIds: ["source-google"],
    salesNote: "",
  }, { adminSourceSelected: false, originalAdminIds: [], selectedAdminIds: ["ignored-admin"] })
  assert.deepEqual(payload, {
    salesRepresentativeId: null,
    salesNote: null,
    leadSourceId: "source-google",
  })
})

test("online Admin attribution edits resubmit the selected sources with the assignees", () => {
  const existing = { ...original, leadSourceIds: ["source-google", "source-admin"] }
  const options = { adminSourceSelected: true, originalAdminIds: ["old-admin"], selectedAdminIds: ["new-admin"] }
  assert.deepEqual(buildOnlineOrderEditPayload(existing, existing, options), {
    leadSourceIds: ["source-google", "source-admin"],
    adminIds: ["new-admin"],
  })
  assert.throws(() => buildOnlineOrderEditPayload(existing, existing, { ...options, selectedAdminIds: [] }), /Select at least one admin/)
  assert.deepEqual(buildOnlineOrderEditPayload(existing, {
    ...existing, leadSourceIds: ["source-admin", "source-google"], staffNote: "New note",
  }, { ...options, selectedAdminIds: ["old-admin"] }), { staffNote: "New note" })
})

test("online order edits reject clearing all assigned sources", () => {
  assert.throws(() => buildOnlineOrderEditPayload(original, { ...original, leadSourceIds: [] }, {
    adminSourceSelected: false, originalAdminIds: [], selectedAdminIds: [],
  }), /Select at least one lead source/)
})

test("does not create requests for unchanged fields", () => {
  assert.deepEqual(buildOrderEditMutations(original, {
    salesRepresentativeId: "rep-1",
    leadSourceIds: ["source-google", "source-meta"],
    leadSourceNote: "Original attribution",
    salesNote: "Customer note",
    staffNote: "Staff note",
    paymentMethod: "UPI",
    transactionId: "UPI-1",
  }), [])
})

test("creates one ordered action per changed field with the documented clear values", () => {
  assert.deepEqual(buildOrderEditMutations(original, {
    salesRepresentativeId: "",
    leadSourceIds: ["source-custom", "source-partner"],
    leadSourceNote: " Updated attribution ",
    salesNote: "",
    staffNote: "",
    paymentMethod: "CARD",
    transactionId: " CARD-2 ",
  }), [
    { field: "salesRepresentativeId", payload: { action: "UPDATE_SALES_REPRESENTATIVE", salesRepresentativeId: null } },
    { field: "leadSource", payload: { action: "UPDATE_LEAD_SOURCE", leadSourceIds: ["source-custom", "source-partner"], leadSourceNote: "Updated attribution" } },
    { field: "salesNote", payload: { action: "UPDATE_SALES_NOTE", salesNote: "" } },
    { field: "staffNote", payload: { action: "UPDATE_STAFF_NOTE", staffNote: null } },
    { field: "payment", payload: { action: "UPDATE_PAYMENT_METHOD", paymentMethod: "CARD", transactionId: "CARD-2" } },
  ])
})

test("updates payment when only its reference changes and omits empty references", () => {
  assert.deepEqual(buildOrderEditMutations(original, { ...original, transactionId: "UPI-2" }), [
    { field: "payment", payload: { action: "UPDATE_PAYMENT_METHOD", paymentMethod: "UPI", transactionId: "UPI-2" } },
  ])
  assert.deepEqual(buildOrderEditMutations(original, { ...original, transactionId: "" }), [
    { field: "payment", payload: { action: "UPDATE_PAYMENT_METHOD", paymentMethod: "UPI" } },
  ])
  assert.deepEqual(buildOrderEditMutations(original, { ...original, paymentMethod: "CASH", transactionId: "ignored" }), [
    { field: "payment", payload: { action: "UPDATE_PAYMENT_METHOD", paymentMethod: "CASH" } },
  ])
})

test("updates the bank account by itself and preserves the account on reference-only edits", () => {
  const baseline = { ...original, bankAccountId: "bank-1" }
  const [moved] = buildOrderEditMutations(baseline, { ...baseline, bankAccountId: " bank-2 " })
  assert.deepEqual(moved, {
    field: "payment",
    payload: { action: "UPDATE_PAYMENT_METHOD", paymentMethod: "UPI", transactionId: "UPI-1", bankAccountId: "bank-2" },
  })
  assert.equal(applyOrderEditMutation(baseline, moved).bankAccountId, "bank-2")
  const [referenceEdit] = buildOrderEditMutations(baseline, { ...baseline, transactionId: "UPI-2" })
  assert.equal(referenceEdit.payload.bankAccountId, "bank-1")
  const [cleared] = buildOrderEditMutations(baseline, { ...baseline, bankAccountId: "" })
  assert.equal("bankAccountId" in cleared.payload, false)
  assert.equal(applyOrderEditMutation(baseline, cleared).bankAccountId, null)

  const cash = { ...baseline, paymentMethod: "CASH", transactionId: "cash-reference" }
  const [cashEdit] = buildOrderEditMutations(cash, { ...cash, bankAccountId: "cash-account" })
  assert.equal(cashEdit.payload.transactionId, "cash-reference")
})

test("lead-source updates preserve unchanged fields and use explicit reset values", () => {
  assert.deepEqual(buildOrderEditMutations(original, {
    ...original,
    leadSourceIds: ["source-google", "source-meta"],
    leadSourceNote: "Updated note",
  }), [
    { field: "leadSource", payload: { action: "UPDATE_LEAD_SOURCE", leadSourceNote: "Updated note" } },
  ])

  assert.deepEqual(buildOrderEditMutations(original, {
    ...original,
    leadSourceIds: ["source-custom"],
    leadSourceNote: "",
  }), [
    { field: "leadSource", payload: { action: "UPDATE_LEAD_SOURCE", leadSourceIds: ["source-custom"], leadSourceNote: null } },
  ])
})

test("lead-source notes enforce the backend 5000 character limit", () => {
  assert.throws(() => buildOrderEditMutations(original, {
    ...original,
    leadSourceNote: "x".repeat(5001),
  }), /5,000/)
})

test("can exclude representative and payment mutations when those controls are ineligible", () => {
  assert.deepEqual(buildOrderEditMutations(original, {
    ...original,
    salesRepresentativeId: "rep-2",
    salesNote: "Updated",
    paymentMethod: "CARD",
  }, { includeSalesRepresentative: false, includePayment: false }), [
    { field: "salesNote", payload: { action: "UPDATE_SALES_NOTE", salesNote: "Updated" } },
  ])
})

test("validates payment method and reference length", () => {
  assert.throws(() => buildOrderEditMutations(original, { ...original, paymentMethod: "COD" }), /Cash, UPI or Card/)
  assert.throws(() => buildOrderEditMutations(original, { ...original, transactionId: "x".repeat(151) }), /150/)
})

test("runs actions sequentially and stops at the first failure", async () => {
  const mutations = buildOrderEditMutations(original, { ...original, salesNote: "New", staffNote: "New staff", paymentMethod: "CARD" })
  const calls = []
  const result = await runOrderEditMutations(mutations, async (mutation) => {
    calls.push(mutation.field)
    if (mutation.field === "staffNote") throw new Error("backend rejected staff note")
  })
  assert.deepEqual(calls, ["salesNote", "staffNote"])
  assert.deepEqual(result.completed.map((mutation) => mutation.field), ["salesNote"])
  assert.equal(result.failed?.field, "staffNote")
  assert.match(result.error?.message || "", /backend rejected/)
})

test("runs every changed action in order when all requests succeed", async () => {
  const mutations = buildOrderEditMutations(original, { ...original, salesRepresentativeId: "rep-2", salesNote: "New", staffNote: "New staff" })
  const calls = []
  const result = await runOrderEditMutations(mutations, async (mutation) => { calls.push(mutation.field) })
  assert.deepEqual(calls, ["salesRepresentativeId", "salesNote", "staffNote"])
  assert.deepEqual(result.completed, mutations)
  assert.equal(result.failed, null)
  assert.equal(result.error, null)
})

test("applies completed mutations to a snapshot for safe partial-failure retries", () => {
  const mutation = { field: "staffNote", payload: { action: "UPDATE_STAFF_NOTE", staffNote: null } }
  assert.deepEqual(applyOrderEditMutation(original, mutation), { ...original, staffNote: null })
})

test("applies successful lead-source mutations to the retry baseline", () => {
  assert.deepEqual(applyOrderEditMutation(original, {
    field: "leadSource",
    payload: { action: "UPDATE_LEAD_SOURCE", leadSourceIds: ["source-partner"], leadSourceNote: null },
  }), {
    ...original,
    leadSourceIds: ["source-partner"],
    leadSourceNote: null,
  })
})
