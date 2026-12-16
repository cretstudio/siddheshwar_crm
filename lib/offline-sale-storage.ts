type StorageLike = Pick<Storage, "getItem" | "setItem">

type OfflineSaleCacheOrder = {
  id: string
  createdAt: string
  customer: { name: string; mobileNumber: string; email?: string }
  total: number
  backendOrder?: unknown
  [key: string]: unknown
}

export const MAX_CACHED_OFFLINE_ORDERS = 50
const MAX_CACHED_CUSTOMER_HISTORY = 100
const MAX_CACHED_CREATED_CUSTOMERS = 100

const readArray = (storage: StorageLike, key: string): unknown[] => {
  try {
    const value = JSON.parse(storage.getItem(key) || "[]")
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

const compactOrder = (order: OfflineSaleCacheOrder) => {
  const { backendOrder: _backendOrder, ...cachedOrder } = order
  return cachedOrder
}

export const persistOfflineSale = (
  storage: StorageLike,
  order: OfflineSaleCacheOrder,
  customerFound: boolean,
): boolean => {
  try {
    const savedOrders = readArray(storage, "ln-created-orders") as OfflineSaleCacheOrder[]
    const cachedOrders = [order, ...savedOrders]
      .slice(0, MAX_CACHED_OFFLINE_ORDERS)
      .map(compactOrder)
    storage.setItem("ln-created-orders", JSON.stringify(cachedOrders))

    const history = readArray(storage, "ln-customer-history")
    storage.setItem(
      "ln-customer-history",
      JSON.stringify([
        { customer: order.customer, orderId: order.id, amount: order.total, date: order.createdAt },
        ...history,
      ].slice(0, MAX_CACHED_CUSTOMER_HISTORY)),
    )

    if (order.customer.mobileNumber !== "0000000000" && !customerFound) {
      const createdCustomers = readArray(storage, "ln-created-customers")
      storage.setItem(
        "ln-created-customers",
        JSON.stringify([
          {
            id: `customer-${Date.now()}`,
            name: order.customer.name,
            mobile: order.customer.mobileNumber,
            email: order.customer.email || "",
            wallet: 0,
          },
          ...createdCustomers,
        ].slice(0, MAX_CACHED_CREATED_CUSTOMERS)),
      )
    }

    return true
  } catch {
    return false
  }
}
