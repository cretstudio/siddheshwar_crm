export type OrdersQueryInput = {
  page?: number
  itemPerPage?: number
  search?: string
  paymentStatus?: string
  orderStatus?: string
  deliveryStatus?: string
  is2HoursDelivery?: boolean
  salesChannel?: "online" | "offline"
  datePreset?: string
  startDate?: string
  endDate?: string
  archiveMode?: boolean
}

export function toOrdersApiDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return ""
  return `${match[3]}-${match[2]}-${match[1]}`
}

export function ordersQueryParams(input: OrdersQueryInput) {
  const params = new URLSearchParams()
  if (input.page !== undefined) params.set("page", String(input.page))
  if (input.itemPerPage !== undefined) params.set("itemPerPage", String(input.itemPerPage))
  if (input.archiveMode) params.set("sortBy", "deletedAt")
  if (input.search?.trim()) params.set("search", input.search.trim())
  if (input.paymentStatus) params.set("paymentStatus", input.paymentStatus)
  if (input.orderStatus) params.set("orderStatus", input.orderStatus)
  if (input.deliveryStatus) params.set("deliveryStatus", input.deliveryStatus)
  if (input.salesChannel) params.set("salesChannel", input.salesChannel)
  if (typeof input.is2HoursDelivery === "boolean") {
    params.set("is2HoursDelivery", String(input.is2HoursDelivery))
  }
  if (input.datePreset && input.datePreset !== "allTime") {
    if (input.datePreset === "customRange" || input.datePreset === "singleDay") {
      if (input.startDate && input.endDate) {
        params.set("filter", "customRange")
        params.set("startDate", toOrdersApiDate(input.startDate))
        params.set("endDate", toOrdersApiDate(input.endDate))
      }
    } else {
      params.set("filter", input.datePreset)
    }
  }
  return params
}

export type OrdersPageResult<T> = {
  items: T[]
  pages?: number | null
  total?: number | null
}

export async function fetchAllMatchingOrders<T>(
  loadPage: (page: number, pageSize: number) => Promise<OrdersPageResult<T>>,
  pageSize = 100,
) {
  const all: T[] = []
  let page = 1
  let expectedPages: number | null = null

  while (true) {
    const result = await loadPage(page, pageSize)
    all.push(...result.items)

    if (expectedPages === null) {
      const reportedPages = Number(result.pages)
      const reportedTotal = Number(result.total)
      if (Number.isFinite(reportedPages) && reportedPages > 0) {
        expectedPages = Math.ceil(reportedPages)
      } else if (Number.isFinite(reportedTotal) && reportedTotal >= 0) {
        expectedPages = Math.max(1, Math.ceil(reportedTotal / pageSize))
      }
    }

    if (expectedPages !== null) {
      if (page >= expectedPages) break
    } else if (result.items.length < pageSize) {
      break
    }
    page += 1
  }
  return all
}

const CSV_HEADERS = [
  "Order Number", "Order Date", "Order Time", "Sales Channel",
  "Customer Name", "Mobile Number", "Email", "Shipping Address", "City",
  "State", "Postal Code", "Product Name", "Variant Name", "SKU", "Quantity",
  "Unit Price", "Line Total", "Gift Wrap", "Payment Methods",
  "Payment References", "Payment Status", "Order Status", "Delivery Status",
  "Fulfillment Method", "Two-Hour Delivery", "Coupon Code", "Subtotal",
  "Discount Amount", "Coupon Discount", "Tax Amount", "Delivery Amount",
  "Gift Wrap Amount", "Wallet Amount", "Grand Total", "Sales Representative",
  "Sales Note", "Staff Note", "Tracking Number", "Created At",
] as const

const value = (input: unknown) => input === undefined || input === null ? "" : String(input)
const number = (input: unknown) => {
  const parsed = Number(input)
  return Number.isFinite(parsed) ? parsed : 0
}
const yesNo = (input: unknown) => input === true || input === "true" ? "Yes" : "No"
const csvCell = (input: unknown) => {
  const raw = value(input)
  // Spreadsheet apps execute cells beginning with these characters as formulae.
  // Prefix user/API text so opening the export cannot run injected CSV formulae.
  const text = /^[=+@]/.test(raw) || /^-\D/.test(raw) ? `'${raw}` : raw
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}
const firstPresent = (...inputs: unknown[]) => inputs.find((input) => value(input).trim())

