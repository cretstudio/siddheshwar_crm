export type SalesReportFilter = "ALL" | "TODAY" | "THIS_WEEK" | "THIS_MONTH" | "THIS_YEAR" | "CUSTOM"

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const EARLIEST_REPORT_DATE = "1970-01-01"
const MAX_CUSTOM_DAYS = 366
const DAY_MS = 86_400_000

function parseDateOnly(value: string) {
  if (!ISO_DATE.test(value)) return null
  const [year, month, day] = value.split("-").map(Number)
  const parsed = new Date(Date.UTC(year, month - 1, day))

  return parsed.getUTCFullYear() === year
    && parsed.getUTCMonth() === month - 1
    && parsed.getUTCDate() === day
    ? parsed
    : null
}

export function indiaReportDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date)
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${value.year}-${value.month}-${value.day}`
}

export function previousReportDate(value: string) {
  const date = parseDateOnly(value)
  if (!date) return ""
  date.setUTCDate(date.getUTCDate() - 1)
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`
}

export function salesReportQuery(filter: SalesReportFilter, startDate = "", endDate = "") {
  if (filter !== "CUSTOM") {
    return { query: new URLSearchParams({ filter }).toString(), error: null }
  }

  const start = parseDateOnly(startDate)
  const end = parseDateOnly(endDate)
  if (!start || !end) return { query: null, error: "Select a valid start and end date." }
  if (startDate < EARLIEST_REPORT_DATE || endDate < EARLIEST_REPORT_DATE) {
    return { query: null, error: "Dates must be on or after 1 Jan 1970." }
  }
  if (start > end) return { query: null, error: "Start date must be on or before end date." }

  const inclusiveDays = Math.round((end.getTime() - start.getTime()) / DAY_MS) + 1
  if (inclusiveDays > MAX_CUSTOM_DAYS) {
    return { query: null, error: "Custom ranges can include at most 366 days." }
  }

  return {
    query: new URLSearchParams({ filter, startDate, endDate }).toString(),
    error: null,
  }
}
