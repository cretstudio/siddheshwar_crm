"use client"

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import {
  ArrowLeft,
  Banknote,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  CreditCard,
  ChevronsUpDown,
  Download,
  Eye,
  Gift,
  GitBranch,
  ImageIcon,
  Landmark,
  Loader2,
  MapPin,
  Package,
  PackagePlus,
  Pencil,
  Printer,
  Receipt,
  RefreshCw,
  ShoppingBag,
  Split,
  Smartphone,
  StickyNote,
  Store,
  Truck,
  User,
  Wallet,
  XCircle,
  Zap,
} from "lucide-react"

import { OrderPaymentEditor } from "@/components/orders/order-payment-editor"
import { FulfillmentAssignmentFields } from "@/components/orders/fulfillment-assignment-fields"
import { LeadSourcePicker } from "@/components/lead-source-picker"
import { apiCall, useApi } from "@/hooks/use-api"
import { useLeadSourceDropdown } from "@/hooks/use-lead-source-dropdown"
import { useToast } from "@/hooks/use-toast"
import { API_ROUTES } from "@/lib/api-routes"
import { apiFetch, apiFetchDeduped } from "@/lib/api-client"
import { fetchAllPages } from "@/lib/fetch-all-pages"
import { excludeAdminLeadSources, getOrderLeadSourceIds, type LeadSourceAllocation, type LeadSourceHistoryEntry, type LeadSourceOption } from "@/lib/lead-source"
import {
  applyOrderEditMutation,
  buildOnlineOrderEditPayload,
  buildOrderEditMutations,
  normalizeOrderEditSnapshot,
  runOrderEditMutations,
  type OrderEditField,
  type OrderEditMutation,
  type OrderEditSnapshot,
} from "@/lib/order-edit-actions"
import { canOfferPosPaymentActions, getCurrentPaymentBankAccountId, getCurrentPaymentSelection, isPosBillingOrder } from "@/lib/order-payment-edit"
import {
  buildCancellationDecisionPayload,
  cancellationDecisionEndpoint,
  type CancellationDecision,
} from "@/lib/order-cancellation-decision"
import { formatOrderPhone } from "@/lib/order-phone-display"
import { findCashInHandAccountId } from "@/lib/bank-accounts"
import { buildCreateFulfillmentPayload, getOrderFulfillmentState } from "@/lib/order-fulfillment"
import { downloadShipmentLabel } from "@/lib/shipment-label"
import { completeStorePickupFulfillment, isStorePickup } from "@/lib/store-pickup"
import {
  buildPosRecordPaymentPayload,
  isPendingOfflinePosOrder,
  type PosPaymentMethod,
} from "@/lib/order-pos-payment"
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
} from "@/lib/order-detail-display"
import { cn } from "@/lib/utils"
import {
  downloadInvoiceHtml,
  downloadInvoiceUrl,
  printInvoiceHtml,
  printInvoiceUrl,
  renderInvoiceHtml,
  type OrderInvoice,
} from "@/lib/invoice-pdf"
import { Badge } from "@/components/ui/badge"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Separator } from "@/components/ui/separator"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

type OrderBarcode = {
  id?: string
  barcodeId?: string
  orderItemId?: string
  quantity?: number | string
  status?: string
  barcode?: {
    id?: string
    value?: string
    type?: string
    status?: string
    productVariantId?: string
  }
}

type OrderItem = {
  id?: string
  orderId?: string
  productVariantId?: string
  quantity?: number | string
  price?: string | number
  productImage?: string | null
  variantImage?: string | null
  giftWrap?: boolean
  giftWrapCharge?: string | number
  giftMessage?: string | null
  giftWraps?: Array<{
    id?: string
    orderItemId?: string
    giftMessage?: string | null
    charge?: string | number
    createdAt?: string
  }>
  productSnapshot?: {
    productName?: string | null
    productVariantSKU?: string | null
    productVariantName?: string | null
    productVariantValue?: string | null
    unit?: string | null
    unitType?: string | null
    costPrice?: string | number | null
    sellingPrice?: string | number | null
    compareAtPrice?: string | number | null
    weight?: string | number | null
    length?: string | number | null
    width?: string | number | null
    height?: string | number | null
    HSN?: string | null
    hsn?: string | null
    imageUrl?: string | null
    productImage?: string | null
    images?: Array<{ imageUrl?: string | null; mediaUrl?: string | null; publicUrl?: string | null }> | null
  } | null
  gstSnapshot?: unknown
  gstName?: string | null
  gstPercentage?: string | number
  taxableAmount?: string | number
  gstAmount?: string | number
  barcodes?: OrderBarcode[]
  productVariant?: {
    id?: string
    productId?: string
    name?: string
    value?: string
    sku?: string
    costPrice?: string | number
    sellingPrice?: string | number
    compareAtPrice?: string | number
    unit?: string | null
    unitType?: string | null
    weight?: string | number | null
    length?: string | number | null
    width?: string | number | null
    height?: string | number | null
    mediaIds?: unknown
    image?: string | null
    imageUrl?: string | null
    imageUrls?: string[] | null
    mediaVarient?: Array<{ imageUrl?: string | null; mediaUrl?: string | null; publicUrl?: string | null }> | null
    barcodeMode?: string
    product?: {
      id?: string
      name?: string
      HSN?: string
      hsn?: string
      gst?: { name?: string } | null
      imageUrl?: string | null
      images?: Array<{ imageUrl?: string | null; mediaUrl?: string | null; publicUrl?: string | null }> | null
      media?: Array<{ imageUrl?: string | null; mediaUrl?: string | null; publicUrl?: string | null; isThumbnail?: boolean }> | null
    }
  }
  customerReview?: unknown
}

type OrderPayment = {
  id?: string
  orderId?: string
  transactionId?: string | null
  razorpayOrderId?: string | null
  razorpayPaymentId?: string | null
  razorpaySignature?: string | null
  amount?: string | number
  paymentMethod?: string
  paymentType?: string
  status?: string
  createdAt?: string
}

type BankAccountTransaction = {
  id?: string
  amount?: string | number
  type?: string
  direction?: string
  createdAt?: string
  bankAccount?: {
    id?: string
    accountNumber?: string | null
    ownerName?: string | null
    handlerName?: string | null
  } | null
}

type CorporateBilling = {
  id?: string
  orderId?: string
  gstNumber?: string
  companyName?: string
  billingAddress?: string
  contactPhone?: string
  contactEmail?: string
  contactName?: string
  createdAt?: string
  updatedAt?: string
}

type Shipment = {
  id?: string
  provider?: string | null
  awbNumber?: string | null
  status?: string | null
  rawStatus?: string | null
  statusUpdatedAt?: string | null
  shipmentCreatedAt?: string | null
  trackingUrl?: string | null
  error?: string | null
  paymentMode?: string | null
  totalAmount?: string | number | null
  carrierName?: string | null
  partnerName?: string | null
  trackingNumber?: string | null
  estimatedDelivery?: string | null
}

type OrderActor = {
  id?: string | null
  name?: string | null
  fullName?: string | null
} | string | null

type OrderDetail = {
  id: string
  customerId?: string | null
  orderNumber?: string
  invoiceNumber?: string | null
  subTotal?: string | number
  taxableAmount?: string | number
  discountAmount?: string | number
  couponCode?: string | null
  couponDiscountAmount?: string | number
  taxAmount?: string | number
  cgstPercentage?: string | number
  cgstAmount?: string | number
  sgstPercentage?: string | number
  sgstAmount?: string | number
  igstPercentage?: string | number
  igstAmount?: string | number
  deliveryAmount?: string | number
  roundOffAmount?: string | number
  grandTotal?: string | number
  walletAmount?: string | number
  paymentMethod?: string | null
  transactionId?: string | null
  selectedPaymentMethod?: string | null
  selectedPaymentReference?: string | null
  selectedBankAccountId?: string | null
  totalQuantity?: number
  isCorporateBilling?: boolean
  is2HoursDelivery?: boolean
  fulfillmentMethod?: string | null
  paymentType?: string | null
  paymentStatus?: string
  orderStatus?: string
  deliveryStatus?: string | null
  deliveryStatusUpdatedAt?: string | null
  cancelReason?: string | null
  cancelledAt?: string | null
  cancelledByType?: string | null
  shippingAddress?: (Record<string, unknown> & {
    gstin?: string | null
    address?: string | null
    businessName?: string | null
    fullName?: string | null
    phone?: string | null
    addressLine1?: string | null
    addressLine2?: string | null
    landmark?: string | null
    city?: string | null
    state?: string | null
    postalCode?: string | null
    country?: string | null
  }) | null
  deliveredAt?: string | null
  returnWindowEndsAt?: string | null
  returnPolicySnapshot?: unknown
  cashbackEarnedAmount?: string | number | null
  cashbackCreditedAt?: string | null
  createdAt?: string
  updatedAt?: string
  createdBy?: OrderActor
  createdById?: string | null
  deletedAt?: string | null
  isDeleted?: boolean
  employeeId?: string | null
  salesRepresentativeId?: string | null
  billingType?: string | null
  businessName?: string | null
  invoiceUrl?: string | null
  invoice?: OrderInvoice | null
  expireAt?: string | null
  salesChannels?: string | null
  salesNote?: string | null
  staffNote?: string | null
  leadSourceId?: string | null
  leadSourceIds?: string[] | null
  leadSources?: LeadSourceOption[] | null
  leadSource?: LeadSourceAllocation[] | LeadSourceOption | null
  leadSourceHistory?: LeadSourceHistoryEntry[]
  leadSourceNote?: string | null
  totalLeadSourceAmount?: string | number
  items?: OrderItem[]
  corporateBilling?: CorporateBilling | null
  payments?: OrderPayment[]
  bankAccountTransactions?: BankAccountTransaction[]
  paymentLogs?: unknown[]
  shipments?: Shipment[]
  employee?: { id?: string; fullName?: string; email?: string }
  salesRepresentative?: { id?: string; fullName?: string; employeeCode?: string }
  customer?: { id?: string; fullName?: string; phone?: string; email?: string | null }
}

type OrderDetailResponse = {
  message?: string
  data?: OrderDetail
  invoice?: OrderInvoice | null
}

type OrderLoadError = {
  title: string
  description: string
  actionLabel: string
  actionHref: string
}

const getOrderLoadError = (status: number | null, orderId: string): OrderLoadError => {
  const loginHref = `/admin/login?reason=session-expired&callbackUrl=${encodeURIComponent(`/orders/${orderId}`)}`
  if (status === 401) {
    return {
      title: "Session expired",
      description: "Your session has expired or you are not logged in. Please log in again to view this invoice.",
      actionLabel: "Log in again",
      actionHref: loginHref,
    }
  }
  if (status === 403) {
    return {
      title: "Order access denied",
      description: "This order belongs to a different account or your account does not have permission to view it. Please use the account associated with this invoice.",
      actionLabel: "Back to Orders",
      actionHref: "/orders",
    }
  }
  if (status === 404) {
    return {
      title: "Order not found",
      description: "The requested order could not be found or is no longer available.",
      actionLabel: "Back to Orders",
      actionHref: "/orders",
    }
  }
  return {
    title: "Unable to load order",
    description: "We couldn't load this order. Please check your connection and try again.",
    actionLabel: "Back to Orders",
    actionHref: "/orders",
  }
}

