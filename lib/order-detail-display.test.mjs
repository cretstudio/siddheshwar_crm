import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import {
  formatShippingAddress,
  getGiftWrapDetails,
  getOrderItemImageUrl,
  getOrderItemDisplayDetails,
  getShipmentDisplayDetails,
  getTotalCollected,
  getUnrecordedWalletAmount,
  hasOrderGiftWrap,
  matchReceivedTransactionsToPayments,
  shouldShowBillingType,
  shouldShowDeliveryStatus,
  shouldShowOrderLifecycleStatuses,
} from "./order-detail-display.ts"

test("uses the order snapshot before live product data", () => {
  assert.deepEqual(
    getOrderItemDisplayDetails({
      productSnapshot: {
        productName: "Snapshot product",
        productVariantSKU: "SNAP-SKU",
        productVariantName: "Size",
        productVariantValue: "Large",
        unit: "PIECES",
        unitType: "COUNT",
        costPrice: 10,
        sellingPrice: 20,
        compareAtPrice: 30,
      },
      productVariant: {
        sku: "LIVE-SKU",
        weight: "500",
        length: "12",
        width: "7",
        height: "2",
        product: { name: "Live product", HSN: "710110" },
      },
    }),
    {
      productName: "Snapshot product",
      sku: "SNAP-SKU",
      variant: "Size · Large",
      hsn: "710110",
      unit: "PIECES (COUNT)",
      weight: "500",
      dimensions: "L 12 × W 7 × H 2",
      costPrice: 10,
      sellingPrice: 20,
      compareAtPrice: 30,
    }
  )
})

test("returns every gift-wrap record and ignores the legacy field when records exist", () => {
  assert.deepEqual(
    getGiftWrapDetails({
      giftMessage: "legacy",
      giftWrapCharge: "100",
      giftWraps: [
        { id: "one", giftMessage: " hi ", charge: "50" },
        { id: "two", giftMessage: "another one", charge: "50" },
      ],
    }),
    [
      { id: "one", message: "hi", charge: "50" },
      { id: "two", message: "another one", charge: "50" },
    ]
  )
})

test("supports the legacy flat gift message as a fallback", () => {
  assert.deepEqual(getGiftWrapDetails({ giftMessage: " legacy message ", giftWrapCharge: 75 }), [
    { id: "legacy", message: "legacy message", charge: 75 },
  ])
})

test("formats structured and legacy shipping addresses", () => {
  assert.equal(
    formatShippingAddress({
      addressLine1: "Line 1",
      addressLine2: "Line 2",
      landmark: "Landmark",
      city: "Hyderabad",
      state: "Telangana",
      postalCode: "500001",
      country: "India",
    }),
    "Line 1, Line 2, Landmark, Hyderabad, Telangana 500001, India"
  )
  assert.equal(formatShippingAddress({ address: "Legacy address" }), "Legacy address")
  assert.equal(formatShippingAddress(null), "")
})

test("shows delivery status from delivery data even without a sales channel", () => {
  assert.equal(shouldShowDeliveryStatus({ deliveryStatus: "SHIPPED", salesChannels: null, shipments: [] }), true)
  assert.equal(shouldShowDeliveryStatus({ deliveryStatus: null, salesChannels: null, shipments: [{}] }), true)
  assert.equal(shouldShowDeliveryStatus({ deliveryStatus: null, salesChannels: null, shipments: [] }), false)
})

test("maps the shipment fields returned by the current API", () => {
  assert.deepEqual(
    getShipmentDisplayDetails({
      provider: "STORE",
      status: "SHIPPED",
      rawStatus: "Store-managed delivery",
      statusUpdatedAt: "2026-10-08T17:44:41.975Z",
      paymentMode: "Prepaid",
      totalAmount: 5150,
    }),
    {
      provider: "STORE",
      status: "SHIPPED",
      rawStatus: "Store-managed delivery",
      statusUpdatedAt: "2026-10-08T17:44:41.975Z",
      paymentMode: "Prepaid",
      totalAmount: 5150,
      awbNumber: "",
      trackingUrl: "",
    }
  )
})

