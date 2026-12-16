import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"

import {
  buildCreateFulfillmentPayload,
  getOrderFulfillmentState,
  isCashOnDelivery,
  needsOrderFulfillment,
} from "./order-fulfillment.ts"

const ordersPage = readFileSync(
  new URL("../app/(app)/orders/page.tsx", import.meta.url),
  "utf8",
)
const orderDetailPage = readFileSync(
  new URL("../app/(app)/orders/[id]/page.tsx", import.meta.url),
  "utf8",
)
const fulfillmentAssignmentFields = readFileSync(
  new URL("../components/orders/fulfillment-assignment-fields.tsx", import.meta.url),
  "utf8",
)
const dialogComponent = readFileSync(
  new URL("../components/ui/dialog.tsx", import.meta.url),
  "utf8",
)
const selfDeliveryPageUrl = new URL(
  "../app/(app)/self-delivery/page.tsx",
  import.meta.url,
)

test("only placed COD orders require an accept or reject decision", () => {
  assert.equal(isCashOnDelivery({ paymentType: "COD" }), true)
  assert.equal(isCashOnDelivery({ paymentMethods: ["wallet", "cod"] }), true)
  assert.equal(isCashOnDelivery({ paymentType: "ONLINE" }), false)

  assert.equal(
    getOrderFulfillmentState({ paymentType: "COD", orderStatus: "PLACED" })
      .requiresDecision,
    true,
  )
  assert.equal(
    getOrderFulfillmentState({ paymentType: "ONLINE", orderStatus: "PLACED" })
      .requiresDecision,
    false,
  )
})

test("confirmed orders can create fulfillment without a decision", () => {
  const state = getOrderFulfillmentState({
    paymentType: "ONLINE",
    paymentStatus: "PAID",
    orderStatus: "CONFIRMED",
    deliveryStatus: "NOT_CREATED",
  })

  assert.equal(state.canCreateFulfillment, true)
  assert.equal(state.requiresDecision, false)
  assert.equal(state.hasFulfillment, false)
})

test("COD placed orders enter fulfillment through the review decision", () => {
  const state = getOrderFulfillmentState({
    paymentType: "COD",
    paymentStatus: "PENDING",
    orderStatus: "PLACED",
    deliveryStatus: "NOT_CREATED",
  })

  assert.equal(state.canCreateFulfillment, true)
  assert.equal(state.requiresDecision, true)
})

test("processing or shipment data removes create and exposes the shipping label", () => {
  for (const source of [
    { orderStatus: "PROCESSING", deliveryStatus: "READY_TO_SHIP" },
    { orderStatus: "PLACED", shipments: [{ shipmentId: "shipment-1" }] },
  ]) {
    const state = getOrderFulfillmentState(source)
    assert.equal(state.hasFulfillment, true)
    assert.equal(state.canCreateFulfillment, false)
    assert.equal(state.canOpenShippingLabel, true)
  }
})

test("2-hour fulfillment is manual and never exposes a Delhivery label", () => {
  const ready = getOrderFulfillmentState({
    is2HoursDelivery: true,
    paymentType: "COD",
    orderStatus: "CONFIRMED",
    deliveryStatus: "NOT_CREATED",
  })
  assert.equal(ready.isManualDelivery, true)
  assert.equal(ready.requiresPackageDimensions, false)
  assert.equal(ready.canCreateFulfillment, true)

  const started = getOrderFulfillmentState({
    is2HoursDelivery: true,
    orderStatus: "PROCESSING",
    deliveryStatus: "OUT_FOR_DELIVERY",
  })
  assert.equal(started.hasFulfillment, true)
  assert.equal(started.canOpenShippingLabel, false)
})

test("store pickup uses one fulfillment action and bypasses Delhivery", () => {
  const confirmed = getOrderFulfillmentState({
    fulfillmentMethod: "STORE_PICKUP",
    paymentType: "ONLINE",
    orderStatus: "CONFIRMED",
    deliveryStatus: "NOT_CREATED",
  })
  const placedCod = getOrderFulfillmentState({
    fulfillmentMethod: "STORE_PICKUP",
    paymentType: "COD",
    orderStatus: "PLACED",
    deliveryStatus: "NOT_CREATED",
  })

  assert.equal(confirmed.isStorePickup, true)
  assert.equal(confirmed.canCreateFulfillment, true)
  assert.equal(confirmed.canOpenShippingLabel, false)
  assert.equal(placedCod.canCreateFulfillment, true)
  assert.equal(placedCod.requiresDecision, true)
})