function paymentDetails(order: any) {
  const payments = Array.isArray(order?.payments) ? order.payments : []
  const methods = payments.map((payment: any) => {
    const method = firstPresent(payment?.paymentMethod, payment?.paymentType)
    if (!method) return ""
    const amount = value(payment?.amount)
    return `${value(method).toUpperCase()}${amount ? `: ${amount}` : ""}`
  }).filter(Boolean)
  const references = payments.map((payment: any) => firstPresent(
    payment?.transactionId,
    payment?.reference,
    payment?.paymentReference,
    payment?.razorpayPaymentId,
  )).filter(Boolean).map(value)
  return {
    methods: methods.join(" | ") || value(firstPresent(order?.paymentType, order?.paymentMethod)),
    references: references.join(" | ") || value(firstPresent(order?.transactionId, order?.paymentReference)),
  }
}

function trackingNumber(order: any) {
  const shipments = Array.isArray(order?.shipments) ? order.shipments : []
  return shipments.map((shipment: any) => firstPresent(
    shipment?.trackingNumber,
    shipment?.awbNumber,
    shipment?.awb,
  )).filter(Boolean).map(value).join(" | ")
}

function orderRows(order: any) {
  const address = order?.shippingAddress || {}
  const customer = order?.customer || {}
  const payments = paymentDetails(order)
  const createdAt = value(order?.createdAt)
  const created = createdAt ? new Date(createdAt) : null
  const validCreated = created && !Number.isNaN(created.getTime())
  const date = validCreated ? new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(created) : ""
  const time = validCreated ? new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: true,
  }).format(created) : ""
  const addressText = [address.address, address.addressLine1, address.addressLine2, address.landmark]
    .filter((part) => value(part).trim()).map(value).join(", ")
  const items = Array.isArray(order?.items) && order.items.length ? order.items : [null]
  const itemGiftWrapAmount = (Array.isArray(order?.items) ? order.items : [])
    .reduce((sum: number, orderItem: any) => sum + number(firstPresent(
      orderItem?.giftWrapCharge,
      orderItem?.giftWraps?.[0]?.charge,
    )), 0)

  return items.map((item: any) => {
    const snapshot = item?.productSnapshot || {}
    const variant = item?.productVariant || {}
    const quantity = item ? number(item.quantity) : ""
    const unitPrice = item ? number(firstPresent(item.price, snapshot.sellingPrice, variant.sellingPrice)) : ""
    const productName = firstPresent(snapshot.productName, variant.product?.name, variant.name)
    const variantParts = [
      firstPresent(snapshot.productVariantName, snapshot.variantName, variant.name),
      firstPresent(snapshot.productVariantValue, snapshot.variantValue, variant.value),
    ].filter((part, index, parts) => value(part).trim() && value(part) !== value(parts[index - 1]))
    const variantName = variantParts.map(value).join(" - ")
    const sku = firstPresent(snapshot.productVariantSKU, variant.sku)
    return [
      order?.orderNumber, date, time, firstPresent(order?.salesChannels, order?.salesChannel),
      firstPresent(customer.fullName, address.customerName, address.fullName),
      firstPresent(customer.phone, address.mobileNumber, address.phone), customer.email,
      addressText, address.city, address.state, firstPresent(address.postalCode, address.pincode),
      productName, variantName, sku, quantity, unitPrice,
      item ? number(quantity) * number(unitPrice) : "", yesNo(item?.giftWrap),
      payments.methods, payments.references, order?.paymentStatus, order?.orderStatus,
      firstPresent(order?.deliveryStatus, order?.shipments?.[0]?.status), order?.fulfillmentMethod, yesNo(order?.is2HoursDelivery),
      firstPresent(order?.couponCode, order?.coupon?.code), order?.subTotal,
      order?.discountAmount, firstPresent(order?.couponDiscountAmount, order?.couponDiscount),
      order?.taxAmount, order?.deliveryAmount,
      firstPresent(order?.giftWrapAmount, order?.giftAmount, itemGiftWrapAmount), order?.walletAmount,
      order?.grandTotal,
      firstPresent(order?.salesRepresentative?.fullName, order?.salesRepresentativeName, order?.employee?.fullName),
      order?.salesNote, order?.staffNote, trackingNumber(order), createdAt,
    ]
  })
}

export function buildOrdersCsv(orders: any[]) {
  return [CSV_HEADERS, ...orders.flatMap(orderRows)]
    .map((row) => row.map(csvCell).join(","))
    .join("\n")
}
