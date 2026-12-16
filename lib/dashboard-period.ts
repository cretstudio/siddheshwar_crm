export type DateOnlyRange = { startDate: string; endDate: string }

export type PaymentBreakdownInput = {
  method?: string
  revenue?: number
  percentage?: number
  orders?: number
}

export type PaymentChannelBreakdownInput = {
  online?: PaymentChannelInput
  offline?: PaymentChannelInput
}

export type PaymentChannelInput = {
  revenue?: number
  orders?: number
  methods?: Array<{ method?: string; revenue?: number }>
}

const DAY_MS = 86_400_000

function parseDateOnly(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const [, year, month, day] = match
  const parsed = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  return parsed.getUTCFullYear() === Number(year)
    && parsed.getUTCMonth() === Number(month) - 1
    && parsed.getUTCDate() === Number(day)
    ? parsed
    : null
}

function formatDateOnly(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`
}

export function getPreviousEquivalentRange(range: DateOnlyRange): DateOnlyRange | null {
  const start = parseDateOnly(range.startDate)
  const end = parseDateOnly(range.endDate)
  if (!start || !end || start > end) return null

  const inclusiveDays = Math.round((end.getTime() - start.getTime()) / DAY_MS) + 1
  const previousEnd = new Date(start)
  previousEnd.setUTCDate(previousEnd.getUTCDate() - 1)
  const previousStart = new Date(previousEnd)
  previousStart.setUTCDate(previousStart.getUTCDate() - inclusiveDays + 1)
  return { startDate: formatDateOnly(previousStart), endDate: formatDateOnly(previousEnd) }
}

export function calculatePercentageChange(current: number | null | undefined, previous: number | null | undefined) {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) return null
  return ((Number(current) - Number(previous)) / Math.abs(Number(previous))) * 100
}

export function reconcilePaymentBreakdown(rows: PaymentBreakdownInput[], expectedRevenue: number | null | undefined) {
  const normalized = rows.map((row) => ({
    method: row.method || "UNKNOWN",
    revenue: Number.isFinite(Number(row.revenue)) ? Number(row.revenue) : 0,
    orders: Number.isFinite(Number(row.orders)) ? Number(row.orders) : 0,
    percentage: 0,
  }))
  const revenue = normalized.reduce((sum, row) => sum + row.revenue, 0)
  const orders = normalized.reduce((sum, row) => sum + row.orders, 0)
  const reconciledRows = normalized.map((row) => ({
    ...row,
    percentage: revenue > 0 ? (row.revenue / revenue) * 100 : 0,
  }))
  const expected = Number(expectedRevenue)
  const tolerance = Math.max(0.01, Math.abs(expected) * 0.0001)

  return {
    rows: reconciledRows,
    revenue,
    orders,
    reconciles: Number.isFinite(expected) && Math.abs(revenue - expected) <= tolerance,
  }
}

function normalizePaymentChannel(channel: PaymentChannelInput | undefined) {
  const revenue = Number.isFinite(Number(channel?.revenue)) ? Number(channel?.revenue) : null
  const orders = Number.isFinite(Number(channel?.orders)) ? Number(channel?.orders) : null
  const methods = (channel?.methods || [])
    .filter((row) => row.method && Number.isFinite(Number(row.revenue)))
    .map((row) => ({ method: row.method || "UNKNOWN", revenue: Number(row.revenue), percentage: 0 }))
  const methodRevenue = methods.reduce((sum, row) => sum + row.revenue, 0)
  const normalizedMethods = methods.map((row) => ({
    ...row,
    percentage: methodRevenue > 0 ? (row.revenue / methodRevenue) * 100 : 0,
  }))
  const tolerance = revenue === null ? 0.01 : Math.max(0.01, Math.abs(revenue) * 0.0001)

  return {
    revenue,
    orders,
    methods: normalizedMethods,
    methodRevenue,
    reconciles: revenue !== null && Math.abs(methodRevenue - revenue) <= tolerance,
  }
}

export function normalizePaymentChannelBreakdown(
  breakdown: PaymentChannelBreakdownInput | null | undefined,
  expectedRevenue: number | null | undefined,
) {
  const online = normalizePaymentChannel(breakdown?.online)
  const offline = normalizePaymentChannel(breakdown?.offline)
  const channelRevenue = (online.revenue ?? 0) + (offline.revenue ?? 0)
  const expected = Number(expectedRevenue)
  const tolerance = Math.max(0.01, Math.abs(expected) * 0.0001)

  return {
    online,
    offline,
    revenue: channelRevenue,
    reconciles: online.reconciles
      && offline.reconciles
      && Number.isFinite(expected)
      && Math.abs(channelRevenue - expected) <= tolerance,
  }
}
