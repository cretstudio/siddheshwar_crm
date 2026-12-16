"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArchiveAccessDialog, useArchiveAccess } from "@/components/orders/archive-access";
import { FulfillmentAssignmentFields } from "@/components/orders/fulfillment-assignment-fields";
import {
  Archive,
  Building2,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FileX2,
  Gift,
  Loader2,
  MonitorSmartphone,
  MoreHorizontal,
  PackagePlus,
  RefreshCw,
  Search,
  ShoppingBag,
  Store,
  Trash2,
  Truck,
  X,
  Zap,
} from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { useAppSelector } from "@/hooks/use-redux";
import { useApi } from "@/hooks/use-api";
import { useFilterPrefs } from "@/hooks/use-filter-prefs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePresetControl } from "@/components/date-preset-control";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiFetch, apiFetchDeduped } from "@/lib/api-client";
import { API_ROUTES } from "@/lib/api-routes";
import { formatDisplayDate } from "@/lib/date";
import { isSuperAdminUser } from "@/lib/store/auth-slice";
import { buildCreateFulfillmentPayload, getOrderFulfillmentState, needsOrderFulfillment } from "@/lib/order-fulfillment";
import { getOrderLeadSourceIds, type LeadSourceOrderLike } from "@/lib/lead-source";
import { formatOrderPhone } from "@/lib/order-phone-display";
import {
  filterOrdersBySalesChannel,
  normalizeOrderSalesChannel,
  paginateOrdersBySalesChannel,
} from "@/lib/order-sales-channel";
import { downloadShipmentLabel } from "@/lib/shipment-label";
import { completeStorePickupFulfillment } from "@/lib/store-pickup";
import {
  buildOrdersCsv,
  fetchAllMatchingOrders,
  ordersQueryParams,
} from "@/lib/orders-csv-export";
import { filterWorkbookRows } from "@/lib/filter-workbook-rows";
import {
  ORDER_PAYMENT_FILTER_OPTIONS,
  ORDER_STATUS_FILTER_OPTIONS,
  deliveryTypeValue,
  normalizePaymentFilter,
  normalizeOrderPaymentStatus,
  type ApiOrderStatusFilter,
  type ApiPaymentStatusFilter,
  type DeliveryTypeFilter,
  type OrderPaymentDisplayStatus,
} from "@/lib/orders-filter-contract";
import {
  getOrderDateRange,
  type OrderDatePreset,
} from "@/lib/orders-date-filter";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";

type OrderSource = "ONLINE" | "POS_BILLING" | "IN_STORE_ENTRY";
type OrdersStats = {
  totalOrders: number;
  onlineOrders: number;
  offlineOrders: number;
  totalRevenue: number;
  onlineRevenue: number;
  offlineRevenue: number;
};
type OrderStatus =
  | "PENDING"
  | "PLACED"
  | "CONFIRMED"
  | "CANCELLATION_REQUESTED"
  | "PROCESSING"
  | "PACKED"
  | "SHIPPED"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "COMPLETED"
  | "CANCELLED"
  | "RETURN_REQUESTED"
  | "RETURNED"
  | "PARTIALLY_RETURNED"
  | "EXCHANGED"
  | "REFUNDED";

type BackendOrderItem = {
  id?: string;
  quantity?: number | string;
  price?: string | number;
  giftWrap?: boolean;
  productSnapshot?: { productName?: string; productVariantSKU?: string };
  productVariant?: {
    sku?: string;
    sellingPrice?: string | number;
    product?: { name?: string };
  };
};

type BackendOrder = {
  id: string;
  orderNumber: string;
  customer?: {
    id?: string;
    fullName?: string;
    phone?: string;
    email?: string | null;
  };
  subTotal?: string | number;
  discountAmount?: string | number;
  taxAmount?: string | number;
  deliveryAmount?: string | number;
  grandTotal?: string | number;
  walletAmount?: string | number;
  totalQuantity?: number;
  paymentStatus?: string;
  paymentType?: string;
  orderStatus?: string;
  isCorporateBilling?: boolean | null;
  corporateBilling?: object | null;
  is2HoursDelivery?: boolean | string;
  fulfillmentMethod?: string | null;
  leadSourceId?: string | null;
  leadSourceIds?: string[] | null;
  leadSource?: { id?: string | null } | Array<{ id?: string | null }> | null;
  salesRepresentativeId?: string | null;
  salesRepresentative?: { id?: string | null } | null;
  bankAccountId?: string | null;
  bankAccountTransactions?: Array<{ bankAccountId?: string | null; bankAccount?: { id?: string | null } | null }>;
  shippingAddress?: Record<string, unknown>;
  salesChannels?: string | null;
  createdAt: string;
  deletedAt?: string | null;
  items?: BackendOrderItem[];
  payments?: {
    id?: string;
    amount?: string | number;
    paymentMethod?: string;
    paymentType?: string;
    status?: string;
    bankAccountId?: string | null;
  }[];
  shipments?: unknown[];
  [key: string]: any;
};

type SourceDetails =
  | {
      source: "ONLINE";
      shippingAddress: string;
      trackingNumber: string;
      deliveryStatus: string;
    }
  | { source: "POS_BILLING"; cashier: string; counterSale: string }
  | { source: "IN_STORE_ENTRY"; manualEntry: string; employee: string };

type UnifiedOrder = {
  id: string;
  orderNumber: string;
  customerName: string;
  mobileNumber: string;
  amount: number;
  paymentMethod: string;
  paymentMethods?: string[];
  paymentType: string;
  paymentStatus: OrderPaymentDisplayStatus;
  orderStatus: OrderStatus;
  deliveryStatus: string;
  salesChannels: string;
  orderDate: string;
  orderDateTime: string;
  deletedAt: string;
  note: string;
  itemsCount: number;
  hasGiftWrap: boolean;
  isCorporateBilling: boolean;
  is2HoursDelivery: boolean;
  fulfillmentMethod: string;
  isSplitPayment: boolean;
  details: SourceDetails;
  items: { name: string; sku: string; quantity: number; price: number }[];
  subTotal: number;
  discountAmount: number;
  taxAmount: number;
  deliveryAmount: number;
  walletAmount: number;
  rawOrder?: BackendOrder;
  leadSourceIds?: string[];
  salesRepresentativeId?: string;
  bankAccountId: string;
};

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
// All date/time helpers pin to Asia/Kolkata (IST, UTC+5:30) so dates and times
// are always shown in Indian Standard Time regardless of where the browser is.
const IST_TZ = "Asia/Kolkata";

// Converts a full ISO timestamp (e.g. "2026-10-26T22:22:00Z") to a YYYY-MM-DD
// string in IST. Using .slice(0,10) on a UTC ISO string gives the wrong date
// for orders placed between 00:00-05:29 IST because UTC is still on the
// previous calendar day during those hours.
const toISTDateStr = (isoString: string): string => {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return isoString.slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
};

const formatDate = (value: string) => {
  // value is a plain YYYY-MM-DD string (no time component).
  // Parse it as noon IST so it never rolls over to the previous or next day.
  const d = new Date(`${value}T12:00:00+05:30`);
  if (isNaN(d.getTime())) return value;
  return formatDisplayDate(value);
};
const formatTime = (isoString: string) => {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: IST_TZ,
  }).format(d);
};
const paymentStyles: Record<OrderPaymentDisplayStatus, string> = {
  PAID: "border-emerald-200 bg-emerald-50 text-emerald-700",
  PENDING: "border-amber-200 bg-amber-50 text-amber-700",
  PAYMENT_INITIALIZED: "border-amber-200 bg-amber-50 text-amber-700",
  PAYMENT_AUTHORIZED: "border-blue-200 bg-blue-50 text-blue-700",
  PAYMENT_CAPTURED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  FAILED: "border-rose-200 bg-rose-50 text-rose-700",
  REFUND_INITIATED: "border-orange-200 bg-orange-50 text-orange-700",
  PARTIALLY_REFUNDED: "border-violet-200 bg-violet-50 text-violet-700",
  REFUNDED: "border-sky-200 bg-sky-50 text-sky-700",
  REFUND_FAILED: "border-rose-200 bg-rose-50 text-rose-700",
};
const orderStyles: Record<OrderStatus, string> = {
  PENDING: "border-amber-200 bg-amber-50 text-amber-700",
  PLACED: "border-blue-200 bg-blue-50 text-blue-700",
  CONFIRMED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  CANCELLATION_REQUESTED: "border-orange-200 bg-orange-50 text-orange-700",
  PROCESSING: "border-violet-200 bg-violet-50 text-violet-700",
  PACKED: "border-cyan-200 bg-cyan-50 text-cyan-700",
  SHIPPED: "border-cyan-200 bg-cyan-50 text-cyan-700",
  OUT_FOR_DELIVERY: "border-cyan-200 bg-cyan-50 text-cyan-700",
  DELIVERED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  COMPLETED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  CANCELLED: "border-rose-200 bg-rose-50 text-rose-700",
  RETURN_REQUESTED: "border-orange-200 bg-orange-50 text-orange-700",
  RETURNED: "border-rose-200 bg-rose-50 text-rose-700",
  PARTIALLY_RETURNED: "border-orange-200 bg-orange-50 text-orange-700",
  EXCHANGED: "border-violet-200 bg-violet-50 text-violet-700",
  REFUNDED: "border-sky-200 bg-sky-50 text-sky-700",
};
const pageSizeOptions = [10, 20, 50, 100];
const humanize = (value: string) =>
  value
    .toLowerCase()
    .split("_")
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(" ");
// The orders endpoint reports the total either flat (`total`/`totalCount`) or
// nested under `pagination`. Read every known shape so pagination works
// regardless of the response envelope, and return null when it is absent.
const readTotalOrders = (data: any) => {
  const candidates = [
    data?.pagination?.totalItems,
    data?.pagination?.total,
    data?.totalItems,
    data?.totalCount,
    data?.count,
    data?.total,
  ];
  for (const candidate of candidates) {
    if (candidate === undefined || candidate === null || candidate === "") continue;
    const value = Number(candidate);
    if (Number.isFinite(value) && value >= 0) return value;
  }
  return null;
};
type SalesChannelFilter = "online" | "offline";