test("uses walletAmount only when a wallet payment record is absent", () => {
  assert.equal(getUnrecordedWalletAmount([], 5150), 5150)
  assert.equal(getUnrecordedWalletAmount([{ paymentMethod: "WALLET", amount: 5150 }], 5150), 0)
})

test("only collected attempts contribute to the payment total", () => {
  const unpaidAttempts = [
    { amount: 14240, status: "failed" },
    { amount: 14240, status: "pending" },
    { amount: 14240, status: "paymentAuthorized" },
    { amount: 14240 },
  ]

  assert.equal(getTotalCollected(unpaidAttempts, 0), 0)
  assert.equal(getTotalCollected([...unpaidAttempts, { amount: "14240", status: "paid" }], 0), 14240)
  assert.equal(getTotalCollected([
    { amount: 800, status: "paymentCaptured" },
    { amount: 200, status: "partiallyRefunded" },
  ], 50), 1050)
})

test("falls back to live product details and safe labels when snapshot values are absent", () => {
  assert.deepEqual(
    getOrderItemDisplayDetails({
      price: "80",
      productVariant: {
        name: "Color",
        value: "Red",
        sku: "LIVE-SKU",
        unitType: "COUNT",
        costPrice: "50",
        weight: 0,
        width: 4,
        product: { name: "Live product", hsn: "1234" },
      },
    }),
    {
      productName: "Live product",
      sku: "LIVE-SKU",
      variant: "Color · Red",
      hsn: "1234",
      unit: "COUNT",
      weight: "0",
      dimensions: "W 4",
      costPrice: "50",
      sellingPrice: "80",
      compareAtPrice: undefined,
    }
  )

  assert.deepEqual(getOrderItemDisplayDetails({}), {
    productName: "Product",
    sku: "N/A",
    variant: "N/A",
    hsn: "N/A",
    unit: "N/A",
    weight: "N/A",
    dimensions: "N/A",
    costPrice: undefined,
    sellingPrice: undefined,
    compareAtPrice: undefined,
  })
})

test("handles empty and partially populated gift-wrap records", () => {
  assert.deepEqual(getGiftWrapDetails({ giftWraps: [{ giftMessage: null }] }), [
    { id: "gift-1", message: "", charge: undefined },
  ])
  assert.deepEqual(getGiftWrapDetails({ giftMessage: "   " }), [])
})

test("covers each delivery signal and normalizes optional shipment values", () => {
  assert.equal(shouldShowDeliveryStatus({ salesChannels: "online" }), true)
  assert.equal(shouldShowDeliveryStatus({ is2HoursDelivery: true }), true)
  assert.deepEqual(getShipmentDisplayDetails({ awbNumber: 123, trackingUrl: null }), {
    provider: "",
    status: "",
    rawStatus: "",
    statusUpdatedAt: "",
    paymentMode: "",
    totalAmount: undefined,
    awbNumber: "123",
    trackingUrl: "",
  })
})

test("handles partial addresses and wallet paymentType fallback", () => {
  assert.equal(formatShippingAddress({ state: "Telangana" }), "Telangana")
  assert.equal(formatShippingAddress({}), "")
  assert.equal(getUnrecordedWalletAmount([{ paymentType: "paytm_wallet" }], "250"), 0)
  assert.equal(getUnrecordedWalletAmount([], "not-a-number"), 0)
})

test("hides billing type only for online sales channels", () => {
  assert.equal(shouldShowBillingType("ONLINE"), false)
  assert.equal(shouldShowBillingType(" online "), false)
  assert.equal(shouldShowBillingType("POS"), true)
  assert.equal(shouldShowBillingType(null), true)
})

