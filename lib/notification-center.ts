export type AdminNotificationItem = {
  id: string
  title: string
  body: string
  imageUrl: string | null
  url: string | null
  receivedAt: string
  /** Complete backend object from SSE, including optional and future fields. */
  source?: Record<string, unknown>
}

export function mergeUnreadNotifications(current: AdminNotificationItem[], incoming: AdminNotificationItem[]) {
  const byId = new Map(current.map((item) => [item.id, item]))
  for (const item of incoming) {
    if (item.source?.isRead === true || item.source?.readStatus === "READ") byId.delete(item.id)
    else byId.set(item.id, item)
  }
  return [...byId.values()].sort((a, b) => {
    const left = Date.parse(a.receivedAt)
    const right = Date.parse(b.receivedAt)
    return (Number.isFinite(right) ? right : 0) - (Number.isFinite(left) ? left : 0)
  }).slice(0, 10)
}

/** Apply all changes before trimming, so a later read can restore the 10th row. */
export function reconcileUnreadNotifications(
  fetched: AdminNotificationItem[],
  changes: Iterable<[string, { revision: number; item: AdminNotificationItem | null }]>,
  started: number,
  readAllRevision: number,
) {
  const rows = new Map((readAllRevision > started ? [] : fetched).map((item) => [item.id, item]))
  for (const [id, change] of changes) {
    if (change.revision <= started) continue
    rows.delete(id)
    if (change.item && change.revision > readAllRevision) rows.set(id, change.item)
  }
  return mergeUnreadNotifications([], [...rows.values()])
}

const clean = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim()

export function normalizeNotificationUrl(value: unknown) {
  const url = clean(value)
  return url.startsWith("/") && !url.startsWith("//") ? url : null
}

export function normalizeUnreadNotificationCount(value: unknown) {
  if (!value || typeof value !== "object") return 0
  const envelope = value as Record<string, unknown>
  const nested = envelope.data && typeof envelope.data === "object"
    ? envelope.data as Record<string, unknown>
    : undefined
  const parsed = Number(
    envelope.unreadCount ??
    envelope.count ??
    nested?.unreadCount ??
    nested?.count ??
    envelope.data,
  )
  return Number.isFinite(parsed) ? Math.max(0, Math.trunc(parsed)) : 0
}

export function incrementUnreadNotificationCount(current: number) {
  return current + 1
}

export function normalizeAdminNotificationList(value: unknown): AdminNotificationItem[] {
  if (!value || typeof value !== "object") return []
  const envelope = value as Record<string, unknown>
  const nested = envelope.data && typeof envelope.data === "object" && !Array.isArray(envelope.data)
    ? envelope.data as Record<string, unknown>
    : undefined
  const rows = Array.isArray(envelope.notifications)
    ? envelope.notifications
    : Array.isArray(nested?.notifications)
      ? nested.notifications
      : Array.isArray(envelope.items)
        ? envelope.items
        : Array.isArray(nested?.items)
          ? nested.items
          : Array.isArray(envelope.data)
            ? envelope.data
            : []

  return rows.flatMap((item) => {
    if (!item || typeof item !== "object") return []
    const record = item as Record<string, unknown>
    const id = clean(record.id ?? record.notificationId)
    if (!id) return []
    const notification = record.notification && typeof record.notification === "object"
      ? record.notification as Record<string, unknown>
      : record
    const data = notification.data && typeof notification.data === "object"
      ? notification.data as Record<string, unknown>
      : notification.payload && typeof notification.payload === "object"
        ? notification.payload as Record<string, unknown>
        : undefined

    return [{
      id,
      title: clean(notification.title ?? record.title) || "New notification",
      body: clean(notification.body ?? notification.message ?? record.body ?? record.message),
      imageUrl: clean(notification.imageUrl ?? notification.image ?? record.imageUrl ?? record.image) || null,
      url: normalizeNotificationUrl(
        record.url ??
        record.deepLink ??
        notification.url ??
        notification.deepLink ??
        data?.url ??
        data?.deepLink,
      ),
      receivedAt: clean(record.createdAt ?? record.sentAt ?? record.receivedAt ?? notification.createdAt),
    }]
  })
}
