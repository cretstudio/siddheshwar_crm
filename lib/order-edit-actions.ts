export type OrderEditField = "salesRepresentativeId" | "leadSource" | "salesNote" | "staffNote" | "payment"

type OrderLeadSourceEntry = {
  id?: string | null
  leadSourceId?: string | null
  leadSource?: { id?: string | null } | null
}

export type OrderEditSnapshot = {
  salesRepresentativeId: string | null
  leadSourceIds: string[]
  leadSourceNote: string | null
  salesNote: string
  staffNote: string | null
  paymentMethod: string | null
  transactionId: string | null
  bankAccountId: string | null
}

export type OrderEditDraft = {
  salesRepresentativeId?: string | null
  leadSourceIds?: Array<string | null | undefined> | null
  leadSources?: Array<{ id?: string | null } | null> | null
  leadSourceId?: string | null
  leadSource?: Array<string | OrderLeadSourceEntry> | { id?: string | null } | null
  leadSourceHistory?: OrderLeadSourceEntry[] | null
  leadSourceNote?: string | null
  salesNote?: string | null
  staffNote?: string | null
  paymentMethod?: string | null
  transactionId?: string | null
  bankAccountId?: string | null
}

export type OrderEditMutation = {
  field: OrderEditField
  payload:
    | { action: "UPDATE_SALES_REPRESENTATIVE"; salesRepresentativeId: string | null }
    | { action: "UPDATE_LEAD_SOURCE"; leadSourceIds?: string[]; leadSourceNote?: string | null }
    | { action: "UPDATE_SALES_NOTE"; salesNote: string }
    | { action: "UPDATE_STAFF_NOTE"; staffNote: string | null }
    | { action: "UPDATE_PAYMENT_METHOD"; paymentMethod: string; transactionId?: string; bankAccountId?: string }
}

const trimmed = (value: unknown) => typeof value === "string" ? value.trim() : ""
const nullable = (value: unknown) => trimmed(value) || null
const sameIds = (left: string[], right: string[]) => left.length === right.length && left.every((id, index) => id === right[index])
const uniqueIds = (values: Array<string | null | undefined>) => {
  const seen = new Set<string>()
  return values.flatMap((value) => {
    const id = trimmed(value)
    if (!id || seen.has(id)) return []
    seen.add(id)
    return [id]
  })
}
const orderLeadSourceIds = (order: OrderEditDraft) => {
  const direct = uniqueIds(order.leadSourceIds || [])
  if (direct.length) return direct
  const related = uniqueIds((order.leadSources || []).map((source) => source?.id))
  if (related.length) return related
  const legacyId = uniqueIds([order.leadSourceId])
  if (legacyId.length) return legacyId
  const legacyRelation = uniqueIds([!Array.isArray(order.leadSource) ? order.leadSource?.id : null])
  if (legacyRelation.length) return legacyRelation
  return uniqueIds((order.leadSourceHistory || []).map((entry) => entry.leadSourceId || entry.leadSource?.id))
}
function buildPaymentMutation(method: string | null, reference: string | null, bankAccountId: string | null) {
  if (!method || !["CASH", "UPI", "CARD"].includes(method)) throw new Error("Select Cash, UPI or Card.")
  const transactionId = trimmed(reference)
  if (transactionId.length > 150) throw new Error("Transaction reference must be at most 150 characters.")
  return {
    action: "UPDATE_PAYMENT_METHOD" as const,
    paymentMethod: method,
    ...(transactionId ? { transactionId } : {}),
    ...(bankAccountId ? { bankAccountId } : {}),
  }
}

export function normalizeOrderEditSnapshot(order: OrderEditDraft): OrderEditSnapshot {
  const paymentMethod = nullable(order.paymentMethod)?.toUpperCase() || null
  return {
    salesRepresentativeId: nullable(order.salesRepresentativeId),
    leadSourceIds: orderLeadSourceIds(order),
    leadSourceNote: nullable(order.leadSourceNote),
    salesNote: trimmed(order.salesNote),
    staffNote: nullable(order.staffNote),
    paymentMethod,
    transactionId: nullable(order.transactionId),
    bankAccountId: nullable(order.bankAccountId),
  }
}

type OnlineOrderEditPayload = {
  salesRepresentativeId?: string | null
  salesNote?: string | null
  staffNote?: string | null
  leadSourceId?: string
  leadSourceIds?: string[]
  adminIds?: string[]
}

