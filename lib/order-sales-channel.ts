export type OrderSalesChannel = "online" | "offline"

export function normalizeOrderSalesChannel(
  value?: string | null,
): OrderSalesChannel | null {
  const normalized = String(value || "").trim().toLowerCase()
  return normalized === "online" || normalized === "offline"
    ? normalized
    : null
}

export function filterOrdersBySalesChannel<
  T extends { salesChannels?: string | null },
>(orders: T[], channel: "ALL" | OrderSalesChannel): T[] {
  if (channel === "ALL") return orders
  return orders.filter(
    (order) => normalizeOrderSalesChannel(order.salesChannels) === channel,
  )
}

export function paginateOrdersBySalesChannel<
  T extends { salesChannels?: string | null },
>(
  orders: T[],
  channel: "ALL" | OrderSalesChannel,
  page: number,
  pageSize: number,
) {
  const filtered = filterOrdersBySalesChannel(orders, channel)
  const safePageSize = Math.max(1, pageSize)
  const safePage = Math.max(1, page)
  const start = (safePage - 1) * safePageSize

  return {
    items: filtered.slice(start, start + safePageSize),
    total: filtered.length,
    pages: Math.max(1, Math.ceil(filtered.length / safePageSize)),
  }
}