type SalesRepresentative = {
  id: string
  fullName: string
  employeeCode?: string
}

type AttributionAdmin = SalesRepresentative & { status: string }

type RecordPaymentBankAccount = {
  id: string
  name?: string | null
  bankName?: string | null
  ownerName?: string | null
  handlerName?: string | null
  accountNumber?: string | null
}

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })
const number = (value: unknown) => Number(value) || 0
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "")
const formatDateTime = (value?: string | null) => {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}
const humanize = (value?: string | null) => {
  const normalized = text(value).toLowerCase()
  if (normalized === "pos") return "POS"
  if (normalized === "website") return "Website"
  return normalized
    .toLowerCase()
    .split("_")
    .map((part) => (part ? part[0]!.toUpperCase() + part.slice(1) : part))
    .join(" ")
}
const billingTypeLabel = (value?: string | null) => {
  const v = text(value).toUpperCase()
  if (v === "POS_BILLING") return "POS Billing"
  if (v === "INSTORE_BILLING") return "In-Store Billing"
  return humanize(value) || "—"
}
const statusBadgeClass = (status?: string | null) => {
  const value = text(status).toUpperCase()
  if (["PAID", "DELIVERED", "COMPLETED", "PACKED", "SHIPPED", "OUT_FOR_DELIVERY"].includes(value))
    return "border-emerald-200 bg-emerald-100 text-emerald-700 hover:bg-emerald-100"
  if (["PENDING", "PLACED", "CANCELLATION_REQUESTED", "RETURN_REQUESTED"].includes(value))
    return "border-amber-200 bg-amber-100 text-amber-700 hover:bg-amber-100"
  if (["CANCELLED", "RETURNED", "FAILED", "REFUNDED"].includes(value))
    return "border-rose-200 bg-rose-100 text-rose-700 hover:bg-rose-100"
  return "border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-100"
}
const initials = (name?: string) =>
  text(name)
    .split(/\s+/)
    .map((part) => (part ? part[0]! : ""))
    .join("")
    .slice(0, 2)
    .toUpperCase()
const paymentMethodIcon = (method?: string) => {
  const m = text(method).toUpperCase()
  if (["UPI", "PHONEPE", "GPAY", "GOOGLE_PAY", "PAYTM"].some((key) => m.includes(key))) return Smartphone
  if (["WALLET", "PAYTM_WALLET"].some((key) => m.includes(key))) return Wallet
  if (["NETBANKING", "NET_BANKING", "BANK"].some((key) => m.includes(key))) return Landmark
  if (["COD", "CASH", "CASH_ON_DELIVERY"].some((key) => m.includes(key))) return Banknote
  return CreditCard
}

