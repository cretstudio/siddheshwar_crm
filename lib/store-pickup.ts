type StorePickupSource = {
  fulfillmentMethod?: string | null
  orderStatus?: string | null
  deliveryStatus?: string | null
}

const normalize = (value?: string | null) => String(value || "").trim().toUpperCase()

export function isStorePickup(source: StorePickupSource) {
  return normalize(source.fulfillmentMethod) === "STORE_PICKUP"
}

type CompleteStorePickupOptions<T> = {
  requiresAcceptance: boolean
  acceptOrder: () => Promise<unknown>
  createFulfillment: () => Promise<T>
}

export async function completeStorePickupFulfillment<T>({
  requiresAcceptance,
  acceptOrder,
  createFulfillment,
}: CompleteStorePickupOptions<T>): Promise<T> {
  if (requiresAcceptance) await acceptOrder()
  return createFulfillment()
}
