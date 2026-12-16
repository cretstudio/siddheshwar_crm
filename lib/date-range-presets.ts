export type DateRangePreset =
  | "allTime"
  | "today"
  | "yesterday"
  | "last7Days"
  | "last30Days"
  | "singleDay"
  | "customRange"

export const DATE_RANGE_PRESET_OPTIONS: ReadonlyArray<{ value: DateRangePreset; label: string }> = [
  { value: "allTime", label: "All Time" },
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "last7Days", label: "Last 7 Days" },
  { value: "last30Days", label: "Last 30 Days" },
  { value: "singleDay", label: "Single Day" },
  { value: "customRange", label: "Custom Range" },
]

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

function shiftDate(value: string, days: number) {
  if (!ISO_DATE.test(value)) return ""
  const [year, month, day] = value.split("-").map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  if (Number.isNaN(date.getTime())) return ""
  date.setUTCDate(date.getUTCDate() + days)
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`
}

export function resolveDateRangePreset(
  preset: DateRangePreset,
  today: string,
  appliedStart = "",
  appliedEnd = "",
): { startDate: string; endDate: string } | null {
  if (preset === "allTime") return null
  if (preset === "singleDay") {
    return appliedStart ? { startDate: appliedStart, endDate: appliedStart } : null
  }
  if (preset === "customRange") {
    return appliedStart && appliedEnd ? { startDate: appliedStart, endDate: appliedEnd } : null
  }
  if (preset === "today") return { startDate: today, endDate: today }
  if (preset === "yesterday") {
    const yesterday = shiftDate(today, -1)
    return yesterday ? { startDate: yesterday, endDate: yesterday } : null
  }
  const days = preset === "last7Days" ? 6 : 29
  const startDate = shiftDate(today, -days)
  return startDate ? { startDate, endDate: today } : null
}

export function resolveSalesReportPreset(
  preset: DateRangePreset,
  today: string,
  appliedStart = "",
  appliedEnd = "",
): { filter: "ALL" | "TODAY" | "CUSTOM"; startDate: string; endDate: string } {
  if (preset === "allTime") return { filter: "ALL", startDate: "", endDate: "" }
  if (preset === "today") return { filter: "TODAY", startDate: "", endDate: "" }

  const range = resolveDateRangePreset(preset, today, appliedStart, appliedEnd)
  return {
    filter: "CUSTOM",
    startDate: range?.startDate ?? "",
    endDate: range?.endDate ?? "",
  }
}