const SALE_CHANNEL_OPTIONS: { value: SalesChannelFilter; label: string }[] = [
  { value: "online", label: "Online" },
  { value: "offline", label: "Offline" },
];

// The documented query enum is narrower than the statuses a row can carry, so
// anything outside it must not be sent or the request is rejected.
const API_ORDER_STATUS = new Set<string>(ORDER_STATUS_FILTER_OPTIONS.map((option) => option.value));
const API_DELIVERY_STATUSES = [
  "NOT_CREATED",
  "READY_TO_SHIP",
  "PACKED",
  "PICKUP_SCHEDULED",
  "PICKED_UP",
  "SHIPPED",
  "IN_TRANSIT",
  "OUT_FOR_DELIVERY",
  "DELIVERY_ATTEMPT_FAILED",
  "RETURNING_TO_SELLER",
  "RETURNED_TO_SELLER",
  "DELIVERED",
  "CANCELLED",
  "FAILED",
] as const;
type ApiDeliveryStatus = (typeof API_DELIVERY_STATUSES)[number];
const VALID_ORDER_STATUSES = new Set<string>([
  "PENDING",
  "PLACED",
  "CONFIRMED",
  "CANCELLATION_REQUESTED",
  "PROCESSING",
  "PACKED",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "COMPLETED",
  "CANCELLED",
  "RETURN_REQUESTED",
  "RETURNED",
  "PARTIALLY_RETURNED",
  "EXCHANGED",
  "REFUNDED",
]);
const normalizeOrderStatus = (value?: string): OrderStatus => {
  const v = (value || "PENDING").toUpperCase();
  return (VALID_ORDER_STATUSES.has(v) ? v : "PENDING") as OrderStatus;
};
const formatShippingAddress = (address?: Record<string, unknown>) => {
  if (!address) return "—";
  const parts = [
    address.addressLine1,
    address.addressLine2,
    address.city,
    address.state,
    address.postalCode,
    address.country,
  ].filter((value) => value && String(value).trim());
  return parts.length > 0
    ? parts.join(", ")
    : String(address.customerName || address.fullName || "") || "—";
};
const hasCorporateBilling = (order: Pick<BackendOrder, "isCorporateBilling" | "corporateBilling">) =>
  order.isCorporateBilling ?? Boolean(order.corporateBilling);

const mapBackendOrder = (order: BackendOrder): UnifiedOrder => {
  const customerName =
    order.customer?.fullName ||
    String(order.shippingAddress?.customerName || "") ||
    String(order.shippingAddress?.fullName || "") ||
    "Walk-in Customer";
  const rawMobileNumber =
    order.customer?.phone ||
    String(order.shippingAddress?.mobileNumber || "") ||
    String(order.shippingAddress?.phone || "");
  const mobileNumber = formatOrderPhone(rawMobileNumber) || "\u2014";
  const items = (order.items || []).map((item) => ({
    name:
      item.productSnapshot?.productName ||
      item.productVariant?.product?.name ||
      item.productVariant?.sku ||
      "Product",
    sku: item.productSnapshot?.productVariantSKU || item.productVariant?.sku || "",
    quantity: Number(item.quantity) || 0,
    price: Number(item.price) || Number(item.productVariant?.sellingPrice) || 0,
  }));
  const itemsCount =
    Number(order.totalQuantity) ||
    items.reduce((sum, item) => sum + item.quantity, 0);
  const orderStatus = normalizeOrderStatus(order.orderStatus);
  const salesChannel = normalizeOrderSalesChannel(order.salesChannels);
  const isOffline = salesChannel === "offline";
  // Orders can carry several payment rows (e.g. wallet + cash). Keep the first
  // method for status logic, but remember every distinct method for display.
  const paymentMethods = Array.from(
    new Set(
      (order.payments || [])
        .map((payment) =>
          String(payment?.paymentMethod || payment?.paymentType || "")
            .trim()
            .toUpperCase(),
        )
        .filter(Boolean),
    ),
  );
  const paymentMethod = paymentMethods[0] || "—";
  const paymentType = String(
    order.paymentType || order.payments?.[0]?.paymentType || "",
  ).toUpperCase();
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    customerName,
    mobileNumber,
    amount: Number(order.grandTotal) || 0,
    paymentMethod,
    paymentMethods,
    paymentType,
    paymentStatus: normalizeOrderPaymentStatus(order.paymentStatus),
    orderStatus,
    deliveryStatus: String(order.deliveryStatus || ""),
    salesChannels: salesChannel || "",
    orderDate: toISTDateStr(order.createdAt || ""),
    orderDateTime: order.createdAt || "",
    deletedAt: String(order.deletedAt || ""),
    note: String(order.staffNote || ""),
    itemsCount,
    hasGiftWrap: Boolean(
      (order.items || []).some((item) => item.giftWrap === true),
    ),
    isCorporateBilling: hasCorporateBilling(order),
    is2HoursDelivery:
      order.is2HoursDelivery === true || order.is2HoursDelivery === "true",
    fulfillmentMethod: String(order.fulfillmentMethod || "").toUpperCase(),
    isSplitPayment: order.isSplitPayment === true,
    leadSourceIds: getOrderLeadSourceIds(order as unknown as LeadSourceOrderLike),
    salesRepresentativeId: String(order.salesRepresentativeId || order.salesRepresentative?.id || ""),
    bankAccountId: String(
      order.bankAccountId ||
      order.payments?.find((payment) => payment.bankAccountId)?.bankAccountId ||
      order.bankAccountTransactions?.find((transaction) => transaction.bankAccountId || transaction.bankAccount?.id)?.bankAccountId ||
      order.bankAccountTransactions?.find((transaction) => transaction.bankAccount?.id)?.bankAccount?.id ||
      "",
    ),
    details: isOffline
      ? {
          source: "POS_BILLING",
          cashier: "POS checkout",
          counterSale: "Main counter",
        }
      : {
          source: "ONLINE",
          shippingAddress: formatShippingAddress(order.shippingAddress),
          trackingNumber: "—",
          deliveryStatus: humanize(orderStatus),
        },
    items,
    subTotal: Number(order.subTotal) || 0,
    discountAmount: Number(order.discountAmount) || 0,
    taxAmount: Number(order.taxAmount) || 0,
    deliveryAmount: Number(order.deliveryAmount) || 0,
    walletAmount: Number(order.walletAmount) || 0,
    rawOrder: order,
  };
};
const getLocalOrders = (): UnifiedOrder[] => {
  type StoredOrder = {
    id: string;
    orderNumber: string;
    source: "POS_BILLING" | "IN_STORE";
    createdAt: string;
    customer: { name: string; mobileNumber: string };
    employee: string;
    products: { quantity: number }[];
    payment: { method: string };
    total: number;
    corporateBilling?: BackendOrder["corporateBilling"];
  };
  const stored = JSON.parse(
    window.localStorage.getItem("ln-created-orders") || "[]",
  ) as StoredOrder[];
  return stored.map((order) => ({
    id: order.id,
    orderNumber: order.orderNumber,
    customerName: order.customer.name,
    mobileNumber: order.customer.mobileNumber,
    amount: order.total,
    paymentMethod: order.payment.method,
    paymentType: "POS",
    paymentStatus: "PAID",
    orderStatus: "COMPLETED",
    deliveryStatus: "",
    // Locally recorded orders are counter sales, so their source is offline.
    salesChannels: "offline",
    orderDate: toISTDateStr(order.createdAt),
    orderDateTime: order.createdAt,
    deletedAt: "",
    note: "",
    itemsCount: order.products.reduce(
      (sum, product) => sum + product.quantity,
      0,
    ),
    hasGiftWrap: false,
    isCorporateBilling: Boolean(order.corporateBilling),
    is2HoursDelivery: false,
    fulfillmentMethod: "",
    isSplitPayment: false,
    leadSourceIds: [],
    salesRepresentativeId: "",
    bankAccountId: "",
    details:
      order.source === "POS_BILLING"
        ? {
            source: "POS_BILLING",
            cashier: order.employee,
            counterSale: "POS checkout",
          }
        : {
            source: "IN_STORE_ENTRY",
            manualEntry: "Manual in-store sale",
            employee: order.employee,
          },
    items: [],
    subTotal: 0,
    discountAmount: 0,
    taxAmount: 0,
    deliveryAmount: 0,
    walletAmount: 0,
  }));
};