test("fulfillment payload includes sales representative and lead sources for every delivery type", () => {
  assert.deepEqual(buildCreateFulfillmentPayload({
    width: 12,
    height: 8,
    weight: 450,
    salesRepresentativeId: "rep-1",
    leadSourceIds: ["source-1", "source-2", "source-1"],
  }), {
    width: 12,
    height: 8,
    weight: 450,
    salesRepresentativeId: "rep-1",
    leadSourceIds: ["source-1", "source-2"],
  })

  assert.deepEqual(buildCreateFulfillmentPayload({
    is2HoursDelivery: true,
    salesRepresentativeId: "rep-2",
    leadSourceIds: ["source-3"],
  }), {
    salesRepresentativeId: "rep-2",
    leadSourceIds: ["source-3"],
  })
})

test("store-pickup payload omits dimensions and includes COD collection account", () => {
  assert.deepEqual(buildCreateFulfillmentPayload({
    isStorePickup: true,
    width: 10,
    height: 10,
    salesRepresentativeId: "rep-1",
    leadSourceIds: ["source-1"],
    bankAccountId: "bank-1",
  }), {
    salesRepresentativeId: "rep-1",
    leadSourceIds: ["source-1"],
    bankAccountId: "bank-1",
  })
})

test("shared fulfillment fields load representatives, lead sources, and COD accounts", () => {
  assert.match(fulfillmentAssignmentFields, /sales-representatives/)
  assert.match(fulfillmentAssignmentFields, /<LeadSourcePicker/)
  assert.match(fulfillmentAssignmentFields, /COD Collection Account \*/)
  assert.match(fulfillmentAssignmentFields, /API_ROUTES\.bankAccounts\.base/)
})

test("COD collection accounts show handler name and masked last four digits", () => {
  assert.match(fulfillmentAssignmentFields, /function CodCollectionAccountLabel/)
  assert.match(fulfillmentAssignmentFields, /account\.handlerName\?\.trim\(\)/)
  assert.match(fulfillmentAssignmentFields, /account\.accountNumber\?\.slice\(-4\)/)
  assert.match(fulfillmentAssignmentFields, /\(••••\{accountSuffix\}\)/)
  assert.match(fulfillmentAssignmentFields, /inline-flex min-w-0 items-baseline gap-1\.5/)
  assert.doesNotMatch(fulfillmentAssignmentFields, /flex min-w-0 flex-col text-left/)
  assert.match(fulfillmentAssignmentFields, /selectedBankAccount \? <CodCollectionAccountLabel/)
})

test("COD collection account search uses the dropdown API and preserves the selected account", () => {
  assert.match(fulfillmentAssignmentFields, /mode: "DROPDOWN", keyword: accountSearch, sort: "newest"/)
  assert.match(fulfillmentAssignmentFields, /aria-label="Search collection accounts"/)
  assert.match(fulfillmentAssignmentFields, /<Command shouldFilter=\{false\}>/)
  assert.match(fulfillmentAssignmentFields, /chosenBankAccount\?\.id === bankAccountId/)
  assert.match(fulfillmentAssignmentFields, /onBankAccountIdChange\(account\.id\)/)
})

test("terminal orders cannot restart fulfillment", () => {
  for (const orderStatus of ["CANCELLED", "DELIVERED", "COMPLETED", "RETURNED", "REFUNDED"]) {
    const state = getOrderFulfillmentState({
      paymentType: "ONLINE",
      orderStatus,
      deliveryStatus: "NOT_CREATED",
    })
    assert.equal(state.canCreateFulfillment, false)
  }
})

test("needs-fulfillment filter returns only orders that can start fulfillment", () => {
  assert.equal(needsOrderFulfillment({
    paymentType: "ONLINE",
    orderStatus: "CONFIRMED",
    deliveryStatus: "NOT_CREATED",
  }), true)
  assert.equal(needsOrderFulfillment({
    paymentType: "ONLINE",
    orderStatus: "PROCESSING",
    deliveryStatus: "READY_TO_SHIP",
  }), false)
  assert.equal(needsOrderFulfillment({
    paymentType: "ONLINE",
    orderStatus: "COMPLETED",
    deliveryStatus: "NOT_CREATED",
  }), false)
})

test("orders page exposes a persisted needs-fulfillment checkbox and filters complete results", () => {
  assert.match(ordersPage, /useFilterPrefs\(route, "needsFulfillment", false\)/)
  assert.match(ordersPage, /<Checkbox[\s\S]*?checked=\{needsFulfillment\}/)
  assert.match(ordersPage, />Needs Fulfillment<\/span>/)
  assert.match(ordersPage, /localSaleChannel !== "ALL" \|\| needsFulfillment/)
  assert.match(ordersPage, /allOrders\.filter\(matchesOrderFlags\)/)
  assert.match(ordersPage, /needsOrderFulfillment/)
  assert.match(ordersPage, /setNeedsFulfillment\(false\)/)
})