export function buildOnlineOrderEditPayload(
  original: OrderEditSnapshot,
  draft: OrderEditDraft,
  attribution: { adminSourceSelected: boolean; originalAdminIds: string[]; selectedAdminIds: string[] },
): OnlineOrderEditPayload {
  const current = normalizeOrderEditSnapshot(draft)
  const payload: OnlineOrderEditPayload = {}
  if (current.salesRepresentativeId !== original.salesRepresentativeId) {
    payload.salesRepresentativeId = current.salesRepresentativeId
  }
  if (current.salesNote !== original.salesNote) payload.salesNote = current.salesNote || null
  if (current.staffNote !== original.staffNote) payload.staffNote = current.staffNote

  const sourceChanged = !sameIds([...current.leadSourceIds].sort(), [...original.leadSourceIds].sort())
  const adminIds = uniqueIds(attribution.selectedAdminIds)
  const adminsChanged = attribution.adminSourceSelected &&
    !sameIds([...adminIds].sort(), uniqueIds(attribution.originalAdminIds).sort())
  if (sourceChanged || adminsChanged) {
    if (!current.leadSourceIds.length) throw new Error("Select at least one lead source.")
    if (current.leadSourceIds.length > 100) throw new Error("Select up to 100 lead sources.")
    if (attribution.adminSourceSelected) {
      if (!adminIds.length) throw new Error("Select at least one admin for the Admin lead source.")
      if (adminIds.length > 100) throw new Error("Select up to 100 admins.")
      payload.adminIds = adminIds
    }
    if (current.leadSourceIds.length === 1) {
      payload.leadSourceId = current.leadSourceIds[0]
    } else {
      payload.leadSourceIds = current.leadSourceIds
    }
  }
  return payload
}

export function buildOrderEditMutations(
  original: OrderEditSnapshot,
  draft: OrderEditDraft,
  options: { includeSalesRepresentative?: boolean; includePayment?: boolean } = {},
): OrderEditMutation[] {
  const current = normalizeOrderEditSnapshot(draft)
  const mutations: OrderEditMutation[] = []

  if (options.includeSalesRepresentative !== false && current.salesRepresentativeId !== original.salesRepresentativeId) {
    mutations.push({
      field: "salesRepresentativeId",
      payload: { action: "UPDATE_SALES_REPRESENTATIVE", salesRepresentativeId: current.salesRepresentativeId },
    })
  }
  const leadSourceIdsChanged = !sameIds(current.leadSourceIds, original.leadSourceIds)
  const leadSourceNoteChanged = current.leadSourceNote !== original.leadSourceNote
  if (leadSourceIdsChanged || leadSourceNoteChanged) {
    if (!current.leadSourceIds.length) throw new Error("Select at least one lead source.")
    if ((current.leadSourceNote?.length || 0) > 5000) throw new Error("Lead source note must be at most 5,000 characters.")
    mutations.push({
      field: "leadSource",
      payload: {
        action: "UPDATE_LEAD_SOURCE",
        ...(leadSourceIdsChanged ? { leadSourceIds: current.leadSourceIds } : {}),
        ...(leadSourceNoteChanged ? { leadSourceNote: current.leadSourceNote } : {}),
      },
    })
  }
  if (current.salesNote !== original.salesNote) {
    mutations.push({ field: "salesNote", payload: { action: "UPDATE_SALES_NOTE", salesNote: current.salesNote } })
  }
  if (current.staffNote !== original.staffNote) {
    mutations.push({ field: "staffNote", payload: { action: "UPDATE_STAFF_NOTE", staffNote: current.staffNote } })
  }
  if (options.includePayment !== false && (
    current.paymentMethod !== original.paymentMethod ||
    (current.paymentMethod !== "CASH" && current.transactionId !== original.transactionId) ||
    current.bankAccountId !== original.bankAccountId
  )) {
    const reference = current.paymentMethod === "CASH"
      ? (original.paymentMethod === "CASH" ? original.transactionId : null)
      : current.transactionId
    const payment = buildPaymentMutation(current.paymentMethod, reference, current.bankAccountId)
    mutations.push({ field: "payment", payload: payment })
  }
  return mutations
}

export function applyOrderEditMutation(snapshot: OrderEditSnapshot, mutation: OrderEditMutation): OrderEditSnapshot {
  switch (mutation.payload.action) {
    case "UPDATE_SALES_REPRESENTATIVE":
      return { ...snapshot, salesRepresentativeId: mutation.payload.salesRepresentativeId }
    case "UPDATE_LEAD_SOURCE":
      return {
        ...snapshot,
        leadSourceIds: mutation.payload.leadSourceIds ?? snapshot.leadSourceIds,
        leadSourceNote: "leadSourceNote" in mutation.payload ? mutation.payload.leadSourceNote ?? null : snapshot.leadSourceNote,
      }
    case "UPDATE_SALES_NOTE":
      return { ...snapshot, salesNote: mutation.payload.salesNote }
    case "UPDATE_STAFF_NOTE":
      return { ...snapshot, staffNote: mutation.payload.staffNote }
    case "UPDATE_PAYMENT_METHOD":
      return {
        ...snapshot,
        paymentMethod: mutation.payload.paymentMethod,
        transactionId: mutation.payload.transactionId || null,
        bankAccountId: mutation.payload.bankAccountId ?? null,
      }
  }
}

export async function runOrderEditMutations(
  mutations: OrderEditMutation[],
  send: (mutation: OrderEditMutation) => Promise<void>,
) {
  const completed: OrderEditMutation[] = []
  for (const mutation of mutations) {
    try {
      await send(mutation)
      completed.push(mutation)
    } catch (cause) {
      return {
        completed,
        failed: mutation,
        error: cause instanceof Error ? cause : new Error("Could not update the order."),
      }
    }
  }
  return { completed, failed: null, error: null }
}