export default function OrdersPage() {
  const { toast } = useToast();
  const archivePage = usePathname() === "/orders/archive";
  const router = useRouter();
  const authUser = useAppSelector((state) => state.auth.user);
  const isSuperAdmin = isSuperAdminUser(authUser);
  const archiveMode = archivePage;
  const { archiveKey: sessionArchiveKey, lock } = useArchiveAccess();
  const archiveKey = archiveMode ? sessionArchiveKey : "";
  const [archivePrompt, setArchivePrompt] = useState(false);
  const [archivedOrder, setArchivedOrder] = useState<UnifiedOrder | null>(null);
  useEffect(() => { if (!archiveKey || !isSuperAdmin) setArchivedOrder(null); }, [archiveKey, isSuperAdmin]);
  const [archiveStats, setArchiveStats] = useState<OrdersStats | null>(null);
  const route = archiveMode ? "/orders/archive" : "/orders";
  const defaultDatePreset: OrderDatePreset = archiveMode ? "allTime" : "today";
  const [datePreset, setDatePreset] = useFilterPrefs<OrderDatePreset>(
    route,
    "datePreset",
    defaultDatePreset,
  );
  const [startDate, setStartDate] = useFilterPrefs(route, "startDate", "");
  const [endDate, setEndDate] = useFilterPrefs(route, "endDate", "");
  const presetRange = getOrderDateRange(datePreset);
  const effectiveStartDate =
    datePreset === "customRange" || datePreset === "singleDay" ? startDate : presetRange?.startDate || "";
  const effectiveEndDate =
    datePreset === "customRange" || datePreset === "singleDay" ? endDate : presetRange?.endDate || "";
  const statsParams = new URLSearchParams();
  if (effectiveStartDate) statsParams.set("startDate", effectiveStartDate);
  if (effectiveEndDate) statsParams.set("endDate", effectiveEndDate);
  const statsUrl = statsParams.size
    ? `${API_ROUTES.orders.stats}?${statsParams.toString()}`
    : API_ROUTES.orders.stats;
  const {
    data: stats,
    loading: statsLoading,
    error: statsError,
    refetch: refetchStats,
  } = useApi<OrdersStats>(statsUrl, undefined, !archiveMode);
  const [orders, setOrders] = useState<UnifiedOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [usingLocalFallback, setUsingLocalFallback] = useState(false);
  const [search, setSearch] = useFilterPrefs(route, "search", "");
  const [storedPaymentStatus, setStoredPaymentStatus] = useFilterPrefs(route, "paymentStatus", "ALL");
  const paymentStatus = normalizePaymentFilter(storedPaymentStatus);
  const setPaymentStatus = (value: "ALL" | ApiPaymentStatusFilter) => setStoredPaymentStatus(value);
  const [storedOrderStatus, setStoredOrderStatus] = useFilterPrefs(route, "orderStatus", "ALL");
  const orderStatus = API_ORDER_STATUS.has(storedOrderStatus)
    ? storedOrderStatus as ApiOrderStatusFilter
    : "ALL";
  const setOrderStatus = (value: "ALL" | ApiOrderStatusFilter) => setStoredOrderStatus(value);
  const [deliveryStatus, setDeliveryStatus] = useFilterPrefs(route, "deliveryStatus", "ALL" as "ALL" | ApiDeliveryStatus);
  const [deliveryType, setDeliveryType] = useFilterPrefs(route, "deliveryType", "ALL" as DeliveryTypeFilter);
  const [saleChannel, setSaleChannel] = useFilterPrefs(route, "saleChannel", "ALL" as "ALL" | "online" | "offline");
  const [needsFulfillment, setNeedsFulfillment] = useFilterPrefs(route, "needsFulfillment", false);
  const [corporateBillingOnly, setCorporateBillingOnly] = useFilterPrefs(route, "corporateBillingOnly", false);
  const [page, setPage] = useFilterPrefs(route, "page", 1);
  const [pageSize, setPageSize] = useFilterPrefs(route, "pageSize", 10);
  const [totalOrders, setTotalOrders] = useState(0);
  const [hasServerTotal, setHasServerTotal] = useState(false);
  const [exporting, setExporting] = useState(false);
  const exportInFlightRef = useRef(false);
  const lastRequestRef = useRef<string | null>(null);
  const requestVersion = useRef(0);
  const archiveRetryAt = useRef(0);
  useEffect(() => () => { requestVersion.current += 1; lastRequestRef.current = null; }, []);
  // The search term now reaches the API, so debounce it instead of requesting on
  // every keystroke.
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  useEffect(() => {
    // Clearing the box, including via Reset, has to apply immediately. Debouncing
    // it would fire one more request carrying the stale term first.
    if (!search) {
      setDebouncedSearch("");
      return;
    }
    const timer = window.setTimeout(() => setDebouncedSearch(search), 350);
    return () => window.clearTimeout(timer);
  }, [search]);
  // The footer select is the source of truth, but a stale cached value must
  // never be sent to the API.
  const viewCount = pageSizeOptions.includes(Number(pageSize))
    ? Number(pageSize)
    : 10;

  const matchesOrderFlags = useCallback((order: BackendOrder | UnifiedOrder) =>
    (!corporateBillingOnly || hasCorporateBilling(order)) &&
    (!needsFulfillment || needsOrderFulfillment(order)),
  [corporateBillingOnly, needsFulfillment]);

  const buildOrderParams = useCallback((targetPage?: number, targetPageSize?: number) =>
    ordersQueryParams({
      page: targetPage,
      itemPerPage: targetPageSize,
      search: debouncedSearch,
      paymentStatus: paymentStatus === "ALL" ? undefined : paymentStatus,
      orderStatus:
        orderStatus !== "ALL" && API_ORDER_STATUS.has(orderStatus)
          ? orderStatus
          : undefined,
      deliveryStatus: deliveryStatus === "ALL" ? undefined : deliveryStatus,
      is2HoursDelivery: deliveryTypeValue(deliveryType),
      salesChannel: !archiveMode && saleChannel !== "ALL" ? saleChannel : undefined,
      datePreset,
      startDate,
      endDate,
      archiveMode,
    }), [archiveMode, datePreset, debouncedSearch, deliveryStatus, deliveryType, endDate, orderStatus, paymentStatus, saleChannel, startDate]);

  const fetchMatchingOrders = useCallback((errorMessage: string) => {
    const endpoint = archiveMode ? API_ROUTES.orders.archive : API_ROUTES.orders.base;
    return fetchAllMatchingOrders<BackendOrder>(async (targetPage, targetPageSize) => {
      const params = buildOrderParams(targetPage, targetPageSize);
      const response = await apiFetch(`${endpoint}?${params}`, {
        ...(archiveMode ? { headers: { "X-Archive-Key": archiveKey } } : {}),
        cache: "no-store",
      });
      if (archiveMode && response.status === 429) archiveRetryAt.current = Date.now() + (Number(response.headers.get("Retry-After")) || 60) * 1000;
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.message || data?.error || errorMessage);
      const pages = [
        data?.pagination?.totalPages,
        data?.pagination?.pages,
        data?.totalPages,
        data?.pages,
        data?.pageCount,
      ].map(Number).find((candidate) => Number.isFinite(candidate) && candidate > 0);
      return {
        items: Array.isArray(data?.orders) ? data.orders : [],
        pages,
        total: readTotalOrders(data),
      };
    }, 100);
  }, [archiveKey, archiveMode, buildOrderParams]);

  const loadOrders = useCallback(async (force = false) => {
    if (archiveMode && (!isSuperAdmin || !archiveKey)) {
      requestVersion.current += 1;
      setArchiveStats(null);
      setOrders([]);
      setTotalOrders(0);
      setHasServerTotal(true);
      setLoading(false);
      setLoadError(null);
      return;
    }
    if (archiveMode && Date.now() < archiveRetryAt.current) {
      setLoading(false);
      setLoadError(`Too many archive requests. Try again in ${Math.ceil((archiveRetryAt.current - Date.now()) / 1000)} seconds.`);
      return;
    }
    const localSaleChannel = archiveMode ? saleChannel : "ALL";
    const params = buildOrderParams(page, viewCount);
    const endpoint = archiveMode ? API_ROUTES.orders.archive : API_ROUTES.orders.base;
    const url = `${endpoint}?${params.toString()}`;
    const requestKey = `${url}#salesChannel=${saleChannel}#needsFulfillment=${needsFulfillment}#corporateBillingOnly=${corporateBillingOnly}`;
    if (!force && lastRequestRef.current === requestKey) return;
    lastRequestRef.current = requestKey;
    const version = ++requestVersion.current;
    setLoading(true);
    setLoadError(null);
    try {
      if (localSaleChannel !== "ALL" || needsFulfillment || corporateBillingOnly) {
        const allOrders = await fetchMatchingOrders("Failed to load orders");
        if (version !== requestVersion.current) return;
        const matchingOrders = allOrders.filter(matchesOrderFlags).map(mapBackendOrder);
        const paginatedOrders = paginateOrdersBySalesChannel(
          matchingOrders,
          localSaleChannel,
          page,
          viewCount,
        );
        setOrders(paginatedOrders.items);
        setHasServerTotal(true);
        setTotalOrders(paginatedOrders.total);
        if (archiveMode) {
          const filteredOrders = filterOrdersBySalesChannel(matchingOrders, saleChannel);
          const revenue = filteredOrders.reduce((sum, order) => sum + order.amount, 0);
          setArchiveStats({
            totalOrders: filteredOrders.length,
            onlineOrders: saleChannel === "online" ? filteredOrders.length : 0,
            offlineOrders: saleChannel === "offline" ? filteredOrders.length : 0,
            totalRevenue: revenue,
            onlineRevenue: saleChannel === "online" ? revenue : 0,
            offlineRevenue: saleChannel === "offline" ? revenue : 0,
          });
        }
        setUsingLocalFallback(false);
        return;
      }

      const response = await apiFetchDeduped(
        url,
        archiveMode ? { headers: { "X-Archive-Key": archiveKey }, cache: "no-store" } : undefined,
      );
      const data = await response.json().catch(() => ({}));
      if (version !== requestVersion.current) return;
      if (archiveMode && response.status === 429) archiveRetryAt.current = Date.now() + (Number(response.headers.get("Retry-After")) || 60) * 1000;
      if (!response.ok)
        throw new Error(
          data?.message || data?.error || "Failed to load orders",
        );
      const list = Array.isArray(data.orders) ? data.orders : [];
      setOrders(list.map(mapBackendOrder));
      const total = readTotalOrders(data);
      setHasServerTotal(total !== null);
      setTotalOrders(total ?? list.length);
      if (archiveMode) {
        const archiveStatistics = data?.statistics;
        setArchiveStats({
          totalOrders: total ?? list.length,
          onlineOrders: Number(archiveStatistics?.onlineOrders) || 0,
          offlineOrders: Number(archiveStatistics?.offlineOrders) || 0,
          totalRevenue: Number(archiveStatistics?.totalRevenue) || 0,
          onlineRevenue: Number(archiveStatistics?.onlineRevenue) || 0,
          offlineRevenue: Number(archiveStatistics?.offlineRevenue) || 0,
        });
      }
      setUsingLocalFallback(false);
    } catch (error) {
      if (version !== requestVersion.current) return;
      lastRequestRef.current = null;
      if (archiveMode) {
        setOrders([]);
        setTotalOrders(0);
        setHasServerTotal(true);
        setUsingLocalFallback(false);
        setArchiveStats(null);
        setLoadError(
          error instanceof Error ? error.message : "Failed to load archived orders",
        );
        return;
      }
      const paginatedOrders = paginateOrdersBySalesChannel(
        getLocalOrders().filter(matchesOrderFlags),
        saleChannel,
        page,
        viewCount,
      );
      setOrders(paginatedOrders.items);
      setHasServerTotal(true);
      setTotalOrders(paginatedOrders.total);
      setUsingLocalFallback(true);
      setLoadError(
        error instanceof Error ? error.message : "Failed to load orders",
      );
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [archiveKey, archiveMode, buildOrderParams, corporateBillingOnly, fetchMatchingOrders, isSuperAdmin, matchesOrderFlags, needsFulfillment, page, saleChannel, viewCount]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    if (isSuperAdmin) return;
    lock();
    setArchiveStats(null);
  }, [isSuperAdmin]);

  const reloadOrders = () => {
    void loadOrders(true);
    if (!archiveMode) refetchStats();
  };

  const exportOrders = async () => {
    if (exportInFlightRef.current) return;
    if ((datePreset === "customRange" || datePreset === "singleDay") && (!startDate || !endDate)) {
      toast({
        title: "Select a date range",
        description: "Choose both dates before exporting orders.",
        variant: "destructive",
      });
      return;
    }

    exportInFlightRef.current = true;
    setExporting(true);
    try {
      let file: Blob | null;
      let filename: string;
      if (archiveMode) {
        const allOrders = await fetchMatchingOrders("Failed to export orders");
        const exportableOrders = filterOrdersBySalesChannel(allOrders, saleChannel).filter(matchesOrderFlags);
        file = exportableOrders.length
          ? new Blob(["\uFEFF", buildOrdersCsv(exportableOrders)], { type: "text/csv;charset=utf-8" })
          : null;
        const rangeLabel = datePreset === "allTime"
          ? "all-time"
          : effectiveStartDate && effectiveEndDate
            ? `${effectiveStartDate}-to-${effectiveEndDate}`
            : datePreset;
        filename = `archived-orders-${rangeLabel}.csv`;
      } else {
        const params = buildOrderParams().toString();
        const endpoint = API_ROUTES.orders.export;
        const response = await apiFetch(params ? `${endpoint}?${params}` : endpoint, {
          method: "GET",
          cache: "no-store",
        });
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          throw new Error(data?.message || data?.error || "Failed to export orders");
        }
        file = await response.blob();
        filename = response.headers.get("content-disposition")?.match(/filename="([^"]+\.xlsx)"/i)?.[1] || "orders.xlsx";

        // The workbook endpoint does not accept the two filters applied in the browser.
        if (needsFulfillment || corporateBillingOnly) {
          const allOrders = await fetchMatchingOrders("Failed to apply order filters to the export");
          const orderNumbers = new Set(allOrders.filter(matchesOrderFlags).map((order) => order.orderNumber));
          file = orderNumbers.size ? await filterWorkbookRows(file, "Order Code", (code) => orderNumbers.has(code)) : null;
        }
      }

      if (!file) {
        toast({ title: "No orders to export", description: "No orders match the selected filters." });
        return;
      }

      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      toast({ title: "Orders exported" });
    } catch (error) {
      toast({
        title: "Unable to export orders",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      exportInFlightRef.current = false;
      setExporting(false);
    }
  };

  // The user-chosen view count is remembered, so every page change re-requests
  // with the same itemPerPage. Clamp the page when the server total shrinks.
  useEffect(() => {
    if (!hasServerTotal) return;
    const maxPage = Math.max(1, Math.ceil(totalOrders / viewCount));
    if (page > maxPage) setPage(maxPage);
  }, [hasServerTotal, totalOrders, viewCount, page, setPage]);

  const rows = orders;

  // Rows arrive pre-paginated from the API. Page count comes from the server
  // total; when the endpoint omits it, a full page means there is at least one
  // more.
  const totalPages = hasServerTotal
    ? Math.max(1, Math.ceil(totalOrders / viewCount))
    : orders.length >= viewCount
      ? page + 1
      : Math.max(1, page);
  const displayTotal = hasServerTotal ? totalOrders : orders.length;
  const activeSummary = [
    {
      label: "Total Orders",
      count: stats ? String(stats.totalOrders) : "—",
      amount: stats ? currency.format(stats.totalRevenue) : "—",
      icon: ShoppingBag,
      tone: "bg-slate-100 text-slate-700",
    },
    {
      label: "Online Orders",
      count: stats ? String(stats.onlineOrders) : "—",
      amount: stats ? currency.format(stats.onlineRevenue) : "—",
      icon: MonitorSmartphone,
      tone: "bg-blue-50 text-blue-700",
    },
    {
      label: "Offline Orders",
      count: stats ? String(stats.offlineOrders) : "—",
      amount: stats ? currency.format(stats.offlineRevenue) : "—",
      icon: Store,
      tone: "bg-amber-50 text-amber-700",
    },
  ];
  const summary = archiveMode
    ? activeSummary.map((item, index) => ({
        ...item,
        count: archiveStats
          ? String([archiveStats.totalOrders, archiveStats.onlineOrders, archiveStats.offlineOrders][index])
          : "—",
        amount: archiveStats
          ? currency.format([archiveStats.totalRevenue, archiveStats.onlineRevenue, archiveStats.offlineRevenue][index])
          : "—",
      }))
    : activeSummary;

  if (archiveMode && !isSuperAdmin) return <div className="p-6"><h1 className="text-xl font-semibold">Archive access restricted</h1><p className="mt-2 text-muted-foreground">Only SuperAdmins can view archived orders.</p><Button className="mt-4" variant="outline" onClick={() => router.push("/orders")}>Back to Orders</Button></div>;

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 pb-10 text-slate-950">
      <header className="flex flex-col gap-4 border-b border-slate-200 pb-6 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            {archiveMode ? "Order Archive" : "Orders"}
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Manage orders across all sales channels
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button
            type="button"
            variant="outline"
            onClick={() => void exportOrders()}
            disabled={exporting || loading || (archiveMode && !archiveKey)}
            className="h-10"
          >
            {exporting ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Download className="mr-2 h-4 w-4" />
            )}
            {exporting ? "Exporting all..." : archiveMode ? "Export CSV" : "Export Excel"}
          </Button>
          <DatePresetControl
            id="orders-date-preset"
            preset={datePreset}
            onPresetChange={(nextPreset) => {
              setDatePreset(nextPreset as OrderDatePreset);
              if ((nextPreset === "singleDay" || nextPreset === "customRange") && (!startDate || !endDate)) {
                const today = getOrderDateRange("today");
                setStartDate(today?.startDate || "");
                setEndDate(today?.endDate || "");
              }
              setPage(1);
            }}
            startDate={startDate}
            endDate={endDate}
            onRangeChange={(from, to) => {
              setStartDate(from);
              setEndDate(to);
              setPage(1);
            }}
          />
        </div>
      </header>

      {archiveMode && archiveKey && isSuperAdmin && archivedOrder && <ArchivedOrderDetails order={archivedOrder} onClose={() => setArchivedOrder(null)} />}

      {isSuperAdmin && <ArchiveAccessDialog
        open={archivePrompt || (archiveMode && !archiveKey)}
        onCancel={() => { setArchivePrompt(false); if (archiveMode) router.push("/orders"); }}
        onUnlocked={() => { setArchivePrompt(false); lastRequestRef.current = null; if (!archiveMode) router.push("/orders/archive"); }}
      />}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {summary.map((item) => (
          <SummaryCard key={item.label} {...item} loading={archiveMode ? loading : statsLoading} />
        ))}
      </div>

      {!archiveMode && statsError && (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 sm:flex-row sm:items-center sm:justify-between"
        >
          <p>Could not load order statistics ({statsError}).</p>
          <Button
            variant="outline"
            size="sm"
            disabled={statsLoading}
            onClick={refetchStats}
          >
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Retry
          </Button>
        </div>
      )}

      {usingLocalFallback && loadError && (
        <div className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 sm:flex-row sm:items-center sm:justify-between">
          <p>
            Could not load orders from the server ({loadError}). Showing locally
            created orders instead.
          </p>
          <Button variant="outline" size="sm" onClick={reloadOrders}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Retry
          </Button>
        </div>
      )}

      {archiveMode && loadError && (
        <div role="alert" className="flex flex-col gap-2 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 sm:flex-row sm:items-center sm:justify-between">
          <p>Could not load archived orders ({loadError}). Check the passcode and try again.</p>
          <Button variant="outline" size="sm" onClick={() => {
            lock();
            setLoadError(null);
          }}>
            Change passcode
          </Button>
        </div>
      )}

      <Card className="overflow-hidden border-slate-200 shadow-sm">
        {/* Header with Title and Search Input */}
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {archiveMode ? "Archived Orders" : "Order Management"}
            </h2>
            <p className="text-xs text-slate-500">
              {archiveMode ? "Deleted orders are available here as read-only records" : "Manage orders across all sales channels"}
            </p>
          </div>
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              type="search"
              name="order-search"
              autoComplete="off"
              data-1p-ignore
              data-lpignore="true"
              readOnly
              onFocus={(event) => { event.currentTarget.readOnly = false; }}
              onBlur={(event) => { event.currentTarget.readOnly = true; }}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search order ID, customer, phone..."
              className="h-9 pl-9 pr-4 text-xs"
            />
          </div>
        </div>

        {/* Filter Pills Bar */}
        <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-100 bg-slate-50/60 px-4 py-3 sm:px-5">
          <FilterPill
            label="Sales Channel"
            value={saleChannel}
            onValue={(value) => {
              setSaleChannel(value as "ALL" | "online" | "offline");
              setPage(1);
            }}
            options={[
              { value: "ALL", label: "All Channels" },
              ...SALE_CHANNEL_OPTIONS.map((option) => ({
                value: option.value,
                label: option.label,
              })),
            ]}
          />
          <FilterPill
            label="Payment Status"
            value={paymentStatus}
            onValue={(value) => {
              setPaymentStatus(value as "ALL" | ApiPaymentStatusFilter);
              setPage(1);
            }}
            options={[
              { value: "ALL", label: "Payment Status: All" },
              ...ORDER_PAYMENT_FILTER_OPTIONS,
            ]}
          />
          <FilterPill
            label="Order Status"
            value={orderStatus}
            onValue={(value) => {
              setOrderStatus(value as "ALL" | ApiOrderStatusFilter);
              setPage(1);
            }}
            options={[
              { value: "ALL", label: "Order Status: All" },
              ...ORDER_STATUS_FILTER_OPTIONS,
            ]}
          />
          <FilterPill
            label="Delivery Status"
            value={deliveryStatus}
            onValue={(value) => {
              setDeliveryStatus(value as "ALL" | ApiDeliveryStatus);
              setPage(1);
            }}
            options={[
              { value: "ALL", label: "Delivery Status: All" },
              ...API_DELIVERY_STATUSES.map((value) => ({
                value,
                label: humanize(value),
              })),
            ]}
          />
          <FilterPill
            label="Delivery Type"
            value={deliveryType}
            onValue={(value) => {
              setDeliveryType(value as DeliveryTypeFilter);
              setPage(1);
            }}
            options={[
              { value: "ALL", label: "All Delivery Types" },
              { value: "STANDARD", label: "Standard Delivery" },
              { value: "2HOURS", label: "2-Hour Delivery" },
            ]}
          />
          {!archiveMode && (
            <label className="flex h-8 cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50">
              <Checkbox
                checked={needsFulfillment}
                onCheckedChange={(checked) => {
                  setNeedsFulfillment(Boolean(checked));
                  setPage(1);
                }}
                aria-label="Show only orders that need fulfillment"
                className="h-4 w-4"
              />
              <span>Needs Fulfillment</span>
            </label>
          )}
          {!archiveMode && (
            <label className="flex h-8 cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50">
              <Checkbox
                checked={corporateBillingOnly}
                onCheckedChange={(checked) => {
                  setCorporateBillingOnly(checked === true);
                  setPage(1);
                }}
                aria-label="Show only orders with corporate billing"
                className="h-4 w-4"
              />
              <span>Corporate Billing</span>
            </label>
          )}
          {(search.trim() !== "" ||
            saleChannel !== "ALL" ||
            paymentStatus !== "ALL" ||
            orderStatus !== "ALL" ||
            deliveryStatus !== "ALL" ||
            deliveryType !== "ALL" ||
            needsFulfillment ||
            corporateBillingOnly ||
            datePreset !== defaultDatePreset) && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setSaleChannel("ALL");
                setPaymentStatus("ALL");
                setOrderStatus("ALL");
                setDeliveryStatus("ALL");
                setDeliveryType("ALL");
                setNeedsFulfillment(false);
                setCorporateBillingOnly(false);
                setDatePreset(defaultDatePreset);
                setStartDate("");
                setEndDate("");
                setPage(1);
              }}
              className="text-xs font-medium text-slate-500 underline-offset-4 hover:text-slate-800 hover:underline"
            >
              Reset all
            </button>
          )}
          {isSuperAdmin && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="ml-auto h-8 px-4"
              onClick={() => {
                if (archiveMode) { lock(); router.push("/orders"); }
                else setArchivePrompt(true);
              }}
            >
              <Archive className="mr-1.5 h-4 w-4" />
              {archiveMode ? "Back to Active Orders" : "Archive"}
            </Button>
          )}
        </div>

        {archiveMode && !archiveKey ? (
          <div className="flex min-h-48 flex-col items-center justify-center p-6 text-center">
            <Archive className="h-9 w-9 text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-700">Enter the archive passcode to continue</p>
            <p className="mt-1 text-xs text-slate-500">Archived orders are protected and available only to SuperAdmins.</p>
          </div>
        ) : loading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} className="h-10 w-full" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                    <TableHead>Date</TableHead>
                    <TableHead>Order ID / Customer</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Payment</TableHead>
                    <TableHead>Order Status</TableHead>
                    <TableHead>{archiveMode ? "Deleted" : "Staff Note"}</TableHead>
                    <TableHead className="text-right">{archiveMode ? "Access" : "Actions"}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((order) => (
                    <OrderRow
                      key={order.id}
                      order={order}
                      onView={() => archiveMode ? setArchivedOrder(order) : router.push(`/orders/${encodeURIComponent(order.id)}`)}
                      onReload={reloadOrders}
                      archived={archiveMode}
                    />
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="divide-y divide-slate-100 md:hidden">
              {rows.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  onView={() => archiveMode ? setArchivedOrder(order) : router.push(`/orders/${encodeURIComponent(order.id)}`)}
                  onReload={reloadOrders}
                  archived={archiveMode}
                />
              ))}
            </div>
          </>
        )}
        <Pagination
          page={page}
          totalPages={totalPages}
          total={displayTotal}
          pageSize={viewCount}
          onPage={setPage}
          onPageSize={setPageSize}
        />
      </Card>
    </div>
  );
}