export default function OrderDetailsPage() {
  const params = useParams<{ id: string }>()
  const { toast } = useToast()
  const orderId = Array.isArray(params.id) ? params.id[0] : params.id
  const [order, setOrder] = useState<OrderDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<OrderLoadError | null>(null)
  const [fetchingInvoice, setFetchingInvoice] = useState(false)
  const [editing, setEditing] = useState(false)
  const [recordPaymentOpen, setRecordPaymentOpen] = useState(false)
  const [fulfillmentOpen, setFulfillmentOpen] = useState(false)

  useEffect(() => {
    if (!orderId) {
      setLoading(false)
      setError(getOrderLoadError(404, ""))
      return
    }
    let active = true
    const load = async () => {
      setLoading(true)
      setError(null)
      try {
        const response = await apiFetchDeduped(`${API_ROUTES.orders.base}/${encodeURIComponent(orderId)}`)
        const data = await response.json().catch(() => null) as OrderDetailResponse | null
        if (!active) return
        if (!response.ok || !data?.data) {
          setOrder(null)
          setError(getOrderLoadError(response.ok ? 404 : response.status, orderId))
        } else {
          setOrder({ ...data.data, invoice: data.data.invoice ?? data.invoice })
        }
      } catch {
        if (!active) return
        setOrder(null)
        setError(getOrderLoadError(null, orderId))
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [orderId])

  const handleInvoiceAction = async (initialAction: "print" | "download") => {
    if (fetchingInvoice) return

    const invoice = order?.invoice

    if (order?.invoiceUrl && initialAction === "download") {
      setFetchingInvoice(true)
      try {
        await downloadInvoiceUrl(order.invoiceUrl, order.orderNumber || order.id)
      } catch (error) {
        toast({
          title: "Invoice download failed",
          description: error instanceof Error ? error.message : "Please try again.",
          variant: "destructive",
        })
      } finally {
        setFetchingInvoice(false)
      }
      return
    }

    if (!invoice && !order?.invoiceUrl) {
      toast({ title: "Invoice unavailable", description: "No invoice data was included with this order.", variant: "destructive" })
      return
    }

    setFetchingInvoice(true)
    try {
      if (!invoice && order?.invoiceUrl) {
        await printInvoiceUrl(order.invoiceUrl)
        return
      }
      if (!invoice) throw new Error("Invoice data is unavailable.")

      const html = await renderInvoiceHtml(invoice)
      if (initialAction === "download") {
        downloadInvoiceHtml(html)
      } else {
        printInvoiceHtml(html)
      }
    } catch (error) {
      toast({
        title: "Invoice action failed",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setFetchingInvoice(false)
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 pb-10">
        <div className="flex items-start gap-3">
          <Skeleton className="h-10 w-10 rounded-lg" />
          <div className="space-y-2">
            <Skeleton className="h-8 w-72" />
            <Skeleton className="h-4 w-52" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-24 w-full rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    )
  }

  if (!order) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Card className="max-w-md text-center">
          <CardContent className="p-10">
            <ShoppingBag className="mx-auto h-10 w-10 text-slate-400" />
            <h1 className="mt-4 text-xl font-semibold">{error?.title || "Order not found"}</h1>
            <p className="mt-2 text-sm text-slate-500">{error?.description || "The requested order is unavailable."}</p>
            <Button asChild className="mt-6">
              <Link href={error?.actionHref || "/orders"}>{error?.actionLabel || "Back to Orders"}</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const customer = order.customer
  const shippingAddress = order.shippingAddress
  const items = order.items || []
  const hasGiftWrap = hasOrderGiftWrap(items)
  const payments = order.payments || []
  const bankAccountTransactions = order.bankAccountTransactions || []
  const shipments = order.shipments || []
  const invoiceUrl = order.invoiceUrl
  const orderStatus = order.orderStatus || "COMPLETED"
  const showDeliveryStatus = shouldShowDeliveryStatus(order)
  const showBillingType = shouldShowBillingType(order.salesChannels)
  const showOrderLifecycleStatuses = shouldShowOrderLifecycleStatuses(order.salesChannels)
  const deliveryStatus = order.deliveryStatus || shipments.find((shipment) => shipment.status)?.status
  const isPosOrder = isPosBillingOrder(order)
  const canRecordPayment = isPendingOfflinePosOrder(order)
  const storePickup = isStorePickup(order)
  const fulfillmentState = getOrderFulfillmentState({
    paymentType: order.paymentType || order.payments?.[0]?.paymentType,
    paymentMethod: order.payments?.[0]?.paymentMethod,
    paymentMethods: order.payments?.map((payment) => payment.paymentMethod || payment.paymentType),
    fulfillmentMethod: order.fulfillmentMethod,
    is2HoursDelivery: order.is2HoursDelivery,
    paymentStatus: order.paymentStatus,
    orderStatus: order.orderStatus,
    deliveryStatus: order.deliveryStatus,
    shipments: order.shipments,
  })

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <Button asChild variant="outline" size="icon" className="mt-0.5 shrink-0">
            <Link href="/orders" aria-label="Back to orders">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-2xl font-semibold sm:text-3xl">{order.orderNumber || order.id}</h1>
              {order.is2HoursDelivery ? (
                <span
                  title="2-Hour Delivery"
                  className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800"
                >
                  <Zap className="h-3.5 w-3.5 fill-amber-500 text-amber-600" />
                  2-Hour Delivery
                </span>
              ) : null}
              {storePickup ? (
                <span
                  title="Store Pickup"
                  className="inline-flex items-center gap-1 rounded-full border border-violet-300 bg-violet-100 px-2.5 py-1 text-xs font-semibold text-violet-700"
                >
                  <Store className="h-3.5 w-3.5" />
                  Store Pickup
                </span>
              ) : null}
              {hasGiftWrap ? (
                <span
                  title="Gift Wrap"
                  className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-700"
                >
                  <Gift className="h-3.5 w-3.5" />
                  Gift Wrap
                </span>
              ) : null}
            </div>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Placed on {formatDateTime(order.createdAt)}
              {order.salesChannels ? ` · ${humanize(order.salesChannels)}` : ""}
              {showBillingType ? ` · ${billingTypeLabel(order.billingType)}` : ""}
              {customer?.fullName ? ` · ${customer.fullName}` : ""}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {(fulfillmentState.canCreateFulfillment || fulfillmentState.requiresDecision) ? (
            <Button variant="outline" onClick={() => setFulfillmentOpen(true)}>
              <PackagePlus className="mr-2 h-4 w-4" />
              Create Fulfillment
            </Button>
          ) : null}
          <Button variant="outline" onClick={() => setEditing(true)}>
            <Pencil className="mr-2 h-4 w-4" /> Edit order
          </Button>
          {canRecordPayment ? (
            <Button onClick={() => setRecordPaymentOpen(true)}>
              <Wallet className="mr-2 h-4 w-4" /> Record Payment
            </Button>
          ) : (
            <div className="inline-flex">
              <Button
                className="rounded-r-none"
                onClick={() => void handleInvoiceAction("print")}
                disabled={fetchingInvoice}
              >
                {fetchingInvoice ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Printer className="mr-2 h-4 w-4" />
                )}
                Print Invoice
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    className="rounded-l-none border-l border-l-white/20 px-2.5"
                    disabled={fetchingInvoice}
                    aria-label="More invoice actions"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => void handleInvoiceAction("download")}>
                    <Download className="mr-2 h-4 w-4" />
                    Download Invoice
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
        </div>
      </header>

      {showOrderLifecycleStatuses || order.is2HoursDelivery || showDeliveryStatus ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {showOrderLifecycleStatuses ? (
            <SummaryStat
              label="Order Status"
              icon={<ShoppingBag className="h-3.5 w-3.5" />}
              value={<StatusBadge status={orderStatus} />}
            />
          ) : null}
          {order.is2HoursDelivery ? (
            <SummaryStat
              label="Delivery Slot"
              icon={<Clock className="h-3.5 w-3.5" />}
              value={
                <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-sm font-medium text-blue-700">
                  <Clock className="h-3 w-3" /> Within 2 hours
                </span>
              }
            />
          ) : null}
          {showOrderLifecycleStatuses && showDeliveryStatus ? (
            <SummaryStat
              label="Delivery Status"
              icon={<Truck className="h-3.5 w-3.5" />}
              value={
                deliveryStatus ? (
                  <StatusBadge status={deliveryStatus} />
                ) : (
                  <span className="text-sm font-medium text-slate-400">Not created</span>
                )
              }
            />
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5">
          <FinancialOverview payments={payments} walletPaidAmount={order.walletAmount} />
          <ItemsCard items={items} />
          <BillingSummaryCard order={order} items={items} />
          <PaymentsCard
            payments={payments}
            walletPaidAmount={order.walletAmount}
            bankAccountTransactions={bankAccountTransactions}
            grandTotal={order.grandTotal}
            paymentStatus={order.paymentStatus}
          />
          {order.salesNote ? <NoteCard title="Sales Note" note={order.salesNote} /> : null}
          {order.staffNote ? <NoteCard title="Staff Note" note={order.staffNote} /> : null}
          <LeadSourceCard order={order} />
          <ShippingAddressCard address={shippingAddress} />
          <ShipmentsCard shipments={shipments} orderNumber={order.orderNumber || order.id} />
        </div>

        <div className="space-y-5">
          <OrderInfoCard order={order} />
          <CustomerCard customer={customer} />
          <CorporateBillingCard billing={order.corporateBilling} />
          <CancellationCard
            order={order}
            onCompleted={async () => {
              try {
                const { data, error: refreshError } = await apiCall<OrderDetailResponse>(
                  `${API_ROUTES.orders.base}/${encodeURIComponent(order.id)}`,
                )
                if (!refreshError && data?.data) setOrder({ ...data.data, invoice: data.data.invoice ?? data.invoice })
                else window.location.reload()
              } catch {
                window.location.reload()
              }
            }}
          />
        </div>
      </div>
      <OrderEditDialog
        open={editing}
        onOpenChange={setEditing}
        order={order}
        isPosOrder={isPosOrder}
        onOrderRefreshed={setOrder}
        onSaved={(updatedOrder, message) => {
          setOrder(updatedOrder)
          setEditing(false)
          toast({ title: "Order updated", description: message || "Order details were saved." })
        }}
      />
      <RecordPosPaymentDialog
        order={order}
        open={recordPaymentOpen}
        onOpenChange={setRecordPaymentOpen}
        onRecorded={() => window.location.reload()}
      />
      <DetailFulfillmentDialog
        order={order}
        open={fulfillmentOpen}
        onOpenChange={setFulfillmentOpen}
        onCompleted={() => window.location.reload()}
      />
    </div>
  )
}

function DetailFulfillmentDialog({
  order,
  open,
  onOpenChange,
  onCompleted,
}: {
  order: OrderDetail
  open: boolean
  onOpenChange: (open: boolean) => void
  onCompleted: () => void
}) {
  const { toast } = useToast()
  const fulfillmentState = getOrderFulfillmentState({
    paymentType: order.paymentType || order.payments?.[0]?.paymentType,
    paymentMethod: order.payments?.[0]?.paymentMethod,
    paymentMethods: order.payments?.map((payment) => payment.paymentMethod || payment.paymentType),
    fulfillmentMethod: order.fulfillmentMethod,
    is2HoursDelivery: order.is2HoursDelivery,
    paymentStatus: order.paymentStatus,
    orderStatus: order.orderStatus,
    deliveryStatus: order.deliveryStatus,
    shipments: order.shipments,
  })
  const [step, setStep] = useState<"review" | "shipping">(
    fulfillmentState.requiresDecision || fulfillmentState.isStorePickup ? "review" : "shipping",
  )
  const [width, setWidth] = useState("")
  const [height, setHeight] = useState("")
  const [weight, setWeight] = useState("")
  const [salesRepresentativeId, setSalesRepresentativeId] = useState("")
  const [leadSourceIds, setLeadSourceIds] = useState<string[]>([])
  const [bankAccountId, setBankAccountId] = useState("")
  const [action, setAction] = useState<"accept" | "reject" | "fulfill" | null>(null)

  useEffect(() => {
    if (!open) return
    setStep(fulfillmentState.requiresDecision || fulfillmentState.isStorePickup ? "review" : "shipping")
    setWidth("")
    setHeight("")
    setWeight("")
    setSalesRepresentativeId(order.salesRepresentativeId || order.salesRepresentative?.id || "")
    setLeadSourceIds(getOrderLeadSourceIds(order))
    setBankAccountId("")
  }, [fulfillmentState.isStorePickup, fulfillmentState.requiresDecision, open])

  const buildPayload = () => buildCreateFulfillmentPayload({
    is2HoursDelivery: order.is2HoursDelivery,
    isStorePickup: fulfillmentState.isStorePickup,
    width: Number(width),
    height: Number(height),
    ...(weight ? { weight: Number(weight) } : {}),
    salesRepresentativeId,
    leadSourceIds,
    bankAccountId,
  })

  const completeStorePickup = async () => {
    setAction("accept")
    try {
      const data = await completeStorePickupFulfillment({
        requiresAcceptance: fulfillmentState.requiresDecision,
        acceptOrder: async () => {
          const response = await apiFetch(
            `${API_ROUTES.orders.base}/admin/${encodeURIComponent(order.id)}/accept`,
            { method: "POST" },
          )
          const acceptData = await response.json().catch(() => ({}))
          if (!response.ok) {
            throw new Error(acceptData?.message || acceptData?.error || "Failed to accept order")
          }
        },
        createFulfillment: async () => {
          const response = await apiFetch(
            `${API_ROUTES.orders.base}/${encodeURIComponent(order.id)}/fulfillment`,
            { method: "POST", body: JSON.stringify(buildPayload()) },
          )
          const deliveryData = await response.json().catch(() => ({}))
          if (!response.ok) {
            throw new Error(deliveryData?.message || deliveryData?.error || "Failed to complete store pickup")
          }
          return deliveryData
        },
      })
      toast({
        title: "Fulfillment completed",
        description: data?.message || `Fulfillment was created for ${order.orderNumber || "the order"}.`,
      })
      onOpenChange(false)
      onCompleted()
    } catch (pickupError) {
      toast({
        title: "Could not create fulfillment",
        description: pickupError instanceof Error ? pickupError.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setAction(null)
    }
  }

  const runDecision = async (decision: "accept" | "reject") => {
    setAction(decision)
    try {
      const response = decision === "accept"
        ? await apiFetch(
            `${API_ROUTES.orders.base}/admin/${encodeURIComponent(order.id)}/accept`,
            { method: "POST" },
          )
        : await apiFetch(`${API_ROUTES.orders.base}/${encodeURIComponent(order.id)}`, {
            method: "PATCH",
            body: JSON.stringify({ orderStatus: "CANCELLED" }),
          })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data?.message || data?.error || `Failed to ${decision} order`)
      }
      toast({
        title: decision === "accept" ? "Order accepted" : "Order rejected",
        description: data?.message || (decision === "accept"
          ? `${order.orderNumber || "The order"} is ready for fulfillment.`
          : `${order.orderNumber || "The order"} was rejected.`),
      })
      if (decision === "accept" && !fulfillmentState.isStorePickup) {
        setStep("shipping")
      } else {
        onOpenChange(false)
        onCompleted()
      }
    } catch (decisionError) {
      toast({
        title: decision === "accept" ? "Could not accept order" : "Could not reject order",
        description: decisionError instanceof Error ? decisionError.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setAction(null)
    }
  }

  const createFulfillment = async () => {
    const parsedWidth = Number(width)
    const parsedHeight = Number(height)
    const parsedWeight = weight ? Number(weight) : 0
    if (
      !order.is2HoursDelivery &&
      (parsedWidth <= 0 || parsedHeight <= 0 || (weight && parsedWeight <= 0))
    ) return

    setAction("fulfill")
    try {
      const response = await apiFetch(
        `${API_ROUTES.orders.base}/${encodeURIComponent(order.id)}/fulfillment`,
        {
          method: "POST",
          body: JSON.stringify(buildPayload()),
        },
      )
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data?.message || data?.error || "Failed to create fulfillment")
      }
      toast({
        title: order.is2HoursDelivery ? "Self delivery started" : "Fulfillment created",
        description: data?.message || `${order.orderNumber || "The order"} was updated.`,
      })
      onOpenChange(false)
      onCompleted()
    } catch (fulfillmentError) {
      toast({
        title: "Could not create fulfillment",
        description: fulfillmentError instanceof Error ? fulfillmentError.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setAction(null)
    }
  }

  const items = order.items || []

  const closeFulfillmentDialog = () => {
    if (action !== null) return
    onOpenChange(false)
    if (step === "shipping" && fulfillmentState.requiresDecision) onCompleted()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) closeFulfillmentDialog()
      }}
    >
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            Create Fulfillment — {order.orderNumber || order.id}
          </DialogTitle>
          <DialogDescription>
            {fulfillmentState.isStorePickup
              ? "Review the store pickup. Accepting will create fulfillment and mark it as delivered."
              : step === "review"
              ? "Review the order before accepting or rejecting this cash-on-delivery order."
              : order.is2HoursDelivery
                ? "Start manual fulfillment for this 2-hour delivery."
                : "Enter package dimensions to create the Delhivery fulfillment."}
          </DialogDescription>
        </DialogHeader>

        {!fulfillmentState.isStorePickup ? (
          <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-slate-200 text-xs font-semibold">
            <span className={`px-3 py-2 text-center ${step === "review" ? "bg-emerald-600 text-white" : "bg-emerald-50 text-emerald-700"}`}>
              Step 1: Review
            </span>
            <span className={`border-l border-slate-200 px-3 py-2 text-center ${step === "shipping" ? "bg-emerald-600 text-white" : "bg-white text-slate-400"}`}>
              Step 2: {order.is2HoursDelivery ? "Start Fulfillment" : "Shipping"}
            </span>
          </div>
        ) : null}

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Items</p>
          {items.length ? (
            <ul className="space-y-2">
              {items.map((item, index) => {
                const details = getOrderItemDisplayDetails(item)
                return (
                  <li key={item.id || index} className="flex items-center justify-between gap-3 text-sm">
                    <span>{details.productName} <span className="text-slate-400">× {number(item.quantity)}</span></span>
                    <span className="font-semibold">{currency.format(number(item.price) * number(item.quantity))}</span>
                  </li>
                )
              })}
            </ul>
          ) : <p className="text-sm text-slate-500">No item details available.</p>}
          <Separator className="my-3" />
          <div className="flex items-center justify-between text-sm font-semibold">
            <span>Total</span>
            <span>{currency.format(number(order.grandTotal))}</span>
          </div>
        </div>

        <FulfillmentAssignmentFields
          open={open}
          salesRepresentativeId={salesRepresentativeId}
          onSalesRepresentativeIdChange={setSalesRepresentativeId}
          leadSourceIds={leadSourceIds}
          onLeadSourceIdsChange={setLeadSourceIds}
          bankAccountId={bankAccountId}
          onBankAccountIdChange={setBankAccountId}
          requireBankAccount={fulfillmentState.isStorePickup && fulfillmentState.isCod}
          disabled={action !== null}
        />

        {step === "shipping" && !order.is2HoursDelivery && !fulfillmentState.isStorePickup ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor={`detail-fulfillment-width-${order.id}`}>Width (cm)</Label>
              <Input id={`detail-fulfillment-width-${order.id}`} type="number" min="0.01" step="0.01" value={width} onChange={(event) => setWidth(event.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`detail-fulfillment-height-${order.id}`}>Height (cm)</Label>
              <Input id={`detail-fulfillment-height-${order.id}`} type="number" min="0.01" step="0.01" value={height} onChange={(event) => setHeight(event.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`detail-fulfillment-weight-${order.id}`}>Weight (gm, optional)</Label>
              <Input id={`detail-fulfillment-weight-${order.id}`} type="number" min="0.01" step="0.01" value={weight} onChange={(event) => setWeight(event.target.value)} />
            </div>
          </div>
        ) : null}

        <DialogFooter className="flex gap-2 sm:flex-row">
          {step === "review" && (!fulfillmentState.isStorePickup || fulfillmentState.requiresDecision) ? (
            <Button variant="outline" className="flex-1 border-rose-200 text-rose-600" disabled={action !== null} onClick={() => void runDecision("reject")}>
              {action === "reject" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <XCircle className="mr-2 h-4 w-4" />}
              Reject
            </Button>
          ) : (
            <Button
              variant="outline"
              disabled={action !== null}
              onClick={closeFulfillmentDialog}
            >
              Cancel
            </Button>
          )}
          <Button
            className="flex-1 bg-emerald-600 hover:bg-emerald-700"
            disabled={action !== null || (fulfillmentState.isStorePickup && fulfillmentState.isCod && !bankAccountId) || (step === "shipping" && !order.is2HoursDelivery && !fulfillmentState.isStorePickup && (!width || !height))}
            onClick={() => void (fulfillmentState.isStorePickup ? completeStorePickup() : step === "review" ? runDecision("accept") : createFulfillment())}
          >
            {action ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
            {step === "review" ? "Accept" : order.is2HoursDelivery ? "Start Fulfillment" : "Create Fulfillment"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function RecordPosPaymentDialog({
  order,
  open,
  onOpenChange,
  onRecorded,
}: {
  order: OrderDetail
  open: boolean
  onOpenChange: (open: boolean) => void
  onRecorded: (order: OrderDetail) => void
}) {
  const { toast } = useToast()
  const [paymentMethod, setPaymentMethod] = useState<PosPaymentMethod>("CASH")
  const [transactionId, setTransactionId] = useState("")
  const [splitPayment, setSplitPayment] = useState(false)
  const [cashAmount, setCashAmount] = useState("")
  const [upiAmount, setUpiAmount] = useState("")
  const [cardAmount, setCardAmount] = useState("")
  const [bankAccountId, setBankAccountId] = useState("")
  const [upiBankAccountId, setUpiBankAccountId] = useState("")
  const [cardBankAccountId, setCardBankAccountId] = useState("")
  const [upiTransactionId, setUpiTransactionId] = useState("")
  const [cardTransactionId, setCardTransactionId] = useState("")
  const [bankAccounts, setBankAccounts] = useState<RecordPaymentBankAccount[]>([])
  const [accountsLoading, setAccountsLoading] = useState(false)
  const [accountsError, setAccountsError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const cashBankAccountId = findCashInHandAccountId(bankAccounts)

  const total = number(order.grandTotal)
  const paymentResult = buildPosRecordPaymentPayload({
    total,
    paymentMethod,
    transactionId,
    splitPayment,
    cashAmount: Number(cashAmount) || 0,
    upiAmount: Number(upiAmount) || 0,
    cardAmount: Number(cardAmount) || 0,
    bankAccountId,
    upiBankAccountId,
    cardBankAccountId,
    upiTransactionId,
    cardTransactionId,
  })

  useEffect(() => {
    if (!open) return
    setPaymentMethod(["CASH", "UPI", "CARD"].includes(order.paymentMethod || "") ? order.paymentMethod as PosPaymentMethod : "CASH")
    setTransactionId(order.transactionId || "")
    setSplitPayment(false)
    setCashAmount("")
    setUpiAmount("")
    setCardAmount("")
    setBankAccountId("")
    setUpiBankAccountId("")
    setCardBankAccountId("")
    setUpiTransactionId("")
    setCardTransactionId("")
  }, [open, order.id])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    const loadBankAccounts = async () => {
      setAccountsLoading(true)
      setAccountsError("")
      try {
        const query = new URLSearchParams({ mode: "FULL", status: "ACTIVE", page: "1", limit: "100", sort: "newest" })
        const response = await apiFetchDeduped(`${API_ROUTES.bankAccounts.base}?${query.toString()}`)
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data?.message || data?.error || "Unable to load accounts.")
        if (!cancelled) setBankAccounts(Array.isArray(data?.data) ? data.data : [])
      } catch (error) {
        if (!cancelled) setAccountsError(error instanceof Error ? error.message : "Unable to load accounts.")
      } finally {
        if (!cancelled) setAccountsLoading(false)
      }
    }
    void loadBankAccounts()
    return () => { cancelled = true }
  }, [open])

  useEffect(() => {
    if (open && paymentMethod === "CASH") setBankAccountId(cashBankAccountId)
  }, [cashBankAccountId, open, paymentMethod])

  const chooseMethod = (method: PosPaymentMethod) => {
    setSplitPayment(false)
    setPaymentMethod(method)
    setTransactionId("")
    setBankAccountId(method === "CASH" ? cashBankAccountId : "")
  }

  const submit = async () => {
    if (!paymentResult.payload || paymentResult.error || submitting) return
    setSubmitting(true)
    try {
      const response = await apiFetch(API_ROUTES.pos.recordPayment(order.id), {
        method: "PATCH",
        body: JSON.stringify(paymentResult.payload),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data?.message || data?.error || "Could not record payment")
      }
      const updatedOrder = data?.data || data
      if (!updatedOrder?.id) throw new Error("The payment response did not include the updated order")
      onRecorded(updatedOrder)
      toast({
        title: "Payment recorded",
        description: `${order.orderNumber || "The order"} is now completed.`,
      })
    } catch (error) {
      toast({
        title: "Could not record payment",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setSubmitting(false)
    }
  }

  const paymentOptions = [
    { method: "CASH" as const, label: "Cash", icon: Banknote, tone: "border-emerald-200 bg-emerald-50 text-emerald-950 aria-pressed:border-emerald-700 aria-pressed:bg-emerald-700 aria-pressed:text-white" },
    { method: "CARD" as const, label: "Card", icon: CreditCard, tone: "border-sky-200 bg-sky-50 text-sky-950 aria-pressed:border-sky-700 aria-pressed:bg-sky-700 aria-pressed:text-white" },
    { method: "UPI" as const, label: "UPI", icon: Smartphone, tone: "border-amber-200 bg-amber-50 text-amber-950 aria-pressed:border-amber-700 aria-pressed:bg-amber-700 aria-pressed:text-white" },
  ]

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !submitting && onOpenChange(nextOpen)}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Record Payment — {order.orderNumber}</DialogTitle>
          <DialogDescription>
            Complete this pending offline sale using Cash, Card, UPI, or Split payment.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div>
            <p className="text-sm font-medium text-slate-600">Order total</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-950">{currency.format(total)}</p>
          </div>
          <div className="text-right text-sm">
            <p className="font-medium text-slate-800">{order.customer?.fullName || "Walk-in Customer"}</p>
            <p className="text-slate-500">{formatOrderPhone(order.customer?.phone) || "-"}</p>
          </div>
        </div>

        <div className="space-y-3">
          <Label>Payment method</Label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {paymentOptions.map(({ method, label, icon: Icon, tone }) => (
              <Button
                key={method}
                type="button"
                variant="outline"
                aria-pressed={!splitPayment && paymentMethod === method}
                onClick={() => chooseMethod(method)}
                className={cn("flex h-auto flex-col gap-1 py-3 text-xs font-medium", tone)}
              >
                <Icon className="h-4 w-4" /> {label}
              </Button>
            ))}
            <Button
              type="button"
              variant="outline"
              aria-pressed={splitPayment}
              onClick={() => setSplitPayment(true)}
              className="flex h-auto flex-col gap-1 border-violet-200 bg-violet-50 py-3 text-xs font-medium text-violet-950 aria-pressed:border-violet-700 aria-pressed:bg-violet-700 aria-pressed:text-white"
            >
              <Split className="h-4 w-4" /> Split
            </Button>
          </div>
        </div>

        {accountsError ? <p className="text-sm text-rose-600">{accountsError}</p> : null}
        {splitPayment ? (
          <div className="grid gap-3 rounded-xl border border-violet-200 bg-violet-50/50 p-4 sm:grid-cols-3">
            <PaymentAmountField label="Cash amount" value={cashAmount} onChange={setCashAmount} />
            <PaymentAmountField label="UPI amount" value={upiAmount} onChange={setUpiAmount} />
            <PaymentAmountField label="Card amount" value={cardAmount} onChange={setCardAmount} />
            {Number(upiAmount) > 0 ? (
              <div className="grid gap-3 sm:col-span-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>UPI collection account *</Label>
                  <Select value={upiBankAccountId} onValueChange={setUpiBankAccountId} disabled={accountsLoading}>
                    <SelectTrigger><SelectValue placeholder={accountsLoading ? "Loading accounts..." : "Choose account"} /></SelectTrigger>
                    <SelectContent>{bankAccounts.map((account) => <SelectItem key={account.id} value={account.id}>{account.bankName || account.name || "Bank account"}{account.bankName && account.name ? ` · ${account.name}` : ""}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="record-payment-upi-reference">UPI transaction ID *</Label>
                  <Input id="record-payment-upi-reference" value={upiTransactionId} onChange={(event) => setUpiTransactionId(event.target.value)} disabled={!upiBankAccountId} placeholder={upiBankAccountId ? "Enter transaction ID" : "Choose account first"} />
                </div>
              </div>
            ) : null}
            {Number(cardAmount) > 0 ? (
              <div className="grid gap-3 sm:col-span-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Card collection account *</Label>
                  <Select value={cardBankAccountId} onValueChange={setCardBankAccountId} disabled={accountsLoading}>
                    <SelectTrigger><SelectValue placeholder={accountsLoading ? "Loading accounts..." : "Choose account"} /></SelectTrigger>
                    <SelectContent>{bankAccounts.map((account) => <SelectItem key={account.id} value={account.id}>{account.bankName || account.name || "Bank account"}{account.bankName && account.name ? ` · ${account.name}` : ""}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="record-payment-card-reference">Card transaction ID *</Label>
                  <Input id="record-payment-card-reference" value={cardTransactionId} onChange={(event) => setCardTransactionId(event.target.value)} disabled={!cardBankAccountId} placeholder={cardBankAccountId ? "Enter transaction ID" : "Choose account first"} />
                </div>
              </div>
            ) : null}
          </div>
        ) : paymentMethod !== "CASH" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Collection account *</Label>
              <Select value={bankAccountId} onValueChange={setBankAccountId} disabled={accountsLoading}>
                <SelectTrigger><SelectValue placeholder={accountsLoading ? "Loading accounts..." : "Choose account"} /></SelectTrigger>
                <SelectContent>{bankAccounts.map((account) => <SelectItem key={account.id} value={account.id}>{account.bankName || account.name || "Bank account"}{account.bankName && account.name ? ` · ${account.name}` : ""}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="record-payment-reference">{paymentMethod} transaction ID *</Label>
              <Input id="record-payment-reference" value={transactionId} onChange={(event) => setTransactionId(event.target.value)} disabled={!bankAccountId} placeholder={bankAccountId ? "Enter transaction ID" : "Choose account first"} />
            </div>
          </div>
        ) : null}
        {paymentResult.error ? <p className="text-sm text-rose-600">{paymentResult.error}</p> : null}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>Cancel</Button>
          <Button onClick={() => void submit()} disabled={Boolean(paymentResult.error) || submitting}>
            {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
            Record Payment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function PaymentAmountField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = `record-payment-${label.toLowerCase().replace(/\s+/g, "-")}`
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="number" min="0" step="0.01" value={value} onChange={(event) => onChange(event.target.value)} placeholder="0" />
    </div>
  )
}

function OrderEditDialog({ open, onOpenChange, order, isPosOrder, onSaved, onOrderRefreshed }: { open: boolean; onOpenChange: (open: boolean) => void; order: OrderDetail; isPosOrder: boolean; onOrderRefreshed: (order: OrderDetail) => void; onSaved: (order: OrderDetail, message?: string) => void }) {
  const { toast } = useToast()
  const usesPosActions = isPosOrder || order.billingType === "INSTORE_BILLING"
  const savedAdminIds = (order.leadSourceHistory || []).flatMap((entry) =>
    (entry.leadSourceSlug || entry.leadSource?.slug) === "admin" && entry.adminId ? [entry.adminId] : [],
  )
  const snapshotFromOrder = (source: OrderDetail) => {
    const payment = getCurrentPaymentSelection(source)
    const historySourceIds = getOrderLeadSourceIds({ leadSourceHistory: source.leadSourceHistory })
    const snapshot = normalizeOrderEditSnapshot({
      ...source,
      leadSourceIds: !usesPosActions && historySourceIds.length ? historySourceIds : source.leadSourceIds,
      salesRepresentativeId: source.salesRepresentativeId || source.salesRepresentative?.id || null,
      paymentMethod: payment.method,
      transactionId: payment.reference,
      bankAccountId: getCurrentPaymentBankAccountId(source),
    })
    if (isPosOrder && canOfferPosPaymentActions(source) && !snapshot.paymentMethod) return { ...snapshot, paymentMethod: "CASH" }
    return snapshot
  }

  const [baseline, setBaseline] = useState<OrderEditSnapshot>(() => snapshotFromOrder(order))
  const [salesNote, setSalesNote] = useState(order.salesNote || "")
  const [staffNote, setStaffNote] = useState(order.staffNote || "")
  const [salesRepresentativeId, setSalesRepresentativeId] = useState(order.salesRepresentativeId || order.salesRepresentative?.id || "")
  const [leadSourceIds, setLeadSourceIds] = useState(baseline.leadSourceIds)
  const [leadSourceNote, setLeadSourceNote] = useState(order.leadSourceNote || "")
  const [baselineAdminIds, setBaselineAdminIds] = useState(savedAdminIds)
  const [selectedAdminIds, setSelectedAdminIds] = useState(savedAdminIds)
  const [attributionAdmins, setAttributionAdmins] = useState<LeadSourceOption[]>([])
  const [attributionAdminsLoading, setAttributionAdminsLoading] = useState(false)
  const [attributionAdminsError, setAttributionAdminsError] = useState<string | null>(null)
  const [paymentMethod, setPaymentMethod] = useState(baseline.paymentMethod || "")
  const [transactionId, setTransactionId] = useState(baseline.transactionId || "")
  const [bankAccountId, setBankAccountId] = useState(baseline.bankAccountId || "")
  const [representatives, setRepresentatives] = useState<SalesRepresentative[]>([])
  const [representativesLoading, setRepresentativesLoading] = useState(false)
  const leadSourcesQuery = useLeadSourceDropdown(open, !usesPosActions)
  const leadSources = useMemo(() => {
    const active = leadSourcesQuery.data
    const persisted = [
      ...(order.leadSources || []),
      ...(!Array.isArray(order.leadSource) && order.leadSource?.id ? [order.leadSource] : []),
      ...(order.leadSourceHistory || []).flatMap((entry) => entry.leadSource?.id ? [entry.leadSource] : []),
    ]
    if (!usesPosActions) {
      for (const entry of order.leadSourceHistory || []) {
        if (entry.leadSourceId && entry.leadSourceName) {
          persisted.push({
            id: entry.leadSourceId,
            name: entry.leadSourceName,
            slug: entry.leadSourceSlug || "",
            type: entry.leadSourceType ?? undefined,
          })
        }
      }
    }
    const sources = [...new Map([...persisted, ...active].map((source) => [source.id, source])).values()]
    return usesPosActions ? excludeAdminLeadSources(sources) : sources
  }, [leadSourcesQuery.data, order.leadSource, order.leadSourceHistory, order.leadSources, usesPosActions])
  const adminSourceSelected = !usesPosActions && leadSources.some((source) =>
    source.slug === "admin" && source.type !== "CUSTOM" && leadSourceIds.includes(source.id),
  )
  const [saving, setSaving] = useState(false)
  const [paymentBusy, setPaymentBusy] = useState(false)
  const [saveError, setSaveError] = useState("")
  const [needsRefresh, setNeedsRefresh] = useState(false)
  const requestKeys = useRef(new Map<OrderEditField, { body: string; key: string }>())
  const inFlight = useRef(false)
  const paymentEditable = isPosOrder && canOfferPosPaymentActions(order)

  useEffect(() => {
    if (!open) return
    const next = snapshotFromOrder(order)
    setBaseline(next)
    setSalesNote(next.salesNote)
    setStaffNote(next.staffNote || "")
    setSalesRepresentativeId(next.salesRepresentativeId || "")
    setLeadSourceIds(next.leadSourceIds)
    setLeadSourceNote(next.leadSourceNote || "")
    setBaselineAdminIds(savedAdminIds)
    setSelectedAdminIds(savedAdminIds)
    setPaymentMethod(next.paymentMethod || "")
    setTransactionId(next.transactionId || "")
    setBankAccountId(next.bankAccountId || "")
    setSaveError("")
    setNeedsRefresh(false)
    requestKeys.current.clear()
  // Preserve draft values when this same order is refreshed after a partial save.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, order.id])

  useEffect(() => {
    if (!open) return

    let active = true
    const loadRepresentatives = async () => {
      setRepresentativesLoading(true)
      try {
        const response = await apiFetch(`${API_ROUTES.users.base}/admins/sales-representatives?page=1&itemPerPage=100&sortBy=createdAt&order=desc`)
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data?.message || data?.error || "Failed to load sales representatives")
        const list = Array.isArray(data?.admins) ? data.admins : Array.isArray(data?.data?.admins) ? data.data.admins : []
        if (active) setRepresentatives(list)
      } catch (error) {
        if (active) {
          setRepresentatives([])
          toast({ title: "Could not load sales representatives", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" })
        }
      } finally {
        if (active) setRepresentativesLoading(false)
      }
    }
    void loadRepresentatives()
    return () => { active = false }
  }, [open, toast])

  useEffect(() => {
    if (!open || !adminSourceSelected) return
    let active = true
    const loadAttributionAdmins = async () => {
      setAttributionAdminsLoading(true)
      setAttributionAdminsError(null)
      try {
        const admins = await fetchAllPages<AttributionAdmin>(async (page) => {
          const query = new URLSearchParams({ page: String(page), itemPerPage: "100", sortBy: "fullName", order: "asc" })
          const response = await apiFetchDeduped(`${API_ROUTES.users.base}/admins?${query}`)
          const data = await response.json().catch(() => ({}))
          if (!response.ok) throw new Error(data.message || "Could not load admins.")
          return { items: data.admins || [], pages: data.pages }
        })
        if (active) setAttributionAdmins(admins.filter((admin) => admin.status === "ACTIVE").map((admin) => ({
          id: admin.id,
          name: admin.fullName || admin.employeeCode || admin.id,
          slug: admin.employeeCode || "",
        })))
      } catch (cause) {
        if (active) {
          setAttributionAdmins([])
          setAttributionAdminsError(cause instanceof Error ? cause.message : "Could not load admins.")
        }
      } finally {
        if (active) setAttributionAdminsLoading(false)
      }
    }
    void loadAttributionAdmins()
    return () => { active = false }
  }, [open, adminSourceSelected])

  const draft = useMemo(() => ({
    salesRepresentativeId, leadSourceIds, leadSourceNote, salesNote, staffNote, paymentMethod, transactionId, bankAccountId,
  }), [bankAccountId, leadSourceIds, leadSourceNote, paymentMethod, salesNote, salesRepresentativeId, staffNote, transactionId])
  const mutationState = useMemo(() => {
    if (!usesPosActions) return { mutations: [] as OrderEditMutation[], error: "" }
    try {
      return { mutations: buildOrderEditMutations(baseline, draft, { includePayment: paymentEditable }), error: "" }
    } catch (cause) {
      return { mutations: [] as OrderEditMutation[], error: cause instanceof Error ? cause.message : "Check the order details." }
    }
  }, [baseline, draft, paymentEditable, usesPosActions])
  const onlineEdit = useMemo(() => {
    if (usesPosActions) return { payload: null, error: "" }
    try {
      const payload = buildOnlineOrderEditPayload(baseline, draft, {
        adminSourceSelected, originalAdminIds: baselineAdminIds, selectedAdminIds,
      })
      return { payload: Object.keys(payload).length ? payload : null, error: "" }
    } catch (cause) {
      return { payload: null, error: cause instanceof Error ? cause.message : "Check the order details." }
    }
  }, [adminSourceSelected, baseline, baselineAdminIds, draft, selectedAdminIds, usesPosActions])
  const validationError = mutationState.error || onlineEdit.error
  const hasChanges = usesPosActions ? mutationState.mutations.length > 0 : Boolean(onlineEdit.payload)

  const fetchLatestOrder = async () => {
    const response = await apiFetch(`${API_ROUTES.orders.base}/${encodeURIComponent(order.id)}`)
    const data: OrderDetailResponse = await response.json().catch(() => ({}))
    if (!response.ok || data.data?.id !== order.id) throw new Error(data.message || "Could not refresh the latest order.")
    return data.data
  }

  const save = async () => {
    if (inFlight.current || saving || paymentBusy || validationError || (!hasChanges && !needsRefresh)) return
    inFlight.current = true
    setSaving(true)
    setSaveError("")
    try {
      if (!usesPosActions) {
        const payload = onlineEdit.payload
        if (payload) {
          const response = await apiFetch(`${API_ROUTES.orders.base}/${encodeURIComponent(order.id)}`, { method: "PATCH", body: JSON.stringify(payload) })
          if (!response.ok) {
            const data = await response.json().catch(() => ({}))
            throw new Error(data.message || data.error || "Failed to update order")
          }
          setBaseline(normalizeOrderEditSnapshot(draft))
          setBaselineAdminIds(adminSourceSelected ? selectedAdminIds : [])
        }
        try {
          const latest = await fetchLatestOrder()
          setNeedsRefresh(false)
          onSaved(latest, payload ? "All order changes were saved." : "Order details were refreshed.")
        } catch (cause) {
          setNeedsRefresh(true)
          setSaveError(`${cause instanceof Error ? cause.message : "Could not refresh the order."} Your changes were saved. Retry Save changes to refresh.`)
        }
        return
      }

      const mutations = mutationState.mutations
      const result = await runOrderEditMutations(mutations, async (mutation) => {
        const body = JSON.stringify(mutation.payload)
        const previous = requestKeys.current.get(mutation.field)
        const pending = previous?.body === body ? previous : { body, key: crypto.randomUUID() }
        requestKeys.current.set(mutation.field, pending)
        const response = await apiFetch(API_ROUTES.pos.updateOrder(order.id), {
          method: "PATCH",
          headers: { "Idempotency-Key": pending.key },
          body,
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.message || data.error || "Could not update the order.")
        requestKeys.current.delete(mutation.field)
      })

      let completedBaseline = baseline
      for (const mutation of result.completed) completedBaseline = applyOrderEditMutation(completedBaseline, mutation)

      if (result.failed) {
        setBaseline(completedBaseline)
        let reconciliationFailed = false
        try {
          const latest = await fetchLatestOrder()
          const latestBaseline = snapshotFromOrder(latest)
          setBaseline(latestBaseline)
          onOrderRefreshed(latest)
          const outstanding = new Set(buildOrderEditMutations(latestBaseline, draft, { includePayment: canOfferPosPaymentActions(latest) }).map((mutation) => mutation.field))
          for (const field of requestKeys.current.keys()) if (!outstanding.has(field)) requestKeys.current.delete(field)
        } catch {
          reconciliationFailed = true
        }
        const partial = result.completed.length ? " Some earlier changes were saved; your remaining edits are still in the form." : ""
        const refreshWarning = reconciliationFailed ? " The latest order could not be reloaded yet." : " The latest order has been reloaded."
        setSaveError(`${result.error?.message || "Could not update the order."}${partial}${refreshWarning}`)
        return
      }

      setBaseline(completedBaseline)
      try {
        const latest = await fetchLatestOrder()
        setNeedsRefresh(false)
        onSaved(latest, mutations.length ? "All order changes were saved." : "Order details were refreshed.")
      } catch (cause) {
        setNeedsRefresh(true)
        setSaveError(`${cause instanceof Error ? cause.message : "Could not refresh the order."} Your changes were saved, but the latest order could not be loaded. Retry Save Changes to refresh safely.`)
      }
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : "Could not update the order.")
    } finally {
      inFlight.current = false
      setSaving(false)
    }
  }

  const handleResetUpdated = (latest: OrderDetail) => {
    const latestBaseline = snapshotFromOrder(latest)
    setBaseline(latestBaseline)
    setPaymentMethod(latestBaseline.paymentMethod || "")
    setTransactionId(latestBaseline.transactionId || "")
    setBankAccountId(latestBaseline.bankAccountId || "")
    requestKeys.current.delete("payment")
    setSaveError("")
    onOrderRefreshed(latest)
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!saving && !paymentBusy) onOpenChange(nextOpen) }}>
      <DialogContent className="flex max-h-[90dvh] w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogHeader className="shrink-0 border-b px-5 py-5 pr-12 sm:px-6">
          <DialogTitle>Edit order</DialogTitle>
          <DialogDescription>
            {usesPosActions
              ? "Update notes and attribution for POS and in-store orders, plus eligible POS payment records."
              : "Update notes, sales representative, and lead sources."}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          <div className="space-y-2">
            <Label htmlFor="sales-representative">Sales Representative</Label>
            <SalesRepresentativeCombobox
              value={salesRepresentativeId}
              representatives={representatives}
              current={order.salesRepresentative}
              loading={representativesLoading}
              disabled={saving || paymentBusy}
              onChange={setSalesRepresentativeId}
            />
          </div>
          <LeadSourcePicker
            sources={leadSources}
            selectedIds={leadSourceIds}
            onSelectedIdsChange={setLeadSourceIds}
            note={leadSourceNote}
            onNoteChange={usesPosActions ? setLeadSourceNote : undefined}
            loading={leadSourcesQuery.loading}
            error={leadSourcesQuery.error}
            disabled={saving || paymentBusy}
          />
          {adminSourceSelected ? (
            <LeadSourcePicker
              label="Admin Lead Source Assignees"
              optionLabel="admin"
              sources={attributionAdmins}
              selectedIds={selectedAdminIds}
              onSelectedIdsChange={setSelectedAdminIds}
              loading={attributionAdminsLoading}
              error={attributionAdminsError}
              disabled={saving}
            />
          ) : null}
          <div className="space-y-2">
            <Label htmlFor="sales-note">Sales Note</Label>
            <Textarea id="sales-note" value={salesNote} maxLength={5000} rows={3} onChange={(event) => setSalesNote(event.target.value)} disabled={saving || paymentBusy} placeholder="Customer-facing note" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="staff-note">Staff Note</Label>
            <Textarea id="staff-note" value={staffNote} maxLength={5000} rows={3} onChange={(event) => setStaffNote(event.target.value)} disabled={saving || paymentBusy} placeholder="Internal staff note" />
          </div>
          {isPosOrder && open ? (
            <OrderPaymentEditor
              key={order.id}
              order={order}
              method={paymentMethod}
              reference={transactionId}
              bankAccountId={bankAccountId}
              onMethodChange={(method) => { setPaymentMethod(method); if (method === "CASH") setTransactionId("") }}
              onReferenceChange={setTransactionId}
              onBankAccountChange={setBankAccountId}
              onUpdated={handleResetUpdated}
              disabled={saving}
              onBusyChange={setPaymentBusy}
            />
          ) : null}
          {validationError ? <p role="alert" className="text-sm text-destructive">{validationError}</p> : null}
          {saveError ? <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{saveError}</p> : null}
        </div>
        <DialogFooter className="shrink-0 border-t bg-background px-5 py-4 sm:px-6">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving || paymentBusy}>Cancel</Button>
          <Button type="button" onClick={() => void save()} disabled={saving || paymentBusy || representativesLoading || leadSourcesQuery.loading || Boolean(validationError) || (!hasChanges && !needsRefresh)}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save changes</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function SalesRepresentativeCombobox({ value, representatives, current, loading, disabled, onChange }: {
  value: string
  representatives: SalesRepresentative[]
  current?: OrderDetail["salesRepresentative"]
  loading: boolean
  disabled: boolean
  onChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const selected = representatives.find((representative) => representative.id === value) || (current?.id === value ? current : undefined)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button id="sales-representative" type="button" variant="outline" role="combobox" aria-expanded={open} className="w-full justify-between font-normal" disabled={loading || disabled}>
          <span className={cn("truncate", !selected && "text-muted-foreground")}>
            {loading ? "Loading representatives..." : selected ? `${selected.fullName}${selected.employeeCode ? ` · ${selected.employeeCode}` : ""}` : "Unassigned"}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="z-[220] w-[var(--radix-popover-trigger-width)] p-0">
        <Command>
          <CommandInput placeholder="Search representative..." />
          <CommandList>
            <CommandEmpty>No sales representatives found.</CommandEmpty>
            <CommandGroup>
              <CommandItem value="Unassigned" onSelect={() => { onChange(""); setOpen(false) }}>
                <Check className={cn("h-4 w-4", !value ? "opacity-100" : "opacity-0")} />
                <span>Unassigned</span>
              </CommandItem>
              {representatives.map((representative) => (
                <CommandItem key={representative.id} value={`${representative.fullName} ${representative.employeeCode || ""}`} onSelect={() => { onChange(representative.id); setOpen(false) }}>
                  <Check className={cn("h-4 w-4", value === representative.id ? "opacity-100" : "opacity-0")} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{representative.fullName}</span>
                    {representative.employeeCode ? <span className="block truncate text-xs text-muted-foreground">Employee code: {representative.employeeCode}</span> : null}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

function StatusBadge({ status }: { status: string }) {
  return (
    <Badge className={statusBadgeClass(status)}>
      <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-current" />
      {humanize(status)}
    </Badge>
  )
}

function SummaryStat({ label, value, icon }: { label: string; value: ReactNode; icon?: ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-white p-4">
      <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {icon ? <span className="text-slate-400">{icon}</span> : null}
        {label}
      </p>
      <div className="mt-2 min-h-6">{value}</div>
    </div>
  )
}

function FinancialOverview({
  payments,
  walletPaidAmount,
}: {
  payments: OrderPayment[]
  walletPaidAmount?: string | number
}) {
  const unrecordedWalletAmount = getUnrecordedWalletAmount(payments, walletPaidAmount)
  const amountPaid = getTotalCollected(payments, unrecordedWalletAmount)
  const methods = Array.from(new Set([
    ...payments.map((payment) => humanize(payment.paymentMethod || payment.paymentType)).filter(Boolean),
    ...(unrecordedWalletAmount > 0 ? ["Wallet"] : []),
  ]))

  return (
    <section aria-label="Financial overview" className="grid gap-4 sm:grid-cols-2">
      <Card>
        <CardContent className="p-5 sm:p-6">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Amount paid</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-slate-950">{currency.format(amountPaid)}</p>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-5 sm:p-6">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Payment methods</p>
          <p className="mt-1 text-base font-semibold text-slate-900">{methods.join(" + ") || "—"}</p>
        </CardContent>
      </Card>
    </section>
  )
}

function ItemsCard({ items }: { items: OrderItem[] }) {
  const [selectedItem, setSelectedItem] = useState<OrderItem | null>(null)

  return (
    <>
      <Card>
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle className="flex items-center gap-2 text-base">
          <ShoppingBag className="h-4 w-4 text-slate-400" /> Products
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {items.length ? (
          <Table className="rounded-none border-0">
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead>Product</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead className="text-right">Unit price</TableHead>
                <TableHead className="pr-5 text-right">Item total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item, index) => {
                const display = getOrderItemDisplayDetails(item)
                const giftWraps = getGiftWrapDetails(item)
                const price = number(item.price)
                const quantity = number(item.quantity)
                const barcodes = (item.barcodes || [])
                  .map((entry) => entry.barcode?.value)
                  .filter(Boolean)
                  .join(", ")
                return (
                  <TableRow
                    key={item.id || `${item.productVariantId}-${index}`}
                    className={cn(index % 2 === 1 && "bg-muted/20 hover:bg-muted/40")}
                  >
                    <TableCell className="pl-5">
                      <div className="min-w-0">
                        <div className="flex min-w-0 items-center gap-1">
                          <p className="font-medium">{display.productName}</p>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 shrink-0 text-slate-500 hover:text-slate-900"
                            aria-label={`View details for ${display.productName}`}
                            onClick={() => setSelectedItem(item)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        {barcodes ? <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">Barcode: {barcodes}</p> : null}
                        {item.giftWrap || giftWraps.length ? (
                          <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
                            <Gift className="h-3 w-3" /> Gift wrap
                          </p>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">{quantity}</TableCell>
                    <TableCell className="text-right">{currency.format(price)}</TableCell>
                    <TableCell className="pr-5 text-right font-semibold">{currency.format(price * quantity)}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        ) : (
          <div className="flex flex-col items-center gap-2 p-10 text-center">
            <Package className="h-8 w-8 text-slate-300" />
            <p className="text-sm text-muted-foreground">No product details available.</p>
          </div>
        )}
      </CardContent>
      </Card>
      <ProductDetailsDialog
        item={selectedItem}
        open={Boolean(selectedItem)}
        onOpenChange={(open) => {
          if (!open) setSelectedItem(null)
        }}
      />
    </>
  )
}

function ProductDetailRow({ label, value, mono = false }: { label: string; value: ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 py-2.5 last:border-0">
      <span className="shrink-0 text-sm text-muted-foreground">{label}</span>
      <span className={cn("min-w-0 break-words text-right text-sm font-medium text-slate-800", mono && "font-mono text-xs")}>
        {value || "N/A"}
      </span>
    </div>
  )
}

function ProductDetailsDialog({
  item,
  open,
  onOpenChange,
}: {
  item: OrderItem | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  if (!item) return null

  const display = getOrderItemDisplayDetails(item)
  const variant = item.productVariant
  const giftWraps = getGiftWrapDetails(item)
  const imageUrl = getOrderItemImageUrl(item)
  const gst = [
    item.gstName || variant?.product?.gst?.name,
    number(item.gstPercentage) ? `${number(item.gstPercentage)}%` : "",
  ]
    .filter(Boolean)
    .join(" · ")
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Product details</DialogTitle>
          <DialogDescription>Full item information captured for this order.</DialogDescription>
        </DialogHeader>

        <div className="flex gap-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
            {imageUrl ? (
              <img src={imageUrl} alt={display.productName} className="h-full w-full object-contain" />
            ) : (
              <ImageIcon className="h-8 w-8 text-slate-300" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 self-center">
            <p className="break-words font-semibold text-slate-900">{display.productName}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {number(item.quantity)} × {currency.format(number(item.price))}
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              {currency.format(number(item.price) * number(item.quantity))}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 px-4">
          <ProductDetailRow label="SKU" value={display.sku} mono />
          <ProductDetailRow label="Variant" value={display.variant} />
          <ProductDetailRow label="GST" value={gst || "N/A"} />
          <ProductDetailRow label="HSN" value={display.hsn} />
          <ProductDetailRow label="Unit" value={display.unit} />
          <ProductDetailRow label="Weight" value={display.weight} />
          <ProductDetailRow label="Dimensions" value={display.dimensions} />
          {display.costPrice != null ? (
            <ProductDetailRow label="Cost price" value={currency.format(number(display.costPrice))} />
          ) : null}
          {display.compareAtPrice != null ? (
            <ProductDetailRow label="Compare-at price" value={currency.format(number(display.compareAtPrice))} />
          ) : null}
        </div>

        {item.giftWrap || giftWraps.length ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-900">
              <Gift className="h-4 w-4" /> Gift wrap
              {number(item.giftWrapCharge) ? ` · ${currency.format(number(item.giftWrapCharge))}` : ""}
            </p>
            {giftWraps.length ? (
              <div className="mt-2 space-y-2">
                {giftWraps.map((giftWrap, giftIndex) => (
                  <div key={giftWrap.id || giftIndex} className="flex items-start justify-between gap-3 text-xs">
                    <p className="min-w-0 whitespace-pre-line break-words text-slate-700">
                      <span className="font-medium">Gift {giftIndex + 1}:</span>{" "}
                      {giftWrap.message || "No message"}
                    </p>
                    {giftWrap.charge != null ? (
                      <span className="shrink-0 font-medium text-amber-800">
                        {currency.format(number(giftWrap.charge))}
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function PaymentsCard({
  payments,
  walletPaidAmount,
  bankAccountTransactions,
  grandTotal,
  paymentStatus,
}: {
  payments: OrderPayment[]
  walletPaidAmount?: string | number
  bankAccountTransactions: BankAccountTransaction[]
  grandTotal?: string | number
  paymentStatus?: string
}) {
  const unrecordedWalletAmount = getUnrecordedWalletAmount(payments, walletPaidAmount)
  const totalPaid = getTotalCollected(payments, unrecordedWalletAmount)
  const balanceDue = Math.max(number(grandTotal) - totalPaid, 0)
  const paymentCount = payments.length + (unrecordedWalletAmount > 0 ? 1 : 0)
  const fullyPaid = balanceDue < 0.01 && number(grandTotal) > 0
  const receivedTransactions = bankAccountTransactions.filter(
    (transaction) => String(transaction.direction || "CREDIT").toUpperCase() === "CREDIT",
  )
  const receivedTransactionsByPayment = matchReceivedTransactionsToPayments(payments, receivedTransactions)
  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle className="flex items-center gap-2 text-base">
          <CreditCard className="h-4 w-4 text-slate-400" /> Payments
        </CardTitle>
        {fullyPaid ? (
          <Badge className="rounded-full bg-emerald-50 text-emerald-700 hover:bg-emerald-50">Fully paid</Badge>
        ) : paymentStatus ? <StatusBadge status={paymentStatus} /> : null}
      </CardHeader>
      <CardContent className="space-y-0">
        {paymentCount ? (
          <>
            {payments.map((payment, paymentIndex) => {
            const Icon = paymentMethodIcon(payment.paymentMethod || payment.paymentType)
            const reference = payment.transactionId || payment.razorpayPaymentId || payment.razorpayOrderId || "No reference"
            const receivedTransaction = receivedTransactionsByPayment[paymentIndex]
            const receivedAccount = receivedTransaction?.bankAccount
            const receivedAccountLastFour = String(receivedAccount?.accountNumber || "").slice(-4)
            return (
              <div key={payment.id} className="flex items-center gap-3 border-b border-slate-100 py-3 last:border-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium">{humanize(payment.paymentMethod || payment.paymentType) || "Payment"}</p>
                    <p className="font-semibold">{currency.format(number(payment.amount))}</p>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                    <StatusBadge status={payment.status || "pending"} />
                    <span className="truncate font-mono">{reference}</span>
                    <span>·</span>
                    <span>{formatDateTime(payment.createdAt)}</span>
                  </div>
                  {receivedTransaction ? (
                    <div className="mt-2 inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">
                      <Landmark className="h-3.5 w-3.5 shrink-0" />
                      <span>Received : {receivedAccount?.handlerName || receivedAccount?.ownerName || "Bank account"}</span>
                      {receivedAccountLastFour ? (
                        <span className="font-mono">(••••{receivedAccountLastFour})</span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            )
            })}
            {unrecordedWalletAmount > 0 ? (
              <div className="flex items-center gap-3 border-b border-slate-100 py-3 last:border-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                  <Wallet className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium">Wallet</p>
                    <p className="font-semibold">{currency.format(unrecordedWalletAmount)}</p>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">Paid using wallet balance</p>
                </div>
              </div>
            ) : null}
          </>
        ) : (
          <p className="py-4 text-center text-sm text-muted-foreground">No payment records available.</p>
        )}
        {paymentCount ? (
          <div className="mt-3 space-y-2 border-t border-border pt-4 text-sm">
            <div className="flex items-center justify-between gap-3 font-semibold text-slate-900">
              <span>Total collected</span>
              <span>{currency.format(totalPaid)}</span>
            </div>
            <div className="flex items-center justify-between gap-3 text-muted-foreground">
              <span>Balance due</span>
              <span className={cn("font-medium", balanceDue < 0.01 && "text-emerald-600")}>
                {currency.format(balanceDue)}
              </span>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}

function NoteCard({ title, note }: { title: string; note: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <StickyNote className="h-4 w-4 text-slate-400" /> {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="whitespace-pre-wrap text-sm text-slate-700">{note}</p>
      </CardContent>
    </Card>
  )
}

function LeadSourceCard({ order }: { order: OrderDetail }) {
  const catalogSources = [
    ...(order.leadSources || []),
    ...(!Array.isArray(order.leadSource) && order.leadSource?.id ? [order.leadSource] : []),
    ...(order.leadSourceHistory || []).flatMap((entry) => entry.leadSource?.id ? [entry.leadSource] : []),
  ].filter((source, index, sources) => sources.findIndex((candidate) => candidate.id === source.id) === index)
  const allocations = order.leadSourceHistory || (Array.isArray(order.leadSource) ? order.leadSource : [])
  if (!catalogSources.length && !allocations.length && !order.leadSourceNote) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><GitBranch className="h-4 w-4 text-slate-400" /> Lead Source</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {catalogSources.map((source) => <div key={source.id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2"><div><p className="font-medium capitalize">{source.name}</p><p className="text-xs text-muted-foreground">{source.type === "SYSTEM" ? "System source" : "Custom source"}</p></div><Badge variant="outline">{source.slug}</Badge></div>)}
        {allocations.map((allocation, index) => {
          const value = typeof allocation === "string" ? { adminId: allocation } : allocation
          const amount = "leadValue" in value ? value.leadValue : "amount" in value ? value.amount : null
          const sourceId = "leadSourceId" in value ? value.leadSourceId : null
          const source = ("leadSource" in value ? value.leadSource : null) || catalogSources.find((item) => item.id === sourceId)
          const historyName = "leadSourceName" in value ? value.leadSourceName?.trim() : undefined
          const label = historyName || source?.name || value.admin?.fullName || value.adminId || "Source"
          const historyId = "id" in value ? value.id : undefined
          return (
            <div key={historyId || sourceId || value.adminId || value.admin?.id || index} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">
              <span className="min-w-0 truncate font-medium">{label}</span>
              {amount !== undefined && amount !== null ? <span className="shrink-0 tabular-nums text-muted-foreground">{currency.format(number(amount))}</span> : null}
            </div>
          )
        })}
        {order.totalLeadSourceAmount !== undefined ? <div className="flex items-center justify-between border-t pt-3 text-sm font-semibold"><span>Total attributed</span><span className="tabular-nums">{currency.format(number(order.totalLeadSourceAmount))}</span></div> : null}
        {order.leadSourceNote ? <p className="whitespace-pre-wrap text-sm text-slate-700">{order.leadSourceNote}</p> : null}
      </CardContent>
    </Card>
  )
}

function ShippingAddressCard({ address }: { address?: OrderDetail["shippingAddress"] }) {
  const value = formatShippingAddress(address)
  const phone = formatOrderPhone(address?.phone)
  if (!value) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <MapPin className="h-4 w-4 text-slate-400" /> Shipping Address
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-start gap-3 rounded-lg bg-slate-50 p-4">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
          <div className="min-w-0">
            {address?.fullName ? <p className="font-medium text-slate-800">{address.fullName}</p> : null}
            {phone ? <p className="text-xs text-muted-foreground">{phone}</p> : null}
            <p className="mt-1 text-sm leading-relaxed text-slate-700">{value}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function ShipmentsCard({
  shipments,
  orderNumber,
}: {
  shipments: Shipment[]
  orderNumber: string
}) {
  const { toast } = useToast()
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  const handleDownloadShipmentLabel = async (shipmentId: string) => {
    if (downloadingId) return
    setDownloadingId(shipmentId)
    try {
      await downloadShipmentLabel(shipmentId, orderNumber)
    } catch (error) {
      toast({
        title: "Could not download shipment label",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setDownloadingId(null)
    }
  }

  if (!shipments.length) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Truck className="h-4 w-4 text-slate-400" /> Shipments
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {shipments.map((shipment, index) => {
          const details = getShipmentDisplayDetails(shipment)
          const legacyDetails = [shipment.carrierName, shipment.partnerName, shipment.trackingNumber, shipment.estimatedDelivery]
            .map(text)
            .filter(Boolean)

          return (
            <div key={shipment.id || index} className="rounded-lg border border-border p-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {details.awbNumber ? <span className="font-medium">AWB: {details.awbNumber}</span> : null}
                {details.status ? <StatusBadge status={details.status} /> : null}
              </div>
              <div className="mt-2 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
                {details.provider ? <span>Provider: <strong className="text-slate-700">{details.provider}</strong></span> : null}
                {details.paymentMode ? <span>Payment: <strong className="text-slate-700">{details.paymentMode}</strong></span> : null}
                {details.totalAmount != null ? <span>Amount: <strong className="text-slate-700">{currency.format(number(details.totalAmount))}</strong></span> : null}
                {details.statusUpdatedAt ? <span>Status updated: <strong className="text-slate-700">{formatDateTime(details.statusUpdatedAt)}</strong></span> : null}
              </div>
              {details.rawStatus ? <p className="mt-2 text-xs text-muted-foreground">{details.rawStatus}</p> : null}
              {legacyDetails.length ? <p className="mt-1 text-xs text-muted-foreground">{legacyDetails.join(" · ")}</p> : null}
              {details.trackingUrl ? (
                <a
                  href={details.trackingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex text-xs font-medium text-blue-600 hover:underline"
                >
                  Track shipment
                </a>
              ) : null}
              {shipment.id ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  disabled={downloadingId !== null}
                  onClick={() => void handleDownloadShipmentLabel(shipment.id!)}
                >
                  {downloadingId === shipment.id ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="mr-2 h-4 w-4" />
                  )}
                  Shipment Label
                </Button>
              ) : null}
              {shipment.error ? <p className="mt-2 text-xs text-rose-600">Shipment error: {shipment.error}</p> : null}
            </div>
          )
        })}
      </CardContent>
    </Card>
  )
}

function OrderInfoCard({ order }: { order: OrderDetail }) {
  const createdByName = getActorName(order.createdBy, order.createdById)

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ClipboardList className="h-4 w-4 text-slate-400" /> Order Information
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <Detail label="Order Number" value={order.orderNumber || "—"} mono />
        <Detail label="Invoice Number" value={order.invoiceNumber || "Not generated"} mono />
        <Detail label="Order Date" value={formatDateTime(order.createdAt)} />
        <Detail label="Updated At" value={formatDateTime(order.updatedAt)} />
        <Detail label="Created By" value={createdByName} />
        <Detail label="Sales Channel" value={humanize(order.salesChannels) || "—"} />
        {shouldShowBillingType(order.salesChannels) ? (
          <Detail label="Billing Type" value={billingTypeLabel(order.billingType)} />
        ) : null}
        <Detail label="Payment Status" value={humanize(order.paymentStatus) || "—"} />
        {order.totalQuantity != null ? <Detail label="Total Quantity" value={String(order.totalQuantity)} /> : null}
        {order.cashbackEarnedAmount ? (
          <Detail label="Cashback Earned" value={currency.format(number(order.cashbackEarnedAmount))} />
        ) : null}
        {order.cashbackCreditedAt ? (
          <Detail label="Cashback Credited At" value={formatDateTime(order.cashbackCreditedAt)} />
        ) : null}
        {order.employee?.fullName ? <Detail label="Employee" value={order.employee.fullName} /> : null}
        {order.salesRepresentative?.fullName ? (
          <Detail label="Sales Representative" value={order.salesRepresentative.fullName} />
        ) : null}
      </CardContent>
    </Card>
  )
}

function getActorName(actor: OrderActor | undefined, fallbackId?: string | null) {
  if (typeof actor === "string") return actor || fallbackId || "â€”"
  return actor?.fullName || actor?.name || fallbackId || actor?.id || "â€”"
}

function CustomerCard({ customer }: { customer?: OrderDetail["customer"] }) {
  if (!customer?.fullName) return null
  const phone = formatOrderPhone(customer.phone)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <User className="h-4 w-4 text-slate-400" /> Customer
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-green-50 text-sm font-semibold text-green-700">
            {initials(customer.fullName) || "?"}
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium">{customer.fullName}</p>
            {phone ? <p className="text-sm text-muted-foreground">{phone}</p> : null}
          </div>
        </div>
        {phone ? <Detail label="Phone" value={phone} /> : null}
        {customer.email ? <Detail label="Email" value={customer.email} /> : null}
      </CardContent>
    </Card>
  )
}

function CorporateBillingCard({ billing }: { billing?: CorporateBilling | null }) {
  if (!billing) return null
  const contactPhone = formatOrderPhone(billing.contactPhone)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Building2 className="h-4 w-4 text-slate-400" /> Corporate Billing
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <Detail label="Company" value={billing.companyName || "—"} />
        <Detail label="GSTIN" value={billing.gstNumber || "—"} mono />
        <Detail label="Billing Address" value={billing.billingAddress || "—"} />
        {billing.contactName ? <Detail label="Contact Person" value={billing.contactName} /> : null}
        {contactPhone ? <Detail label="Contact Phone" value={contactPhone} /> : null}
        {billing.contactEmail ? <Detail label="Contact Email" value={billing.contactEmail} /> : null}
      </CardContent>
    </Card>
  )
}

function BillingSummaryCard({ order, items }: { order: OrderDetail; items: OrderItem[] }) {
  const giftCharge = items.reduce((sum, item) => sum + number(item.giftWrapCharge), 0)
  const showRow = (value: number) => value > 0
  const hasTaxBreakdown = [order.cgstAmount, order.sgstAmount, order.igstAmount].some((value) => number(value) > 0)
  const roundOffAmount = number(order.roundOffAmount)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Receipt className="h-4 w-4 text-slate-400" /> Billing Summary
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2.5">
        <SummaryRow label="Items subtotal" value={currency.format(number(order.subTotal))} />
        {showRow(number(order.taxableAmount)) && (
          <SummaryRow label="Taxable Amount" value={currency.format(number(order.taxableAmount))} />
        )}
        {showRow(number(order.discountAmount)) && (
          <SummaryRow label="Discount" value={`− ${currency.format(number(order.discountAmount))}`} />
        )}
        {showRow(number(order.couponDiscountAmount)) && (
          <SummaryRow
            label={order.couponCode ? `Coupon (${order.couponCode})` : "Coupon Discount"}
            value={`− ${currency.format(number(order.couponDiscountAmount))}`}
          />
        )}
        {giftCharge > 0 && <SummaryRow label="Gift Wrap" value={currency.format(giftCharge)} />}
        {!hasTaxBreakdown && showRow(number(order.taxAmount)) && (
          <SummaryRow label="Tax" value={currency.format(number(order.taxAmount))} />
        )}
        {showRow(number(order.cgstAmount)) && (
          <SummaryRow label={`CGST · ${number(order.cgstPercentage)}%`} value={currency.format(number(order.cgstAmount))} />
        )}
        {showRow(number(order.sgstAmount)) && (
          <SummaryRow label={`SGST · ${number(order.sgstPercentage)}%`} value={currency.format(number(order.sgstAmount))} />
        )}
        {showRow(number(order.igstAmount)) && (
          <SummaryRow label={`IGST · ${number(order.igstPercentage)}%`} value={currency.format(number(order.igstAmount))} />
        )}
        {showRow(number(order.deliveryAmount)) && (
          <SummaryRow label="Delivery Fee" value={currency.format(number(order.deliveryAmount))} />
        )}
        {roundOffAmount !== 0 ? <SummaryRow label="Rounding adjustment" value={currency.format(roundOffAmount)} /> : null}
        <div className="mt-1 flex items-center justify-between gap-3 border-t border-border pt-3">
          <span className="text-sm font-semibold">Grand Total</span>
          <span className="text-xl font-bold tracking-tight">{currency.format(number(order.grandTotal))}</span>
        </div>
      </CardContent>
    </Card>
  )
}

function CancellationCard({ order, onCompleted }: { order: OrderDetail; onCompleted: () => void | Promise<void> }) {
  const { toast } = useToast()
  const [decision, setDecision] = useState<CancellationDecision | null>(null)
  const [remark, setRemark] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const cancellationRequested = text(order.orderStatus).toUpperCase() === "CANCELLATION_REQUESTED"

  if (!cancellationRequested && !order.cancelReason && !order.cancelledAt) return null

  const closeDialog = () => {
    if (submitting) return
    setDecision(null)
    setRemark("")
  }

  const submitDecision = async () => {
    if (!decision || submitting) return

    setSubmitting(true)
    try {
      const payload = buildCancellationDecisionPayload(decision, remark)
      const response = await apiFetch(cancellationDecisionEndpoint(order.id), {
        method: "POST",
        body: JSON.stringify(payload),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data?.message || data?.error || "Could not process the cancellation request.")
      }

      toast({
        title: decision === "APPROVE" ? "Cancellation approved" : "Cancellation rejected",
        description: data?.message || (decision === "APPROVE"
          ? "The cancellation workflow has been started."
          : "The order will continue processing."),
      })
      setDecision(null)
      setRemark("")
      await onCompleted()
    } catch (decisionError) {
      toast({
        title: decision === "APPROVE" ? "Could not approve cancellation" : "Could not reject cancellation",
        description: decisionError instanceof Error ? decisionError.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Card className={cancellationRequested ? "border-amber-200" : "border-rose-200"}>
      <CardHeader>
        <CardTitle className={cn("flex items-center gap-2 text-base", cancellationRequested ? "text-amber-700" : "text-rose-700")}>
          <XCircle className="h-4 w-4" /> {cancellationRequested ? "Cancellation Requested" : "Cancellation Details"}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {order.cancelReason ? <Detail label="Reason" value={order.cancelReason} /> : null}
        {order.cancelledAt ? (
          <>
            <Detail label="Cancelled At" value={formatDateTime(order.cancelledAt)} />
            <Detail label="Cancelled By" value={humanize(order.cancelledByType) || "—"} />
          </>
        ) : null}
        {cancellationRequested ? (
          <div className="flex flex-wrap gap-2 border-t pt-4">
            <Button type="button" size="sm" onClick={() => setDecision("APPROVE")}>
              <Check className="mr-2 h-4 w-4" /> Approve cancellation
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setDecision("REJECT")}>
              Reject cancellation
            </Button>
          </div>
        ) : null}
      </CardContent>
      <Dialog open={decision !== null} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{decision === "APPROVE" ? "Approve cancellation?" : "Reject cancellation?"}</DialogTitle>
            <DialogDescription>
              {decision === "APPROVE"
                ? "Depending on delivery status, this may cancel immediately or initiate a Delhivery RTO."
                : "The cancellation request will be rejected and the order can continue processing."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="cancellation-decision-remark">Remark (optional)</Label>
            <Textarea
              id="cancellation-decision-remark"
              value={remark}
              onChange={(event) => setRemark(event.target.value)}
              maxLength={2000}
              rows={4}
              placeholder={decision === "APPROVE"
                ? "Customer cancellation approved by admin"
                : "Explain why the cancellation was rejected"}
              disabled={submitting}
            />
            <p className="text-right text-xs text-muted-foreground">{remark.length}/2000</p>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeDialog} disabled={submitting}>Back</Button>
            <Button
              type="button"
              variant={decision === "REJECT" ? "outline" : "default"}
              onClick={() => void submitDecision()}
              disabled={submitting}
            >
              {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {decision === "APPROVE" ? "Approve cancellation" : "Reject cancellation"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={cn("mt-1 break-words font-medium", mono ? "font-mono text-[13px]" : "text-sm")}>{value}</p>
    </div>
  )
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  )
}
