export type LeadSourceOption = {
  id: string
  name: string
  slug: string
  type?: "SYSTEM" | "CUSTOM"
  isActive?: boolean
}

export type LeadSourceAllocation = string | {
  leadSourceId?: string | null
  adminId?: string | null
  amount?: string | number | null
  leadValue?: string | number | null
  leadSource?: LeadSourceOption | null
  admin?: { id?: string | null; fullName?: string | null } | null
}

export type LeadSourceHistoryEntry = {
  id?: string | null
  leadSourceId?: string | null
  leadSourceName?: string | null
  leadSourceSlug?: string | null
  leadSourceType?: LeadSourceOption["type"] | null
  adminId?: string | null
  leadValue?: string | number | null
  leadSource?: LeadSourceOption | null
  admin?: { id?: string | null; fullName?: string | null } | null
}

export type LeadSourceOrderLike = {
  leadSourceIds?: Array<string | null | undefined> | null
  leadSources?: Array<Partial<LeadSourceOption> | null> | null
  leadSourceId?: string | null
  leadSource?: LeadSourceAllocation[] | Partial<LeadSourceOption> | null
  leadSourceHistory?: LeadSourceHistoryEntry[] | null
}

type LeadSourceHistoryFilters = {
  page: number
  limit: number
  fromDate?: string
  toDate?: string
  sortOrder: "newest" | "oldest"
}

const uniqueIds = (values: Array<string | null | undefined>) => {
  const seen = new Set<string>()
  const ids: string[] = []
  for (const value of values) {
    const id = typeof value === "string" ? value.trim() : ""
    if (!id || seen.has(id)) continue
    seen.add(id)
    ids.push(id)
  }
  return ids
}

export function isAdminLeadSource(source: { name?: unknown; slug?: unknown }) {
  const name = typeof source.name === "string" ? source.name.trim().toLowerCase() : ""
  const slug = typeof source.slug === "string" ? source.slug.trim().toLowerCase() : ""
  return name === "admin" || slug === "admin"
}

export function excludeAdminLeadSources<T extends { name?: unknown; slug?: unknown }>(sources: T[]) {
  return sources.filter((source) => !isAdminLeadSource(source))
}

export function sortLeadSourcesSelectedFirst<T extends { id: string }>(sources: T[], selectedIds: string[]) {
  const selected = new Set(selectedIds)
  return [
    ...sources.filter((source) => selected.has(source.id)),
    ...sources.filter((source) => !selected.has(source.id)),
  ]
}

export function buildLeadSourceCreateFields(
  selectedIds: string[],
  sources: LeadSourceOption[],
  note: string,
) {
  const leadSourceIds = uniqueIds(selectedIds)
  if (!leadSourceIds.length) throw new Error("Select at least one source.")
  const available = new Set(sources.map((source) => source.id))
  if (leadSourceIds.some((id) => !available.has(id))) {
    throw new Error("A selected source is no longer available.")
  }
  const leadSourceNote = note.trim()
  return {
    leadSourceIds,
    ...(leadSourceNote ? { leadSourceNote } : {}),
  }
}

export function getOrderLeadSourceIds(order: LeadSourceOrderLike) {
  const direct = uniqueIds(order.leadSourceIds || [])
  if (direct.length) return direct

  const related = uniqueIds((order.leadSources || []).map((source) => source?.id))
  if (related.length) return related

  const legacyId = uniqueIds([order.leadSourceId])
  if (legacyId.length) return legacyId

  const legacyRelation = uniqueIds([
    !Array.isArray(order.leadSource) ? order.leadSource?.id : null,
  ])
  if (legacyRelation.length) return legacyRelation

  return uniqueIds((order.leadSourceHistory || []).map((entry) =>
    entry.leadSourceId || entry.leadSource?.id,
  ))
}

export function normalizeLeadSources(payload: unknown) {
  const source = payload as { data?: unknown[]; leadSources?: unknown[] } | null
  const raw = Array.isArray(source?.data)
    ? source.data
    : Array.isArray(source?.leadSources)
      ? source.leadSources
      : []

  return raw.flatMap((value) => {
    const item = value as Record<string, unknown>
    const id = typeof item.id === "string" ? item.id.trim() : ""
    const slug = typeof item.slug === "string" ? item.slug.trim() : ""
    if (!id || !slug) return []
    const name = typeof item.name === "string" ? item.name.trim() : ""
    const type = item.type === "SYSTEM" || item.type === "CUSTOM" ? item.type : undefined
    const isActive = typeof item.isActive === "boolean" ? item.isActive : undefined
    return [{ id, name: name || slug, slug, type, isActive }]
  }) satisfies LeadSourceOption[]
}

export function buildLeadSourceHistoryUrl(adminId: string, filters: LeadSourceHistoryFilters) {
  const query = new URLSearchParams({
    page: String(Math.max(1, Math.trunc(filters.page) || 1)),
    limit: String(Math.min(100, Math.max(1, Math.trunc(filters.limit) || 20))),
  })
  if (filters.fromDate) query.set("fromDate", filters.fromDate)
  if (filters.toDate) query.set("toDate", filters.toDate)
  query.set("sortOrder", filters.sortOrder)
  return `/v1/pos/lead-source/history/${encodeURIComponent(adminId)}?${query.toString()}`
}

export function getKolkataISODate(now: Date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now)
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${value.year}-${value.month}-${value.day}`
}