function ArchivedOrderDetails({ order, onClose }: { order: UnifiedOrder; onClose: () => void }) {
  const payments = order.rawOrder?.payments || [];
  const totals = [
    ["Subtotal", order.subTotal],
    ["Discount", -order.discountAmount],
    ["Coupon discount", -(Number(order.rawOrder?.couponDiscountAmount) || 0)],
    ["Gift wrapping", (order.rawOrder?.items || []).reduce((sum, item) => sum + (Number((item as BackendOrderItem & { giftWrapCharge?: string | number }).giftWrapCharge) || 0), 0)],
    ["Tax", order.taxAmount],
    ["Delivery", order.deliveryAmount],
    ["Wallet applied", order.walletAmount],
    ["Grand total", order.amount],
  ] as const;
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
      <DialogHeader><DialogTitle>{order.orderNumber}</DialogTitle><DialogDescription>Archived order details. This record is read-only.</DialogDescription></DialogHeader>
      <div className="flex flex-wrap gap-2"><Badge variant="secondary">Archived</Badge><SourceBadge salesChannels={order.salesChannels} /><PaymentBadge status={order.paymentStatus} /><OrderBadge status={order.orderStatus} /></div>
      <div className="grid gap-4 text-sm sm:grid-cols-2">
        <section className="space-y-1 rounded-lg border p-3"><h3 className="font-semibold">Customer</h3><p>{order.customerName}</p><p>{order.mobileNumber}</p>{order.rawOrder?.customer?.email && <p className="break-all">{order.rawOrder.customer.email}</p>}</section>
        <section className="space-y-1 rounded-lg border p-3"><h3 className="font-semibold">Order information</h3><p>Created: {order.orderDate ? formatDate(order.orderDate) : "Unavailable"} {formatTime(order.orderDateTime)}</p><p>Deleted: {order.deletedAt ? `${formatDate(order.deletedAt.slice(0, 10))} ${formatTime(order.deletedAt)}` : "Unavailable"}</p>{order.deliveryStatus && <p>Delivery: {humanize(order.deliveryStatus)}</p>}</section>
      </div>
      <section className="space-y-2"><h3 className="text-sm font-semibold">Items ({order.items.length})</h3>
        {order.items.length ? <div className="overflow-x-auto rounded-lg border"><Table><TableHeader><TableRow><TableHead>Product / SKU</TableHead><TableHead className="text-right">Quantity</TableHead><TableHead className="text-right">Unit price</TableHead><TableHead className="text-right">Line total</TableHead></TableRow></TableHeader><TableBody>{order.items.map((item, index) => <TableRow key={index}><TableCell><p className="font-medium">{item.name}</p><p className="text-xs text-muted-foreground">{item.sku}</p></TableCell><TableCell className="text-right">{item.quantity}</TableCell><TableCell className="text-right">{currency.format(item.price)}</TableCell><TableCell className="text-right">{currency.format(item.price * item.quantity)}</TableCell></TableRow>)}</TableBody></Table></div> : <p className="text-sm text-muted-foreground">Item details were not included in the archive response.</p>}
      </section>
      <div className="grid gap-4 sm:grid-cols-2"><section className="space-y-2 rounded-lg border p-3"><h3 className="text-sm font-semibold">Payments</h3>{payments.length ? payments.map((payment, index) => <div key={payment.id || index} className="flex justify-between gap-3 text-sm"><span>{humanize(payment.paymentMethod || payment.paymentType || "Unknown")}<span className="block text-xs text-muted-foreground">{humanize(payment.status || "")}</span></span><span>{currency.format(Number(payment.amount) || 0)}</span></div>) : <p className="text-sm text-muted-foreground">No payment records included.</p>}</section>
        <section className="space-y-2 rounded-lg border p-3"><h3 className="text-sm font-semibold">Totals</h3>{totals.map(([label, amount]) => <div key={label} className={`flex justify-between gap-3 text-sm ${label === "Grand total" ? "border-t pt-2 font-semibold" : ""}`}><span>{label}</span><span>{currency.format(amount)}</span></div>)}</section>
      </div>
      {(order.rawOrder?.salesNote || order.note) && <section className="space-y-2 rounded-lg border p-3 text-sm"><h3 className="font-semibold">Notes</h3>{order.rawOrder?.salesNote && <p className="whitespace-pre-wrap break-words">Sales: {String(order.rawOrder.salesNote)}</p>}{order.note && <p className="whitespace-pre-wrap break-words">Staff: {order.note}</p>}</section>}
      <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Close</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}

