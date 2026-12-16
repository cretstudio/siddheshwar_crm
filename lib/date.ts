/**
 * Date helpers shared by the admin filters.
 *
 * Everything here works in **local** calendar days on purpose. `new Date("2026-10-04")`
 * and `Date.prototype.toISOString()` both interpret the value as UTC, which renders as
 * the previous day in negative UTC offsets, so ISO strings are always parsed and
 * produced through local getters instead.
 */

/** The current local calendar day, with the time dropped. */
export function startOfToday(now: Date = new Date()) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

/** The first day of `date`'s month. */
export function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

/** `date` shifted by `amount` days, keeping the time of day. */
export function addDays(date: Date, amount: number) {
  const next = new Date(date)
  next.setDate(next.getDate() + amount)
  return next
}

/** Serialises a `Date` to `YYYY-MM-DD` using local getters. */
export function toISODate(date: Date) {
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, "0")
  const day = `${date.getDate()}`.padStart(2, "0")
  return `${year}-${month}-${day}`
}

/**
 * Parses a `YYYY-MM-DD` string as a local midnight date. Returns `undefined` for an
 * empty or malformed value so callers can fall back rather than render `Invalid Date`.
 */
export function parseISODate(value: string) {
  if (!value) return undefined
  const [year, month, day] = value.split("-").map(Number)
  if (!year || !month || !day) return undefined
  const date = new Date(year, month - 1, day)
  return Number.isNaN(date.getTime()) ? undefined : date
}

export type DisplayDateValue = string | number | Date | null | undefined

const fullDateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
})

const fullDateTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})

const fullDateTime12HourFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h12",
})

/** Formats user-visible full dates consistently as `DD/MM/YYYY`. */
export function formatDisplayDate(value: DisplayDateValue, fallback = "—") {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const parsed = parseISODate(value)
    if (!parsed || toISODate(parsed) !== value) return fallback
    const [year, month, day] = value.split("-")
    return `${day}/${month}/${year}`
  }

  const date = toValidDate(value)
  return date ? fullDateFormatter.format(date) : fallback
}

/** Formats user-visible timestamps as `DD/MM/YYYY, HH:mm` in India time. */
export function formatDisplayDateTime(value: DisplayDateValue, fallback = "—") {
  const date = toValidDate(value)
  return date ? fullDateTimeFormatter.format(date) : fallback
}

export function formatDisplayDateTime12Hour(value: DisplayDateValue, fallback = "—") {
  const date = toValidDate(value)
  return date ? fullDateTime12HourFormatter.format(date).toUpperCase() : fallback
}

function toValidDate(value: DisplayDateValue) {
  if (value === null || value === undefined || value === "") return undefined
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date
}
