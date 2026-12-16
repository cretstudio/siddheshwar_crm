export type NeedsActionCounts = {
  total: number
  orders: number
  returns: number
  videoConsultations: number
  tryAtHome: number
  contactRequests: number
  twoHourDelivery: number
}

const zeroCounts: NeedsActionCounts = {
  total: 0,
  orders: 0,
  returns: 0,
  videoConsultations: 0,
  tryAtHome: 0,
  contactRequests: 0,
  twoHourDelivery: 0,
}

const countValue = (value: unknown) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.max(0, Math.trunc(parsed)) : 0
}

export function normalizeNeedsActionCounts(value: unknown): NeedsActionCounts {
  const source = value && typeof value === "object" ? value as Record<string, unknown> : {}
  return {
    total: countValue(source.total),
    orders: countValue(source.orders),
    returns: countValue(source.returns),
    videoConsultations: countValue(source.videoConsultations),
    tryAtHome: countValue(source.tryAtHome),
    contactRequests: countValue(source.contactRequests),
    twoHourDelivery: countValue(source.twoHourDelivery),
  }
}

const countByUrl: Record<string, keyof NeedsActionCounts> = {
  "/orders": "orders",
  "/returns": "returns",
  "/video-consultations": "videoConsultations",
  "/try-at-home": "tryAtHome",
  "/contact-requests": "contactRequests",
  "/self-delivery": "twoHourDelivery",
}

export function needsActionCountForUrl(counts: NeedsActionCounts | null, url: string) {
  if (!counts) return 0
  const key = countByUrl[url]
  return key ? counts[key] : 0
}

export function needsActionCountForGroup(counts: NeedsActionCounts | null, urls: string[]) {
  return urls.reduce((total, url) => total + needsActionCountForUrl(counts, url), 0)
}

export function formatNeedsActionCount(count: number) {
  return count > 99 ? "99+" : String(count)
}

export function shouldRequestNeedsActionCount(canLoad: boolean, alreadyLoaded: boolean) {
  return canLoad && !alreadyLoaded
}

export const EMPTY_NEEDS_ACTION_COUNTS = zeroCounts