function SummaryCard({
  label,
  count,
  amount,
  icon: Icon,
  tone,
  loading,
}: {
  label: string;
  count: string;
  amount: string;
  icon: typeof ShoppingBag;
  tone: string;
  loading: boolean;
}) {
  return (
    <Card className="relative border-slate-200 shadow-sm" aria-busy={loading}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <p className="text-sm font-medium text-slate-600">{label}</p>
          {loading ? <Skeleton className="h-7 w-12" /> : <p className="text-2xl font-semibold leading-none">{count}</p>}
        </div>
        {loading ? (
          <Skeleton className="mt-7 h-6 w-28" aria-label={`Loading ${label.toLowerCase()}`} />
        ) : (
          <p className="mt-7 text-lg font-semibold text-slate-900">{amount}</p>
        )}
        <span className={`absolute bottom-4 right-4 flex h-8 w-8 items-center justify-center rounded-lg ${tone}`}>
          <Icon className="h-4 w-4" />
        </span>
      </CardContent>
    </Card>
  );
}
function Filter({
  label,
  value,
  onValue,
  options,
}: {
  label: string;
  value: string;
  onValue: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="space-y-2">
      <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </Label>
      <Select value={value} onValueChange={onValue}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
function FilterPill({
  label,
  value,
  onValue,
  options,
}: {
  label: string;
  value: string;
  onValue: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  const active = value !== "ALL";
  const activeLabel = options.find((o) => o.value === value)?.label ?? label;
  return (
    <div className="w-fit">
      <Select value={value} onValueChange={onValue}>
        <SelectTrigger
          className={`h-8 w-auto gap-1 rounded-full border px-3 text-xs font-medium shadow-none ${
            active
              ? "border-blue-200 bg-blue-50 text-blue-700"
              : "border-slate-200 bg-white text-slate-600"
          }`}
        >
          <SelectValue>
            {active ? activeLabel : label}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
function SourceBadge({
  salesChannels,
}: {
  salesChannels?: string | null;
}) {
  const channel = normalizeOrderSalesChannel(salesChannels);
  const label = channel ? (channel === "offline" ? "Offline" : "Online") : "—";
  return (
    <Badge
      variant="outline"
      className={
        channel === "offline"
          ? "border-amber-200 bg-amber-50 text-amber-700"
          : channel === "online"
            ? "border-blue-200 bg-blue-50 text-blue-700"
            : "border-slate-200 bg-slate-50 text-slate-500"
      }
    >
      {label}
    </Badge>
  );
}
function PaymentBadge({ status }: { status: OrderPaymentDisplayStatus }) {
  return (
    <Badge variant="outline" className={paymentStyles[status]}>
      {humanize(status)}
    </Badge>
  );
}
function OrderBadge({ status }: { status: OrderStatus }) {
  return (
    <Badge variant="outline" className={orderStyles[status]}>
      {humanize(status)}
    </Badge>
  );
}
function OrderChips({ order }: { order: UnifiedOrder }) {
  if (!order.hasGiftWrap && !order.is2HoursDelivery && order.fulfillmentMethod !== "STORE_PICKUP") return null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5">
      {order.hasGiftWrap && (
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700">
          <Gift className="h-3 w-3" /> Gift
        </span>
      )}
      {order.is2HoursDelivery && (
        <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[11px] font-medium text-blue-700">
          <Clock className="h-3 w-3" /> 2h
        </span>
      )}
      {order.fulfillmentMethod === "STORE_PICKUP" && (
        <span className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-[11px] font-medium text-violet-700">
          <Store className="h-3 w-3" /> Store Pickup
        </span>
      )}
    </div>
  );
}

function PaymentModeBadge({ order }: { order: UnifiedOrder }) {
  const methods = (order.paymentMethods || []).filter(Boolean);
  const mode =
    methods.length > 1
      ? methods.map(humanize).join(" + ")
      : order.isSplitPayment
        ? "Split"
        : order.paymentMethod && order.paymentMethod !== "—"
          ? humanize(order.paymentMethod)
          : humanize(order.paymentType) || "—";
  return (
    <Badge
      variant="outline"
      className="border-slate-200 bg-slate-50 text-slate-700"
    >
      {mode}
    </Badge>
  );
}
function OrderActionsMenu({
  order,
  onView,
  onReload,
}: {
  order: UnifiedOrder;
  onView: () => void;
  onReload: () => void;
}) {
  const { toast } = useToast();
  const authUser = useAppSelector((state) => state.auth.user);
  const canDelete = isSuperAdminUser(authUser);
  const [deletePasscode, setDeletePasscode] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const deleteInFlight = useRef(false);
  const deleteRetryAt = useRef(0);
  const [downloadingLabel, setDownloadingLabel] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const fulfillmentState = getOrderFulfillmentState({
    ...order,
    shipments: order.rawOrder?.shipments,
  });
  const shipmentId = (
    (order.rawOrder?.shipments || []) as Array<{
      id?: string;
      isActive?: boolean;
    }>
  ).find((shipment) => shipment.isActive !== false && shipment.id)?.id;

  const runDownloadShipmentLabel = async () => {
    if (!shipmentId || downloadingLabel) return;
    setDownloadingLabel(true);
    try {
      await downloadShipmentLabel(String(shipmentId), order.orderNumber);
    } catch (error) {
      toast({
        title: "Could not download shipment label",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setDownloadingLabel(false);
    }
  };
  const runDelete = async () => {
    if (deleteInFlight.current || !canDelete) return;
    setDeleteError("");
    if (deletePasscode.length < 8 || deletePasscode.length > 128 || !deletePasscode.trim()) {
      setDeleteError("Enter the archive passcode (8-128 characters).");
      return;
    }
    if (Date.now() < deleteRetryAt.current) {
      setDeleteError(`Too many requests. Try again in ${Math.ceil((deleteRetryAt.current - Date.now()) / 1000)} seconds.`);
      return;
    }
    deleteInFlight.current = true;
    setDeleting(true);
    try {
      const response = await apiFetch(
        `${API_ROUTES.orders.base}/${order.id}`,
        { method: "DELETE", headers: { "X-Archive-Key": deletePasscode }, cache: "no-store" },
      );
      const data = await response.json().catch(() => ({}));
      if (response.status === 429) deleteRetryAt.current = Date.now() + (Number(response.headers.get("Retry-After")) || 60) * 1000;
      if (!response.ok)
        throw new Error(
          data?.message || data?.error || "Failed to delete order",
        );
      toast({
        title: "Order deleted",
        description: data?.message || `${order.orderNumber} was moved to Archive.`,
      });
      setDeletePasscode("");
      setConfirmDelete(false);
      onReload();
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : "Could not delete order.");
      toast({
        title: "Could not delete order",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      deleteInFlight.current = false;
      setDeleting(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          aria-label={`Actions for ${order.orderNumber}`}
        >
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onView}>
          <Eye className="mr-2 h-4 w-4" /> View
        </DropdownMenuItem>
        {fulfillmentState.canOpenShippingLabel && shipmentId && (
          <DropdownMenuItem
            disabled={downloadingLabel}
            onClick={() => void runDownloadShipmentLabel()}
          >
            {downloadingLabel ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Download className="mr-2 h-4 w-4 text-indigo-500" />
            )}
            Shipment Label
          </DropdownMenuItem>
        )}
        {canDelete && <>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="text-rose-600 focus:text-rose-700"
          onClick={() => { setDeletePasscode(""); setDeleteError(""); setConfirmDelete(true); }}
        >
          <Trash2 className="mr-2 h-4 w-4" />
          Delete
        </DropdownMenuItem>
        </>}
      </DropdownMenuContent>
      <AlertDialog
        open={confirmDelete}
        onOpenChange={(open) => { if (!open && !deleting) { setConfirmDelete(false); setDeletePasscode(""); setDeleteError(""); } }}
      >
        <AlertDialogContent>
          <form autoComplete="off" onSubmit={(event) => event.preventDefault()}>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete order?</AlertDialogTitle>
            <AlertDialogDescription>
              Move {order.orderNumber} to Archive? Enter the archive passcode to confirm deletion. This is available only to SuperAdmins.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor={`delete-passcode-${order.id}`}>Archive passcode</Label>
            <Input id={`delete-passcode-${order.id}`} type="password" name="order-deletion-passcode" autoComplete="new-password" data-1p-ignore data-lpignore="true" minLength={8} maxLength={128} value={deletePasscode} onChange={(event) => setDeletePasscode(event.target.value)} disabled={deleting} />
            {deleteError && <p role="alert" className="text-sm text-destructive">{deleteError}</p>}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel type="button" disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              type="button"
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleting || !canDelete || deletePasscode.length < 8 || !deletePasscode.trim()}
              onClick={(event) => {
                event.preventDefault();
                void runDelete();
              }}
            >
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete order
            </AlertDialogAction>
          </AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>
    </DropdownMenu>
  );
}
// ─── FulfillmentDialog ────────────────────────────────────────────────────────
type FulfillmentStep = "review" | "shipping";

function FulfillmentDialog({
  order,
  open,
  onClose,
  onCompleted,
}: {
  order: UnifiedOrder;
  open: boolean;
  onClose: () => void;
  onCompleted: () => void;
}) {
  const fulfillmentState = getOrderFulfillmentState({
    ...order,
    shipments: order.rawOrder?.shipments,
  });
  const [step, setStep] = useState<FulfillmentStep>(
    fulfillmentState.requiresDecision || fulfillmentState.isStorePickup ? "review" : "shipping",
  );
  const [width, setWidth] = useState("");
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const [salesRepresentativeId, setSalesRepresentativeId] = useState("");
  const [leadSourceIds, setLeadSourceIds] = useState<string[]>([]);
  const [bankAccountId, setBankAccountId] = useState("");
  const [action, setAction] = useState<"accept" | "reject" | "fulfill" | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (!open) return;
    setStep(fulfillmentState.requiresDecision || fulfillmentState.isStorePickup ? "review" : "shipping");
    setWidth("");
    setHeight("");
    setWeight("");
    setSalesRepresentativeId(String(order.rawOrder?.salesRepresentativeId || ""));
    setLeadSourceIds(getOrderLeadSourceIds(order.rawOrder || {}));
    setBankAccountId("");
  }, [fulfillmentState.isStorePickup, fulfillmentState.requiresDecision, open]);

  const buildPayload = () => buildCreateFulfillmentPayload({
    is2HoursDelivery: order.is2HoursDelivery,
    isStorePickup: fulfillmentState.isStorePickup,
    width: Number(width),
    height: Number(height),
    ...(weight ? { weight: Number(weight) } : {}),
    salesRepresentativeId,
    leadSourceIds,
    bankAccountId,
  });

  const completeStorePickup = async () => {
    if (fulfillmentState.isCod && !bankAccountId) {
      toast({
        title: "Bank account required",
        description: "This store pickup order does not include a bank account. Refresh the order and try again.",
        variant: "destructive",
      });
      return;
    }
    setAction("accept");
    try {
      const data = await completeStorePickupFulfillment({
        requiresAcceptance: fulfillmentState.requiresDecision,
        acceptOrder: async () => {
          const response = await apiFetch(
            `${API_ROUTES.orders.base}/admin/${encodeURIComponent(order.id)}/accept`,
            { method: "POST" },
          );
          const acceptData = await response.json().catch(() => ({}));
          if (!response.ok) {
            throw new Error(acceptData?.message || acceptData?.error || "Failed to accept order");
          }
        },
        createFulfillment: async () => {
          const response = await apiFetch(
            `${API_ROUTES.orders.base}/${encodeURIComponent(order.id)}/fulfillment`,
            { method: "POST", body: JSON.stringify(buildPayload()) },
          );
          const deliveryData = await response.json().catch(() => ({}));
          if (!response.ok) {
            throw new Error(deliveryData?.message || deliveryData?.error || "Failed to complete store pickup");
          }
          return deliveryData;
        },
      });
      toast({
        title: "Fulfillment completed",
        description: data?.message || `Fulfillment was created for ${order.orderNumber}.`,
      });
      onClose();
      onCompleted();
    } catch (error) {
      toast({
        title: "Could not create fulfillment",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setAction(null);
    }
  };

  const runDecision = async (decision: "accept" | "reject") => {
    setAction(decision);
    try {
      const response =
        decision === "accept"
          ? await apiFetch(
              `${API_ROUTES.orders.base}/admin/${encodeURIComponent(order.id)}/accept`,
              { method: "POST" },
            )
          : await apiFetch(
              `${API_ROUTES.orders.base}/${encodeURIComponent(order.id)}`,
              {
                method: "PATCH",
                body: JSON.stringify({ orderStatus: "CANCELLED" }),
              },
            );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          data?.message || data?.error || `Failed to ${decision} order`,
        );
      }
      toast({
        title: decision === "accept" ? "Order accepted" : "Order rejected",
        description:
          data?.message ||
          (decision === "accept"
            ? order.is2HoursDelivery
              ? `${order.orderNumber} is ready to start self delivery.`
              : `${order.orderNumber} is ready for shipping details.`
            : `${order.orderNumber} was rejected.`),
      });
      if (decision === "accept") {
        if (fulfillmentState.isStorePickup) {
          onClose();
          onCompleted();
        } else {
          setStep("shipping");
        }
      } else {
        onClose();
        onCompleted();
      }
    } catch (error) {
      toast({
        title:
          decision === "accept"
            ? "Could not accept order"
            : "Could not reject order",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setAction(null);
    }
  };

  const createFulfillment = async () => {
    const parsedWidth = Number(width);
    const parsedHeight = Number(height);
    const parsedWeight = weight ? Number(weight) : 0;
    if (
      !order.is2HoursDelivery &&
      (parsedWidth <= 0 || parsedHeight <= 0 || (weight && parsedWeight <= 0))
    ) return;
    setAction("fulfill");
    try {
      const response = await apiFetch(
        `${API_ROUTES.orders.base}/${encodeURIComponent(order.id)}/fulfillment`,
        {
          method: "POST",
          body: JSON.stringify(buildPayload()),
        },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          data?.message || data?.error || "Failed to create fulfillment",
        );
      }
      toast({
        title: order.is2HoursDelivery ? "Self delivery started" : "Fulfillment created",
        description:
          data?.message ||
          (order.is2HoursDelivery
            ? `${order.orderNumber} moved to Self Delivery.`
            : `Shipping was created for ${order.orderNumber}.`),
      });
      onClose();
      onCompleted();
    } catch (error) {
      toast({
        title: "Could not create fulfillment",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setAction(null);
    }
  };

  const closeFulfillmentDialog = () => {
    if (action !== null) return;
    onClose();
    if (step === "shipping" && fulfillmentState.requiresDecision) onCompleted();
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => {
      if (!nextOpen) closeFulfillmentDialog();
    }}>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            Create Fulfillment — {order.orderNumber}
          </DialogTitle>
          <DialogDescription>
            {fulfillmentState.isStorePickup
              ? "Review the store pickup. Accepting will create fulfillment and mark it as delivered."
              : step === "review"
              ? "Review the order before accepting or rejecting this cash-on-delivery order."
              : order.is2HoursDelivery
                ? "Start manual fulfillment. This order will move to the Self Delivery queue."
                : "Enter package dimensions to create the Delhivery fulfillment."}
          </DialogDescription>
        </DialogHeader>

        {!fulfillmentState.isStorePickup && <div
          role="status"
          aria-label="Fulfillment progress"
          className="grid grid-cols-2 overflow-hidden rounded-lg border border-slate-200 text-xs font-semibold"
        >
          <span
            className={`px-3 py-2 text-center ${
              step === "review"
                ? "bg-emerald-600 text-white"
                : "bg-emerald-50 text-emerald-700"
            }`}
          >Step 1: Review</span>
          <span
            className={`border-l border-slate-200 px-3 py-2 text-center ${
              step === "shipping"
                ? "bg-emerald-600 text-white"
                : "bg-white text-slate-400"
            }`}
          >Step 2: {order.is2HoursDelivery ? "Start Fulfillment" : "Shipping"}</span>
        </div>}

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Items</p>
          {order.items.length === 0 ? (
            <p className="text-sm text-slate-500">No item details available.</p>
          ) : (
            <ul className="space-y-2">
              {order.items.map((item, index) => (
                <li key={`${item.sku}-${index}`} className="flex items-center justify-between gap-2 text-sm">
                  <span className="text-slate-800">
                    {item.name} <span className="text-slate-400">× {item.quantity}</span>
                  </span>
                  <span className="font-semibold text-slate-900">{currency.format(item.price * item.quantity)}</span>
                </li>
              ))}
            </ul>
          )}
          <Separator className="my-3" />
          <div className="flex items-center justify-between text-sm font-semibold">
            <span>Total</span>
            <span>{currency.format(order.amount)}</span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
          <p className="font-medium text-slate-900">{order.customerName}</p>
          {order.mobileNumber && order.mobileNumber !== "—" && (
            <p className="mt-1 text-slate-500">{order.mobileNumber}</p>
          )}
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

        {step === "shipping" && !order.is2HoursDelivery && !fulfillmentState.isStorePickup && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor={`fulfillment-width-${order.id}`}>Width (cm)</Label>
              <Input
                id={`fulfillment-width-${order.id}`}
                type="number"
                min="0.01"
                step="0.01"
                value={width}
                onChange={(event) => setWidth(event.target.value)}
                placeholder="10"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`fulfillment-height-${order.id}`}>Height (cm)</Label>
              <Input
                id={`fulfillment-height-${order.id}`}
                type="number"
                min="0.01"
                step="0.01"
                value={height}
                onChange={(event) => setHeight(event.target.value)}
                placeholder="10"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`fulfillment-weight-${order.id}`}>Weight (gm, optional)</Label>
              <Input
                id={`fulfillment-weight-${order.id}`}
                type="number"
                min="0.01"
                step="0.01"
                value={weight}
                onChange={(event) => setWeight(event.target.value)}
                placeholder="500"
              />
            </div>
          </div>
        )}

        <DialogFooter className="flex gap-2 sm:flex-row">
          {step === "review" && (!fulfillmentState.isStorePickup || fulfillmentState.requiresDecision) ? (
            <Button
              variant="outline"
              className="flex-1 border-rose-200 text-rose-600 hover:bg-rose-50"
              disabled={action !== null}
              onClick={() => void runDecision("reject")}
            >
              {action === "reject" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <X className="mr-1.5 h-4 w-4" />}
              Reject
            </Button>
          ) : (
            <Button
              variant="outline"
              onClick={closeFulfillmentDialog}
              disabled={action !== null}
            >
              Cancel
            </Button>
          )}
          <Button
            className="flex-1 bg-emerald-600 hover:bg-emerald-700"
            disabled={
              action !== null ||
              (fulfillmentState.isStorePickup && fulfillmentState.isCod && !bankAccountId) ||
              (step === "shipping" && !order.is2HoursDelivery && !fulfillmentState.isStorePickup && (!width || !height))
            }
            onClick={() =>
              void (fulfillmentState.isStorePickup
                ? completeStorePickup()
                : step === "review"
                ? runDecision("accept")
                : createFulfillment())
            }
          >
            {action === "accept" || action === "fulfill" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Check className="mr-1.5 h-4 w-4" />}
            {step === "review"
              ? "Accept"
              : order.is2HoursDelivery
                ? "Start Fulfillment"
                : "Create Fulfillment"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CorporateBillingIcon() {
  return (
    <span
      title="Corporate Billing"
      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-700 ring-1 ring-sky-300/60"
    >
      <Building2 className="h-3 w-3" aria-hidden="true" />
      <span className="sr-only">Corporate Billing</span>
    </span>
  );
}

// ─── OrderRow ─────────────────────────────────────────────────────────────────
function OrderRow({
  order,
  onView,
  onReload,
  archived,
}: {
  order: UnifiedOrder;
  onView: () => void;
  onReload: () => void;
  archived: boolean;
}) {
  return (
      <TableRow>
        {/* Date + time */}
        <TableCell className="whitespace-nowrap">
          <p className="text-sm">{formatDate(order.orderDate)}</p>
          {formatTime(order.orderDateTime) && (
            <p className="mt-0.5 text-xs text-slate-400">{formatTime(order.orderDateTime)}</p>
          )}
        </TableCell>
        {/* Order ID / Customer — merged */}
        <TableCell>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onView}
              aria-label={`View order ${order.orderNumber}`}
              className="font-semibold text-slate-900 hover:text-primary hover:underline"
            >
              {order.orderNumber}
            </button>
            {order.isCorporateBilling && <CorporateBillingIcon />}
            {order.is2HoursDelivery && (
              <span
                title="2-Hour Delivery"
                className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-amber-100 text-amber-600 ring-1 ring-amber-300/60"
              >
                <Zap className="h-3 w-3 fill-amber-500 text-amber-500" />
              </span>
            )}
            {order.fulfillmentMethod === "STORE_PICKUP" && (
              <span
                title="Store Pickup"
                className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-violet-100 text-violet-600 ring-1 ring-violet-300/60"
              >
                <Store className="h-3 w-3" />
              </span>
            )}
            {order.hasGiftWrap && (
              <span
                title="Gift Wrap Included"
                className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-rose-100 text-rose-600 ring-1 ring-rose-300/60"
              >
                <Gift className="h-3 w-3 text-rose-600" />
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">{order.customerName}</p>
          {order.mobileNumber && order.mobileNumber !== "—" && (
            <p className="text-xs text-slate-400">{order.mobileNumber}</p>
          )}
        </TableCell>
        {/* Source */}
        <TableCell>
          <SourceBadge salesChannels={order.salesChannels} />
        </TableCell>
        {/* Amount */}
        <TableCell className="font-semibold text-slate-900">
          {currency.format(order.amount)}
        </TableCell>
        {/* Payment — mode badge + status badge stacked */}
        <TableCell>
          <div className="flex flex-col items-start gap-1">
            <PaymentModeBadge order={order} />
            <PaymentBadge status={order.paymentStatus} />
          </div>
        </TableCell>
        {/* Order Status */}
        <TableCell>
          <OrderBadge status={order.orderStatus} />
        </TableCell>
        {/* Staff note or archive timestamp */}
        <TableCell>
          {archived ? (
            order.deletedAt ? (
              <div className="whitespace-nowrap">
                <p className="text-sm text-slate-700">{formatDate(order.deletedAt.slice(0, 10))}</p>
                <p className="mt-0.5 text-xs text-slate-400">{formatTime(order.deletedAt)}</p>
              </div>
            ) : <span className="text-slate-400">—</span>
          ) : order.note ? (
            <p className="max-w-44 truncate text-sm text-slate-600" title={order.note}>
              {order.note}
            </p>
          ) : (
            <span className="text-slate-400">—</span>
          )}
        </TableCell>
        {/* Actions */}
        <TableCell className="text-right">
          {archived && <div className="flex items-center justify-end gap-2"><Badge variant="secondary">Read only</Badge><Button type="button" variant="outline" size="sm" onClick={onView}><Eye className="mr-1.5 h-4 w-4" />View details</Button></div>}
          {!archived && (
          <div className="flex items-center justify-end gap-1.5">
            <OrderFulfillmentActions order={order} onReload={onReload} />
            <OrderActionsMenu
              order={order}
              onView={onView}
              onReload={onReload}
            />
          </div>
          )}
        </TableCell>
      </TableRow>
  );
}
function OrderCard({
  order,
  onView,
  onReload,
  archived,
}: {
  order: UnifiedOrder;
  onView: () => void;
  onReload: () => void;
  archived: boolean;
}) {
  return (
      <div className="p-4">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onView}
                aria-label={`View order ${order.orderNumber}`}
                className="font-semibold text-slate-900 hover:text-primary hover:underline"
              >
                {order.orderNumber}
              </button>
              {order.isCorporateBilling && <CorporateBillingIcon />}
              {order.is2HoursDelivery && (
                <span
                  title="2-Hour Delivery"
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-amber-100 text-amber-600 ring-1 ring-amber-300/60"
                >
                  <Zap className="h-3 w-3 fill-amber-500 text-amber-500" />
                </span>
              )}
              {order.fulfillmentMethod === "STORE_PICKUP" && (
                <span
                  title="Store Pickup"
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-violet-100 text-violet-600 ring-1 ring-violet-300/60"
                >
                  <Store className="h-3 w-3" />
                </span>
              )}
              {order.hasGiftWrap && (
                <span
                  title="Gift Wrap Included"
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-rose-100 text-rose-600 ring-1 ring-rose-300/60"
                >
                  <Gift className="h-3 w-3 text-rose-600" />
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-slate-500">{order.customerName}</p>
          </div>
          <p className="font-semibold">{currency.format(order.amount)}</p>
        </div>
        <OrderChips order={order} />
        <div className="mt-3 flex flex-wrap gap-2">
          <SourceBadge salesChannels={order.salesChannels} />
          <PaymentModeBadge order={order} />
          <PaymentBadge status={order.paymentStatus} />
          <OrderBadge status={order.orderStatus} />
        </div>
        <div className="mt-4 flex items-center justify-between border-t pt-3">
          <div className="text-xs text-slate-500">
            <p>Ordered {formatDate(order.orderDate)}</p>
            {archived && order.deletedAt && <p className="mt-0.5">Deleted {formatDate(order.deletedAt.slice(0, 10))}</p>}
          </div>
          {archived && <div className="flex items-center justify-end gap-2"><Badge variant="secondary">Read only</Badge><Button type="button" variant="outline" size="sm" onClick={onView}><Eye className="mr-1.5 h-4 w-4" />View details</Button></div>}
          {!archived && (
          <div className="flex items-center gap-1.5">
            <OrderFulfillmentActions order={order} onReload={onReload} />
            <OrderActionsMenu
              order={order}
              onView={onView}
              onReload={onReload}
            />
          </div>
          )}
        </div>
      </div>
  );
}

function OrderFulfillmentActions({ order, onReload }: { order: UnifiedOrder; onReload: () => void }) {
  const [fulfillOpen, setFulfillOpen] = useState(false);
  const state = getOrderFulfillmentState({ ...order, shipments: order.rawOrder?.shipments });
  if (state.requiresDecision || (state.isCod && order.orderStatus === "PENDING" && !state.hasFulfillment)) {
    return <CodOrderDecisionButtons order={order} onReload={onReload} />;
  }
  if (!state.canCreateFulfillment) return null;

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setFulfillOpen(true)} className="h-8 gap-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
        <PackagePlus className="h-3.5 w-3.5 text-slate-500" />
        <span className="hidden lg:inline">Create Fulfillment</span>
        <span className="lg:hidden">Fulfill</span>
      </Button>
      <FulfillmentDialog order={order} open={fulfillOpen} onClose={() => setFulfillOpen(false)} onCompleted={onReload} />
    </>
  );
}

function CodOrderDecisionButtons({ order, onReload }: { order: UnifiedOrder; onReload: () => void }) {
  const { toast } = useToast();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<"accept" | "reject" | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const inFlight = useRef(false);

  const submitDecision = async (decision: "accept" | "reject") => {
    const trimmedReason = reason.trim();
    if (inFlight.current || submitted || (decision === "reject" && trimmedReason.length < 3)) return;
    inFlight.current = true;
    setBusy(decision);
    try {
      const response = await apiFetch(
        `${API_ROUTES.orders.base}/admin/${encodeURIComponent(order.id)}/${decision}`,
        { method: "POST", ...(decision === "reject" ? { body: JSON.stringify({ reason: trimmedReason }) } : {}) },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || data.error || "Could not update the order.");
      setSubmitted(true);
      setRejectOpen(false);
      toast({ title: decision === "accept" ? "Order accepted" : "Order rejected", description: data.message });
      onReload();
    } catch (error) {
      toast({
        title: decision === "accept" ? "Could not accept order" : "Could not reject order",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  };

  return (
    <>
      <Button type="button" size="sm" variant="outline" className="h-8 text-emerald-700" disabled={busy !== null || submitted} onClick={() => void submitDecision("accept")}>
        {busy === "accept" && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />}
        Accept
      </Button>
      <Button type="button" size="sm" variant="outline" className="h-8 text-destructive" disabled={busy !== null || submitted} onClick={() => { setReason(""); setRejectOpen(true); }}>
        Reject
      </Button>
      <Dialog open={rejectOpen} onOpenChange={(open) => !busy && setRejectOpen(open)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject {order.orderNumber}?</DialogTitle>
            <DialogDescription>Rejecting this order starts the cancellation process.</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void submitDecision("reject"); }}>
            <div className="space-y-2">
              <Label htmlFor={ `reject-reason-${order.id}` }>Reason for rejection</Label>
              <Textarea id={ `reject-reason-${order.id}` } value={reason} onChange={(event) => setReason(event.target.value)} minLength={3} maxLength={1000} required disabled={busy !== null} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy !== null} onClick={() => setRejectOpen(false)}>Cancel</Button>
              <Button type="submit" variant="destructive" disabled={busy !== null || submitted || reason.trim().length < 3}>
                {busy === "reject" && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
                Reject order
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Pagination({
  page,
  totalPages,
  total,
  pageSize,
  onPage,
  onPageSize,
}: {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onPage: (page: number) => void;
  onPageSize: (pageSize: number) => void;
}) {
  const from = total ? (page - 1) * pageSize + 1 : 0;
  const to = Math.min(page * pageSize, total);
  return (
    <div className="flex flex-col gap-3 border-t px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-slate-500">
        Showing {from}–{to} of {total} orders
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={String(pageSize)}
          onValueChange={(value) => {
            onPageSize(Number(value));
            onPage(1);
          }}
        >
          <SelectTrigger className="h-9 w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {pageSizeOptions.map((option) => (
              <SelectItem key={option} value={String(option)}>
                View {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant="outline"
          size="sm"
          disabled={page === 1}
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="min-w-20 text-center text-xs">
          Page {page} of {totalPages}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={page === totalPages}
          onClick={() => onPage(page + 1)}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
function EmptyState() {
  return (
    <Card className="border-dashed">
      <CardContent className="flex min-h-72 flex-col items-center justify-center text-center">
        <FileX2 className="h-10 w-10 text-slate-400" />
        <h2 className="mt-4 text-lg font-semibold">No Orders Found</h2>
        <p className="mt-2 text-sm text-slate-500">
          No orders match the selected filters.
        </p>
      </CardContent>
    </Card>
  );
}