test("the fulfillment popup confirms placed orders then posts shipping dimensions", () => {
  assert.equal(
    ordersPage.match(/function FulfillmentDialog/g)?.length,
    1,
    "there must be one fulfillment dialog",
  )
  assert.match(
    ordersPage,
    /orders\.base}\/admin\/\$\{encodeURIComponent\(order\.id\)\}\/accept/,
  )
  assert.match(ordersPage, /body: JSON\.stringify\(\{ orderStatus: "CANCELLED" \}\)/)
  assert.match(ordersPage, /orders\.base}\/\$\{encodeURIComponent\(order\.id\)\}\/fulfillment/)
  assert.match(ordersPage, /buildCreateFulfillmentPayload\(\{[\s\S]*width: Number\(width\),[\s\S]*height: Number\(height\)/)
  assert.match(ordersPage, /body: JSON\.stringify\(buildPayload\(\)\)/)
  assert.match(ordersPage, />Weight \(gm, optional\)</)
  assert.match(ordersPage, /onCompleted\(\)/)
  assert.match(ordersPage, /FulfillmentAssignmentFields/)
  assert.match(ordersPage, /salesRepresentativeId/)
  assert.match(ordersPage, /leadSourceIds/)
  assert.match(ordersPage, /bankAccountId/)
  assert.doesNotMatch(ordersPage, /simulate a brief delay/)
})

test("the orders list offers separate accept and reject actions for undecided COD orders", () => {
  assert.equal(ordersPage.match(/<OrderFulfillmentActions order=\{order\} onReload=\{onReload\} \/>/g)?.length, 2)
  assert.match(ordersPage, /state\.requiresDecision \|\| \(state\.isCod && order\.orderStatus === "PENDING" && !state\.hasFulfillment\)/)
  const decisionButtons = ordersPage.slice(
    ordersPage.indexOf("function CodOrderDecisionButtons"),
    ordersPage.indexOf("function Pagination"),
  )
  assert.match(decisionButtons, /\/admin\/\$\{encodeURIComponent\(order\.id\)\}\/\$\{decision\}/)
  assert.match(decisionButtons, /method: "POST"[\s\S]*JSON\.stringify\(\{ reason: trimmedReason \}\)/)
  assert.doesNotMatch(decisionButtons, /\/fulfillment/)
})

test("COD store pickup and confirmed 2-hour express orders require a collection account in the popup", () => {
  const cod = getOrderFulfillmentState({
    fulfillmentMethod: "STORE_PICKUP",
    paymentType: "COD",
    orderStatus: "PLACED",
  })
  const prepaid = getOrderFulfillmentState({
    fulfillmentMethod: "STORE_PICKUP",
    paymentType: "ONLINE",
    orderStatus: "CONFIRMED",
  })

  assert.equal(cod.isStorePickup && cod.isCod, true)
  assert.equal(prepaid.isStorePickup && prepaid.isCod, false)
  assert.match(ordersPage, /requireBankAccount=\{fulfillmentState\.isStorePickup && fulfillmentState\.isCod\}/)
  assert.match(ordersPage, /fulfillmentState\.isCod && !bankAccountId/)
})

test("one dialog presents review and shipping as two steps", () => {
  const actionsMenu = ordersPage.slice(
    ordersPage.indexOf("function OrderActionsMenu"),
    ordersPage.indexOf("function FulfillmentDialog"),
  )
  const fulfillmentDialog = ordersPage.slice(
    ordersPage.indexOf("function FulfillmentDialog"),
    ordersPage.indexOf("function OrderRow"),
  )

  assert.doesNotMatch(actionsMenu, /runDecision|>\s*Accept\s*</)
  assert.match(fulfillmentDialog, /Create Fulfillment.*order\.orderNumber/)
  assert.match(fulfillmentDialog, /Step 1.*Review/)
  assert.match(fulfillmentDialog, /Step 2.*Shipping/)
  assert.match(
    fulfillmentDialog,
    /step === "review"[\s\S]*runDecision\("accept"\)[\s\S]*createFulfillment\(\)/,
  )
})

