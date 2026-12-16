export type OrderDatePreset =
  | "allTime"
  | "today"
  | "yesterday"
  | "last7Days"
  | "last30Days"
  | "singleDay"
  | "customRange"

const toLocalIsoDate = (date: Date) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

export function getOrderDateRange(
  preset: OrderDatePreset,
  today = new Date(),
) {
  if (preset === "allTime" || preset === "customRange" || preset === "singleDay") return null

  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const start = new Date(end)

  if (preset === "yesterday") {
    start.setDate(start.getDate() - 1)
    end.setDate(end.getDate() - 1)
  } else if (preset === "last7Days") {
    start.setDate(start.getDate() - 6)
  } else if (preset === "last30Days") {
    start.setDate(start.getDate() - 29)
  }

  return {
    startDate: toLocalIsoDate(start),
    endDate: toLocalIsoDate(end),
  }
}
