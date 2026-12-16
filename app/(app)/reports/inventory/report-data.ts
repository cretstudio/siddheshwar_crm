import { resolveDateRangePreset, type DateRangePreset } from "@/lib/date-range-presets"

export type Period = DateRangePreset
type Movement = { date: string; product: string; source: string; type: string; quantity: number }
type Audit = { date: string; expected: number; scanned: number; missing: number; excess: number; completed: boolean }
type Data = { movements: Movement[]; audits: Audit[] }
export const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
const products = ["Banarasi Silk Saree", "Kanjivaram Silk Saree", "Cotton Printed Saree", "Chanderi Silk Saree", "Embroidered Suit Set"]
const sources = ["Sales", "Returns", "Stock Adjustments", "Stock Audits", "Other Stock In/Out"]

// Deterministic local fixtures. No API or operational inventory dependency.
export function sampleData(today: string): Data {
  const movements: Movement[] = []
  const audits: Audit[] = []
  const end = new Date(`${today}T00:00:00`)
  const start = new Date(end.getFullYear(), 0, 1)
  let index = 0
  for (const day = new Date(start); day <= end; day.setDate(day.getDate() + 1), index++) {
    const date = dateKey(day)
    movements.push(
      { date, product: products[index % 5], source: "Sales", type: "Sale", quantity: -(8 + index % 9) },
      { date, product: products[(index + 1) % 5], source: "Returns", type: "Return", quantity: 1 + index % 3 },
      { date, product: products[(index + 2) % 5], source: "Other Stock In/Out", type: index % 4 ? "Stock In" : "Stock Out", quantity: index % 4 ? 15 + index % 12 : -4 },
    )
    if (index % 2 === 0) {
      const type = ["Stock In", "Stock Out", "Corrections"][index % 3]
      movements.push({ date, product: products[(index + 3) % 5], source: "Stock Adjustments", type, quantity: type === "Stock Out" ? -3 : type === "Stock In" ? 6 : index % 4 ? -2 : 2 })
    }
    if (index % 7 === 0) {
      const missing = 1 + index % 4
      const excess = index % 3
      audits.push({ date, expected: 100, scanned: 100 - missing + excess, missing, excess, completed: true })
      movements.push({ date, product: products[index % 5], source: "Stock Audits", type: "Audit", quantity: -missing })
      if (excess) movements.push({ date, product: products[(index + 1) % 5], source: "Stock Audits", type: "Audit", quantity: excess })
    }
  }
  audits.push({ date: today, expected: 80, scanned: 20, missing: 0, excess: 0, completed: false })
  return { movements, audits }
}

export function buildReport(data: Data, today: string, period: Period, customFrom: string, customTo: string) {
  const resolvedRange = resolveDateRangePreset(period, today, customFrom, customTo)
  const from = resolvedRange?.startDate ?? `${today.slice(0, 4)}-01-01`
  const to = resolvedRange?.endDate ?? today
  const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00`).getTime()) && dateKey(new Date(`${value}T00:00:00`)) === value
  const validRange = validDate(from) && validDate(to) && from <= to && to <= today
  const inPeriod = (row: { date: string }) => validRange && row.date >= from && row.date <= to
  const movements = data.movements.filter(inPeriod)
  const stockIn = movements.reduce((sum, row) => sum + Math.max(row.quantity, 0), 0)
  const stockOut = movements.reduce((sum, row) => sum + Math.max(-row.quantity, 0), 0)
  const adjusted = movements.filter((row) => row.source === "Stock Adjustments")
  const breakdown = sources.map((label) => {
    const quantity = movements.filter((row) => row.source === label).reduce((sum, row) => sum + Math.abs(row.quantity), 0)
    return { label, quantity, percentage: stockIn + stockOut ? quantity / (stockIn + stockOut) * 100 : 0 }
  })
  const adjustmentBreakdown = ["Stock In", "Stock Out", "Corrections"].map((label) => {
    const rows = adjusted.filter((row) => row.type === label)
    return { label, count: rows.length, quantity: rows.reduce((sum, row) => sum + Math.abs(row.quantity), 0) }
  })
  const completed = data.audits.filter((row) => inPeriod(row) && row.completed)
  const totals = completed.reduce((sum, row) => ({ expected: sum.expected + row.expected, scanned: sum.scanned + row.scanned, missing: sum.missing + row.missing, excess: sum.excess + row.excess }), { expected: 0, scanned: 0, missing: 0, excess: 0 })
  const audit = { ...totals, completed: completed.length, matchRate: totals.expected ? (totals.expected - totals.missing) / totals.expected * 100 : null }
  const topProducts = Array.from(new Set(movements.map((row) => row.product))).map((product) => {
    const rows = movements.filter((row) => row.product === product)
    return { product, stockIn: rows.reduce((sum, row) => sum + Math.max(row.quantity, 0), 0), stockOut: rows.reduce((sum, row) => sum + Math.max(-row.quantity, 0), 0) }
  }).sort((a, b) => b.stockIn + b.stockOut - a.stockIn - a.stockOut || a.product.localeCompare(b.product)).slice(0, 5)
  const buckets = new Map<string, { date: string; stockIn: number; stockOut: number }>()
  const monthly = validRange && (new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / 86400000 > 62
  if (validRange) {
    const date = new Date(`${from}T00:00:00`)
    if (monthly) date.setDate(1)
    const end = new Date(`${to}T00:00:00`)
    while (date <= end) {
      const key = dateKey(date).slice(0, monthly ? 7 : 10)
      buckets.set(key, { date: key, stockIn: 0, stockOut: 0 })
      if (monthly) date.setMonth(date.getMonth() + 1)
      else date.setDate(date.getDate() + 1)
    }
  }
  movements.forEach((row) => {
    const bucket = buckets.get(row.date.slice(0, monthly ? 7 : 10))!
    bucket.stockIn += Math.max(row.quantity, 0)
    bucket.stockOut += Math.max(-row.quantity, 0)
  })
  return { from, to, validRange, stockIn, stockOut, adjustments: adjusted.length, audit, trend: Array.from(buckets.values()), breakdown, adjustmentBreakdown, topProducts }
}
