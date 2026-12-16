import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"

import {
  buildCancellationDecisionPayload,
  cancellationDecisionEndpoint,
} from "./order-cancellation-decision.ts"

test("builds approve and reject payloads without additional fields", () => {
  assert.deepEqual(buildCancellationDecisionPayload("APPROVE", "  Approved by admin  "), {
    decision: "APPROVE",
    remark: "Approved by admin",
  })
  assert.deepEqual(buildCancellationDecisionPayload("REJECT", ""), {
    decision: "REJECT",
  })
})

test("rejects unsupported decisions", () => {
  assert.throws(
    () => buildCancellationDecisionPayload("CANCEL", "No longer needed"),
    /APPROVE or REJECT/,
  )
})

test("enforces the 2000 character remark limit", () => {
  assert.equal(
    buildCancellationDecisionPayload("APPROVE", "x".repeat(2000)).remark?.length,
    2000,
  )
  assert.throws(
    () => buildCancellationDecisionPayload("APPROVE", "x".repeat(2001)),
    /at most 2000 characters/,
  )
})

test("encodes the order id in the cancellation decision endpoint", () => {
  assert.equal(
    cancellationDecisionEndpoint("order/with spaces"),
    "/v1/orders/admin/order%2Fwith%20spaces/cancellation-decision",
  )
})

test("order details exposes the admin decision workflow only for cancellation requests", async () => {
  const source = await readFile(new URL("../app/(app)/orders/[id]/page.tsx", import.meta.url), "utf8")

  assert.match(source, /order\.orderStatus\)\.toUpperCase\(\) === "CANCELLATION_REQUESTED"/)
  assert.match(source, /cancellationDecisionEndpoint\(order\.id\)/)
  assert.match(source, /method: "POST"/)
  assert.match(source, /body: JSON\.stringify\(payload\)/)
  assert.match(source, /maxLength=\{2000\}/)
  assert.match(source, /Approve cancellation/)
  assert.match(source, /Reject cancellation/)
})