test("hides order and delivery status summaries for offline orders", () => {
  assert.equal(shouldShowOrderLifecycleStatuses("offline"), false)
  assert.equal(shouldShowOrderLifecycleStatuses(" offline "), false)
  assert.equal(shouldShowOrderLifecycleStatuses("POS"), false)
  assert.equal(shouldShowOrderLifecycleStatuses("POS_BILLING"), false)
  assert.equal(shouldShowOrderLifecycleStatuses("online"), true)
  assert.equal(shouldShowOrderLifecycleStatuses(null), true)

  const pageSource = readFileSync(
    new URL("../app/(app)/orders/[id]/page.tsx", import.meta.url),
    "utf8",
  )

  assert.match(
    pageSource,
    /\{showOrderLifecycleStatuses \? \(\s*<SummaryStat\s+label="Order Status"/,
  )
  assert.match(
    pageSource,
    /\{showOrderLifecycleStatuses && showDeliveryStatus \? \(\s*<SummaryStat\s+label="Delivery Status"/,
  )
})

test("order information places sales channel above conditional billing type", () => {
  const pageSource = readFileSync(
    new URL("../app/(app)/orders/[id]/page.tsx", import.meta.url),
    "utf8",
  )
  const orderInfoSource = pageSource.slice(pageSource.indexOf("function OrderInfoCard"))
  const salesChannelPosition = orderInfoSource.indexOf('label="Sales Channel"')
  const billingTypePosition = orderInfoSource.indexOf('label="Billing Type"')

  assert.ok(salesChannelPosition >= 0)
  assert.ok(billingTypePosition > salesChannelPosition)
  assert.match(orderInfoSource, /shouldShowBillingType\(order\.salesChannels\)/)
})

test("order detail heading shows only the order number without status tags", () => {
  const pageSource = readFileSync(
    new URL("../app/(app)/orders/[id]/page.tsx", import.meta.url),
    "utf8",
  )
  const headingStart = pageSource.indexOf('<div className="flex flex-wrap items-center gap-2">')
  const headingEnd = pageSource.indexOf("</div>", headingStart)
  const headingSource = pageSource.slice(headingStart, headingEnd)

  assert.ok(headingStart >= 0)
  assert.match(headingSource, /<h1/)
  assert.doesNotMatch(headingSource, /<StatusBadge/)
  assert.match(headingSource, /2-Hour Delivery/)
  assert.match(headingSource, /Gift Wrap/)
})

test("order detail nests received account details inside payments without duplicating the payment card", () => {
  const pageSource = readFileSync(
    new URL("../app/(app)/orders/[id]/page.tsx", import.meta.url),
    "utf8",
  )
  const paymentsSource = pageSource.slice(
    pageSource.indexOf("function PaymentsCard"),
    pageSource.indexOf("function NoteCard"),
  )

  assert.match(pageSource, /bankAccountTransactions\?: BankAccountTransaction\[\]/)
  assert.match(pageSource, /<PaymentsCard[\s\S]*?bankAccountTransactions=\{bankAccountTransactions\}/)
  assert.doesNotMatch(pageSource, /function ReceivedAccountsCard/)
  assert.match(paymentsSource, /const receivedTransactionsByPayment = matchReceivedTransactionsToPayments\(payments, receivedTransactions\)/)
  assert.match(paymentsSource, /payments\.map\(\(payment, paymentIndex\)/)
  assert.match(paymentsSource, /const receivedTransaction = receivedTransactionsByPayment\[paymentIndex\]/)
  assert.match(paymentsSource, /rounded-md border border-slate-200 bg-slate-50/)
  assert.match(paymentsSource, /Received : \{receivedAccount\?\.handlerName/)
  assert.match(paymentsSource, /\(••••\{receivedAccountLastFour\}\)/)
  assert.doesNotMatch(paymentsSource, /Received in/)
  assert.doesNotMatch(paymentsSource, /receivedTransactions\.map/)
})

test("order detail presents a sequential financial story", () => {
  const pageSource = readFileSync(
    new URL("../app/(app)/orders/[id]/page.tsx", import.meta.url),
    "utf8",
  )
  const storyStart = pageSource.indexOf('<div className="min-w-0 space-y-5">')
  const storyEnd = pageSource.indexOf("{order.salesNote", storyStart)
  const storySource = pageSource.slice(storyStart, storyEnd)
  const overviewPosition = storySource.indexOf("<FinancialOverview")
  const productsPosition = storySource.indexOf("<ItemsCard")
  const billingPosition = storySource.indexOf("<BillingSummaryCard")
  const paymentsPosition = storySource.indexOf("<PaymentsCard")

  assert.ok(storyStart >= 0)
  assert.ok(overviewPosition >= 0)
  assert.ok(productsPosition > overviewPosition)
  assert.ok(billingPosition > productsPosition)
  assert.ok(paymentsPosition > billingPosition)
  assert.equal(pageSource.match(/<BillingSummaryCard/g)?.length, 1)
  assert.match(storySource, /<FinancialOverview[\s\S]*?payments=\{payments\}/)
  assert.match(storySource, /<PaymentsCard[\s\S]*?grandTotal=\{order\.grandTotal\}[\s\S]*?paymentStatus=\{order\.paymentStatus\}/)
  assert.doesNotMatch(pageSource, /<SummaryStat\s+label="Grand Total"/)
  assert.doesNotMatch(pageSource, /<SummaryStat\s+label="Payment Status"/)

  const overviewSource = pageSource.slice(
    pageSource.indexOf("function FinancialOverview"),
    pageSource.indexOf("function ItemsCard"),
  )
  assert.match(overviewSource, /return \(\s*<section[\s\S]*?<Card>[\s\S]*?<\/Card>[\s\S]*?<Card>[\s\S]*?<\/Card>[\s\S]*?<\/section>/)
  assert.equal(overviewSource.match(/<Card>/g)?.length, 2)
  assert.match(overviewSource, /Amount paid/)
  assert.match(overviewSource, /Payment methods/)
  assert.match(overviewSource, /getTotalCollected\(payments, unrecordedWalletAmount\)/)

  const paymentsSource = pageSource.slice(
    pageSource.indexOf("function PaymentsCard"),
    pageSource.indexOf("function NoteCard"),
  )
  assert.match(paymentsSource, /Fully paid/)
  assert.match(paymentsSource, /getTotalCollected\(payments, unrecordedWalletAmount\)/)
  assert.match(paymentsSource, /Total collected/)
  assert.match(paymentsSource, /Balance due/)
  assert.doesNotMatch(paymentsSource, /\{paymentCount \? \([\s\S]*?<Badge variant="outline"/)
})

test("order detail shows the creator and update timestamp without separate identity rows", () => {
  const pageSource = readFileSync(
    new URL("../app/(app)/orders/[id]/page.tsx", import.meta.url),
    "utf8",
  )

  assert.match(pageSource, /createdBy\?: OrderActor/)
  assert.match(pageSource, /createdById\?: string \| null/)
  assert.match(pageSource, /<Detail label="Created By" value=\{createdByName\} \/>/)
  assert.doesNotMatch(pageSource, /<Detail label="Created By ID"/)
  assert.match(pageSource, /<Detail label="Updated At" value=\{formatDateTime\(order\.updatedAt\)\} \/>/)
  assert.doesNotMatch(pageSource, /<Detail label="Updated By(?: ID)?"/)
})

test("matches split-payment received accounts by amount and consumes duplicates once", () => {
  const transactions = [
    { id: "upi-account", amount: "1500" },
    { id: "card-account", amount: 1701 },
    { id: "duplicate-account-a", amount: 500 },
    { id: "duplicate-account-b", amount: "500" },
  ]

  const matches = matchReceivedTransactionsToPayments(
    [
      { amount: 1701, status: "failed" },
      { amount: "1701", status: "paid" },
      { amount: 1500, status: "paymentCaptured" },
      { amount: 500, status: "paid" },
      { amount: "500", status: "paid" },
      { amount: 999, status: "paid" },
    ],
    transactions,
  )

  assert.deepEqual(matches.map((transaction) => transaction?.id || null), [
    null,
    "card-account",
    "upi-account",
    "duplicate-account-a",
    "duplicate-account-b",
    null,
  ])
})

test("detects gift wrap from item flags or gift-wrap records", () => {
  assert.equal(hasOrderGiftWrap([]), false)
  assert.equal(hasOrderGiftWrap([{ giftWrap: false, giftWraps: [] }]), false)
  assert.equal(hasOrderGiftWrap([{ giftWrap: true }]), true)
  assert.equal(hasOrderGiftWrap([{ giftWraps: [{}] }]), true)
})

test("finds the first available order item product image", () => {
  assert.equal(
    getOrderItemImageUrl({ variantImage: "resolved-variant.jpg", productImage: "resolved-product.jpg" }),
    "resolved-variant.jpg",
  )
  assert.equal(getOrderItemImageUrl({ productImage: "resolved-product.jpg" }), "resolved-product.jpg")
  assert.equal(getOrderItemImageUrl({ productSnapshot: { imageUrl: "snapshot.jpg" } }), "snapshot.jpg")
  assert.equal(
    getOrderItemImageUrl({ productVariant: { imageUrls: ["variant.jpg"] } }),
    "variant.jpg",
  )
  assert.equal(
    getOrderItemImageUrl({ productVariant: { product: { images: [{ imageUrl: "product.jpg" }] } } }),
    "product.jpg",
  )
  assert.equal(getOrderItemImageUrl({}), "")
})

test("order items move extended product details into an eye-view dialog", () => {
  const pageSource = readFileSync(
    new URL("../app/(app)/orders/[id]/page.tsx", import.meta.url),
    "utf8",
  )
  const itemsStart = pageSource.indexOf("function ItemsCard")
  const itemsEnd = pageSource.indexOf("function PaymentsCard", itemsStart)
  const itemsSource = pageSource.slice(itemsStart, itemsEnd)
  const tableSource = pageSource.slice(
    itemsStart,
    pageSource.indexOf("function ProductDetailRow", itemsStart),
  )
  const dialogSource = pageSource.slice(
    pageSource.indexOf("function ProductDetailsDialog", itemsStart),
    itemsEnd,
  )

  assert.match(itemsSource, /aria-label=\{`View details for \$\{display\.productName\}`\}/)
  assert.match(itemsSource, /<Eye className=/)
  assert.doesNotMatch(itemsSource, /totalUnits/)
  assert.doesNotMatch(itemsSource, /\{items\.length\} \{items\.length === 1 \? "item" : "items"\}/)
  assert.match(tableSource, /<p className="font-medium">\{display\.productName\}<\/p>[\s\S]*?<Button[\s\S]*?<Eye className=/)
  assert.match(itemsSource, /<ProductDetailsDialog/)
  assert.match(itemsSource, /selectedItem/)
  assert.doesNotMatch(tableSource, /display\.(sku|variant|hsn|unit|weight|dimensions)/)
  assert.doesNotMatch(tableSource, /<TableHead>Barcode<\/TableHead>/)
  assert.match(tableSource, /Barcode: \{barcodes\}/)
  assert.match(tableSource, /<TableHead>Product<\/TableHead>/)
  assert.match(tableSource, /<TableHead className="text-right">Qty<\/TableHead>/)
  assert.match(tableSource, /<TableHead className="text-right">Unit price<\/TableHead>/)
  assert.match(tableSource, /<TableHead className="[^"]*text-right">Item total<\/TableHead>/)
  assert.doesNotMatch(dialogSource, /label="Barcode"/)
  assert.match(itemsSource, /<img src=\{imageUrl\}/)
  assert.match(itemsSource, /label="GST"/)
  assert.match(itemsSource, /label="HSN"/)
  assert.match(itemsSource, /label="Dimensions"/)
})