test("closing either fulfillment dialog never uses the reject-order mutation", () => {
  assert.match(dialogComponent, /<DialogPrimitive\.Close[\s\S]*?type="button"/)

  for (const page of [ordersPage, orderDetailPage]) {
    const start = page.indexOf("function FulfillmentDialog") >= 0
      ? page.indexOf("function FulfillmentDialog")
      : page.indexOf("function DetailFulfillmentDialog")
    const dialog = page.slice(start, page.indexOf("function ", start + 20))
    assert.match(dialog, /const closeFulfillmentDialog = \(\) =>/)
    assert.match(dialog, /onOpenChange=\{\(nextOpen\) => \{[\s\S]*if \(!nextOpen\) closeFulfillmentDialog\(\)/)
    assert.match(dialog, /onClick=\{closeFulfillmentDialog\}/)
    assert.equal(dialog.match(/runDecision\("reject"\)/g)?.length, 1)
  }
})

test("2-hour orders accept COD then start manual fulfillment without dimensions", () => {
  const fulfillmentDialog = ordersPage.slice(
    ordersPage.indexOf("function FulfillmentDialog"),
    ordersPage.indexOf("function OrderRow"),
  )

  assert.match(fulfillmentDialog, /is2HoursDelivery: order\.is2HoursDelivery/)
  assert.match(fulfillmentDialog, /Start Fulfillment/)
  assert.doesNotMatch(fulfillmentDialog, /router\.push\("\/self-delivery"\)/)
  assert.match(fulfillmentDialog, /onCompleted\(\)/)
  assert.match(fulfillmentDialog, /!order\.is2HoursDelivery[\s\S]*Width \(cm\)/)
})

test("fulfilled orders expose only the shipment-label action in the list menu", () => {
  const actionsMenu = ordersPage.slice(
    ordersPage.indexOf("function OrderActionsMenu"),
    ordersPage.indexOf("function FulfillmentDialog"),
  )
  const orderRows = ordersPage.slice(
    ordersPage.indexOf("function OrderRow"),
    ordersPage.indexOf("function Pagination"),
  )

  assert.match(actionsMenu, /Shipment Label/)
  assert.match(actionsMenu, /downloadShipmentLabel/)
  assert.doesNotMatch(actionsMenu, /Shipping Details|Shipping Label/)
  assert.doesNotMatch(actionsMenu, /Mark as Delivered|runDelivered/)
  assert.doesNotMatch(orderRows, /Shipment Label/)
})

test("self delivery page owns the mark-delivered action", () => {
  const selfDeliveryPage = readFileSync(selfDeliveryPageUrl, "utf8")
  assert.match(selfDeliveryPage, /buildSelfDeliveryOrdersPath/)
  assert.doesNotMatch(selfDeliveryPage, /Orders appear here after manual fulfillment starts\./)
  assert.match(selfDeliveryPage, /buildSelfDeliveryCompletionPayload\(selected, bankAccountId\)/)
  assert.match(selfDeliveryPage, /apiFetch\(\s*API_ROUTES\.orders\.markDelivered\(selected\.id\),\s*\{\s*method: "POST",\s*body: JSON\.stringify\(payload\)/)
  assert.match(selfDeliveryPage, /<AlertDialogAction .*?onClick=\{\(event\) => \{ event\.preventDefault\(\); void markDelivered\(\) \}\}>/)
  assert.match(selfDeliveryPage, /\{requiresAccount && \([\s\S]*?<Select required value=\{bankAccountId\} onValueChange=\{setBankAccountId\}/)
  assert.match(selfDeliveryPage, /bankAccounts\.some\(\(account\) => account\.id === bankAccountId\)/)
  assert.match(selfDeliveryPage, /<AlertDialogAction disabled=\{!canMarkDelivered\}/)
  assert.doesNotMatch(selfDeliveryPage, /orderStatus: "COMPLETED"/)
  assert.match(selfDeliveryPage, /Mark as Delivered/)
})

test("the order detail downloads a Delhivery shipment label by shipment id", () => {
  const shipmentsCard = orderDetailPage.slice(
    orderDetailPage.indexOf("function ShipmentsCard"),
    orderDetailPage.indexOf("function OrderInfoCard"),
  )

  assert.match(shipmentsCard, /downloadShipmentLabel/)
  assert.match(shipmentsCard, /Shipment Label/)
  assert.doesNotMatch(shipmentsCard, /Shipping Details|Shipping Label/)
})

test("order detail mirrors the fulfillment decision and creation workflow", () => {
  assert.match(orderDetailPage, /function DetailFulfillmentDialog/)
  assert.match(orderDetailPage, /getOrderFulfillmentState/)
  assert.match(
    orderDetailPage,
    /orders\.base}\/admin\/\$\{encodeURIComponent\(order\.id\)\}\/accept/,
  )
  assert.match(
    orderDetailPage,
    /orders\.base}\/\$\{encodeURIComponent\(order\.id\)\}\/fulfillment/,
  )
  assert.match(orderDetailPage, /is2HoursDelivery: order\.is2HoursDelivery/)
  assert.match(orderDetailPage, /Create Fulfillment/)
  assert.match(orderDetailPage, /Start Fulfillment/)
  assert.match(orderDetailPage, /!order\.is2HoursDelivery[\s\S]*Width \(cm\)/)
  assert.match(orderDetailPage, /FulfillmentAssignmentFields/)
  assert.match(orderDetailPage, /salesRepresentativeId/)
  assert.match(orderDetailPage, /leadSourceIds/)
  assert.match(orderDetailPage, /bankAccountId/)
})
