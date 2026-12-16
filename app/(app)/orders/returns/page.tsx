"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDownToLine,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  Eye,
  FileX2,
  ImageIcon,
  IndianRupee,
  Loader2,
  MoreHorizontal,
  RefreshCcw,
  RotateCcw,
  Search,
  Undo2,
  X,
  XCircle,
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DatePresetControl } from "@/components/date-preset-control";
import { formatOrderPhone } from "@/lib/order-phone-display";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { useFilterPrefs } from "@/hooks/use-filter-prefs";
import { DashboardBreadcrumbs } from "@/components/dashboard-breadcrumbs";
import { apiFetch, apiFetchDeduped } from "@/lib/api-client";
import { API_ROUTES } from "@/lib/api-routes";
import { addDays, formatDisplayDate, formatDisplayDateTime, startOfToday, toISODate } from "@/lib/date";
import { resolveDateRangePreset, type DateRangePreset } from "@/lib/date-range-presets";
import { cn } from "@/lib/utils";

type ReturnStatus = "PENDING" | "APPROVED" | "REJECTED" | "REFUNDED";
type RefundStatus = "PENDING" | "APPROVED" | "NOT_APPLICABLE" | "REFUNDED";
type ActionType = "approve" | "reject" | "refund" | null;

type ReturnRequest = {
  id: string;
  returnNumber: string;
  orderNumber: string;
  customer: { id: string; name: string; mobileNumber: string };
  product: {
    id: string;
    name: string;
    image: string;
    sku: string;
    quantity: number;
    orderAmount: number;
    returnQuantity: number;
  };
  reason: string;
  customerRemarks: string;
  requestedAt: string;
  refundAmount: number;
  status: ReturnStatus;
  refundStatus: RefundStatus;
  is2HoursDelivery?: boolean;
  payment: { method: string; paidAmount: number; walletRedeemed: number };
  adminRemarks?: string;
  refundReference?: string;
  raw?: ApiReturn;
};

const RETURNS: ReturnRequest[] = [
  {
    id: "1",
    returnNumber: "RET-1028",
    orderNumber: "ORD-1054",
    customer: {
      id: "c1",
      name: "Meera Joshi",
      mobileNumber: "+91 97665 83920",
    },
    product: {
      id: "p1",
      name: "Emerald Pendant Set",
      image: "pendant",
      sku: "PD-EM-091",
      quantity: 1,
      orderAmount: 9680,
      returnQuantity: 1,
    },
    reason: "Product did not match expectation",
    customerRemarks: "Item is unused and in original packaging.",
    requestedAt: "2026-06-19",
    refundAmount: 9680,
    status: "PENDING",
    refundStatus: "PENDING",
    payment: { method: "Razorpay", paidAmount: 9680, walletRedeemed: 0 },
  },
  {
    id: "2",
    returnNumber: "RET-1027",
    orderNumber: "ORD-1051",
    customer: {
      id: "c2",
      name: "Aarav Mehta",
      mobileNumber: "+91 98765 42110",
    },
    product: {
      id: "p2",
      name: "Classic Kundan Earrings",
      image: "earrings",
      sku: "ER-KD-118",
      quantity: 1,
      orderAmount: 6000,
      returnQuantity: 1,
    },
    reason: "Damaged on arrival",
    customerRemarks: "One stone was loose when opened.",
    requestedAt: "2026-06-18",
    refundAmount: 6000,
    status: "APPROVED",
    refundStatus: "APPROVED",
    payment: { method: "Razorpay", paidAmount: 6000, walletRedeemed: 0 },
    adminRemarks: "Photos reviewed and return approved.",
  },
  {
    id: "3",
    returnNumber: "RET-1026",
    orderNumber: "ORD-1049",
    customer: { id: "c3", name: "Diya Shah", mobileNumber: "+91 98204 11872" },
    product: {
      id: "p3",
      name: "Rose Gold Diamond Ring",
      image: "ring",
      sku: "RG-DM-084",
      quantity: 1,
      orderAmount: 18990,
      returnQuantity: 1,
    },
    reason: "Size issue",
    customerRemarks: "Ring size is smaller than ordered.",
    requestedAt: "2026-06-17",
    refundAmount: 17490,
    status: "REFUNDED",
    refundStatus: "REFUNDED",
    payment: {
      method: "Razorpay + Wallet",
      paidAmount: 17490,
      walletRedeemed: 1500,
    },
    adminRemarks: "Return accepted and refund processed.",
    refundReference: "RFND-RZP-81026",
  },
  {
    id: "4",
    returnNumber: "RET-1025",
    orderNumber: "ORD-1047",
    customer: { id: "c4", name: "Kabir Nair", mobileNumber: "+91 99451 30488" },
    product: {
      id: "p4",
      name: "Pearl Drop Bracelet",
      image: "bracelet",
      sku: "BR-PL-072",
      quantity: 2,
      orderAmount: 13500,
      returnQuantity: 1,
    },
    reason: "Changed mind",
    customerRemarks: "Would like to return one bracelet.",
    requestedAt: "2026-06-16",
    refundAmount: 6750,
    status: "REJECTED",
    refundStatus: "NOT_APPLICABLE",
    payment: { method: "Razorpay", paidAmount: 13500, walletRedeemed: 0 },
    adminRemarks: "Request submitted outside the return policy window.",
  },
  {
    id: "5",
    returnNumber: "RET-1024",
    orderNumber: "ORD-1045",
    customer: {
      id: "c5",
      name: "Ananya Iyer",
      mobileNumber: "+91 98840 76192",
    },
    product: {
      id: "p5",
      name: "Heritage Gold Bangles",
      image: "bangles",
      sku: "BG-HR-156",
      quantity: 1,
      orderAmount: 8320,
      returnQuantity: 1,
    },
    reason: "Wrong item received",
    customerRemarks: "The design is different from my order.",
    requestedAt: "2026-06-15",
    refundAmount: 8320,
    status: "PENDING",
    refundStatus: "PENDING",
    payment: { method: "Razorpay", paidAmount: 8320, walletRedeemed: 0 },
  },
  {
    id: "6",
    returnNumber: "RET-1023",
    orderNumber: "ORD-1043",
    customer: { id: "c6", name: "Vivaan Rao", mobileNumber: "+91 99008 11476" },
    product: {
      id: "p6",
      name: "Silver Anklet Pair",
      image: "anklet",
      sku: "AK-SV-063",
      quantity: 1,
      orderAmount: 6240,
      returnQuantity: 1,
    },
    reason: "Quality concern",
    customerRemarks: "Finish appears uneven.",
    requestedAt: "2026-06-14",
    refundAmount: 6240,
    status: "APPROVED",
    refundStatus: "APPROVED",
    payment: { method: "Razorpay", paidAmount: 6240, walletRedeemed: 0 },
    adminRemarks: "Return approved after reviewing customer photos.",
  },
  {
    id: "7",
    returnNumber: "RET-1022",
    orderNumber: "ORD-1041",
    customer: {
      id: "c7",
      name: "Ishita Bose",
      mobileNumber: "+91 98310 40725",
    },
    product: {
      id: "p7",
      name: "Ruby Choker Necklace",
      image: "choker",
      sku: "NK-RB-225",
      quantity: 1,
      orderAmount: 11750,
      returnQuantity: 1,
    },
    reason: "Product not required",
    customerRemarks: "Requesting a return.",
    requestedAt: "2026-06-13",
    refundAmount: 11750,
    status: "REJECTED",
    refundStatus: "NOT_APPLICABLE",
    payment: { method: "Razorpay", paidAmount: 11750, walletRedeemed: 0 },
    adminRemarks: "Item was marked final sale.",
  },
];

type ApiReturn = {
  id: string;
  orderId: string;
  requestType?: "REFUND" | "EXCHANGE" | string;
  status?: string;
  refundSettlementStatus?: string;
  exchangeSettlementStatus?: string;
  policyWindowDays?: number;
  refundPercent?: string | number;
  exchangePercent?: string | number;
  originalAmount?: string | number;
  refundAmount?: string | number;
  exchangeCreditAmount?: string | number;
  customerPayableAmount?: string | number;
  walletRefundAmount?: string | number;
  sourceRefundAmount?: string | number;
  reason?: string | null;
  sourceRefundReference?: string | null;
  sourceRefundProcessedAt?: string | null;
  processedAt?: string | null;
  processedById?: string | null;
  createdAt?: string;
  updatedAt?: string;
  items?: Array<{
    id?: string;
    orderItemId?: string;
    quantity?: number;
    unitPrice?: string | number;
    lineTotal?: string | number;
    product?: { name?: string; sku?: string };
    orderItem?: {
      quantity?: number;
      price?: string | number;
      productVariant?: {
        id?: string;
        name?: string;
        value?: string;
        sku?: string;
        barcode?: string;
        imageUrl?: string | null;
        product?: {
          id?: string;
          name?: string;
          HSN?: string;
          imageUrl?: string | null;
        };
      };
    };
  }>;
  order?: {
    orderNumber?: string;
    orderStatus?: string;
    paymentStatus?: string;
    is2HoursDelivery?: boolean | null;
    deliveredAt?: string | null;
    returnWindowEndsAt?: string | null;
    customer?: { id?: string; fullName?: string; phone?: string };
  };
  customer?: { id?: string; fullName?: string; phone?: string; email?: string };
  processedBy?: {
    id?: string;
    fullName?: string;
    phone?: string;
    email?: string;
  } | null;
};

const mapReturnStatus = (value?: string): ReturnStatus =>
  value === "APPROVED"
    ? "APPROVED"
    : value === "REJECTED" || value === "CANCELLED"
      ? "REJECTED"
      : value === "PROCESSED"
        ? "REFUNDED"
        : "PENDING";
const mapRefundStatus = (value?: string): RefundStatus =>
  value === "COMPLETED"
    ? "REFUNDED"
    : value === "NOT_APPLICABLE"
      ? "NOT_APPLICABLE"
      : value === "PENDING" || value === "FAILED"
        ? "PENDING"
        : "APPROVED";
const mapApiReturn = (request: ApiReturn): ReturnRequest => {
  const item = request.items?.[0];
  const variant = item?.orderItem?.productVariant;
  const customer = request.customer || request.order?.customer;
  return {
    id: request.id,
    returnNumber: `RET-${request.id.slice(-8).toUpperCase()}`,
    orderNumber: request.order?.orderNumber || request.orderId,
    customer: {
      id: customer?.id || "",
      name: customer?.fullName || "Customer",
      mobileNumber: formatOrderPhone(customer?.phone) || "\u2014",
    },
    product: {
      id: item?.id || item?.orderItemId || "",
      name: item?.product?.name || variant?.product?.name || "Returned item",
      image: itemImage(item),
      sku: item?.product?.sku || variant?.sku || "—",
      quantity: Number(item?.quantity) || 0,
      orderAmount: Number(item?.unitPrice ?? request.originalAmount) || 0,
      returnQuantity: Number(item?.quantity) || 0,
    },
    reason: request.reason || "Not specified",
    customerRemarks: request.reason || "No customer remarks provided.",
    requestedAt: (request.createdAt || new Date().toISOString()).slice(0, 10),
    refundAmount: Number(request.refundAmount) || 0,
    status: mapReturnStatus(request.status),
    refundStatus: mapRefundStatus(request.refundSettlementStatus),
    is2HoursDelivery: request.order?.is2HoursDelivery === true,
    payment: {
      method: "—",
      paidAmount: Number(request.originalAmount) || 0,
      walletRedeemed: 0,
    },
    refundReference: request.sourceRefundReference || undefined,
    raw: request,
  };
};

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
// The media CDN serves the product thumbnail, but only the webp rendition is
// known to resolve from the admin app. Every other format falls back to the
// placeholder rather than rendering an image that would come back broken.
const webpImage = (url?: string | null) => {
  const value = (url || "").trim();
  return value && /\.webp(\?|#|$)/i.test(value) ? value : "";
};
const itemImage = (item?: NonNullable<ApiReturn["items"]>[number]) =>
  webpImage(
    item?.orderItem?.productVariant?.product?.imageUrl ||
      item?.orderItem?.productVariant?.imageUrl,
  );

const formatDate = (value: string) => formatDisplayDate(value);
const formatTimestamp = (value: string) => formatDisplayDateTime(value, value);
const humanize = (value: string) =>
  value
    .toLowerCase()
    .split("_")
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(" ");
const statusStyles: Record<ReturnStatus, string> = {
  PENDING: "border-amber-200 bg-amber-50 text-amber-700",
  APPROVED: "border-blue-200 bg-blue-50 text-blue-700",
  REJECTED: "border-rose-200 bg-rose-50 text-rose-700",
  REFUNDED: "border-emerald-200 bg-emerald-50 text-emerald-700",
};
const refundStyles: Record<RefundStatus, string> = {
  PENDING: "border-amber-200 bg-amber-50 text-amber-700",
  APPROVED: "border-blue-200 bg-blue-50 text-blue-700",
  NOT_APPLICABLE: "border-slate-200 bg-slate-100 text-slate-600",
  REFUNDED: "border-emerald-200 bg-emerald-50 text-emerald-700",
};
const pageSizeOptions = [10, 20, 50, 100];

/** Trailing 30 days, so the Custom filter opens on a window that has requests in it. */
function defaultCustomRange() {
  const today = startOfToday();
  return { from: toISODate(addDays(today, -29)), to: toISODate(today) };
}

export default function ReturnRequestsPage() {
  const { toast } = useToast();
  const route = "/orders/returns";
  const [returns, setReturns] = useState<ReturnRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [search, setSearch] = useFilterPrefs(route, "search", "");
  const [status, setStatus] = useFilterPrefs(route, "status", "ALL");
  const [datePreset, setDatePreset] = useFilterPrefs(route, "datePreset", "allTime" as DateRangePreset);
  // Defaults to the trailing 30 days. This used to be a hardcoded window that went
  // stale, so picking "Custom" filtered to dates with no requests in them and the
  // table came up empty before the user had chosen anything.
  const initialCustomRange = useMemo(defaultCustomRange, []);
  const [customFrom, setCustomFrom] = useFilterPrefs(route, "customFrom", initialCustomRange.from);
  const [customTo, setCustomTo] = useFilterPrefs(route, "customTo", initialCustomRange.to);
  const [page, setPage] = useFilterPrefs(route, "page", 1);
  const [pageSize, setPageSize] = useFilterPrefs(route, "pageSize", 10);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [returnDetail, setReturnDetail] = useState<ReturnRequest | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);
  const [actionType, setActionType] = useState<ActionType>(null);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [remarks, setRemarks] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [approving, setApproving] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [markingRefunded, setMarkingRefunded] = useState(false);

  const loadReturns = useCallback(async () => {
    setLoading(true);
    setHasError(false);
    try {
      const response = await apiFetchDeduped(
        `${API_ROUTES.orders.base}/returns?page=1&itemPerPage=100`,
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          data?.message || data?.error || "Failed to load return requests",
        );
      const list = Array.isArray(data?.returns)
        ? data.returns
        : Array.isArray(data?.data?.returns)
          ? data.data.returns
          : [];
      setReturns(list.map((request: ApiReturn) => mapApiReturn(request)));
    } catch (error) {
      setHasError(true);
      toast({
        title: "Unable to load return requests",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadReturns();
  }, [loadReturns]);
  useEffect(() => {
    if (loading) return;
    setFiltering(true);
    setPage(1);
    const timer = window.setTimeout(() => setFiltering(false), 250);
    return () => window.clearTimeout(timer);
  }, [search, status, datePreset, customFrom, customTo, loading]);
  const range = useMemo(() => {
    if (datePreset === "allTime") return { from: "0000-01-01", to: "9999-12-31" };
    const resolved = resolveDateRangePreset(datePreset, toISODate(startOfToday()), customFrom, customTo);
    return resolved
      ? { from: resolved.startDate, to: resolved.endDate }
      : { from: "9999-12-31", to: "0000-01-01" };
  }, [customFrom, customTo, datePreset]);
  const filtered = useMemo(
    () =>
      returns.filter((item) => {
        const q = search.trim().toLowerCase();
        const matches =
          !q ||
          item.returnNumber.toLowerCase().includes(q) ||
          item.orderNumber.toLowerCase().includes(q) ||
          item.customer.name.toLowerCase().includes(q) ||
          item.customer.mobileNumber.toLowerCase().includes(q);
        return (
          matches &&
          item.requestedAt >= range.from &&
          item.requestedAt <= range.to &&
          (status === "ALL" || item.status === status)
        );
      }),
    [returns, search, status, range],
  );
  const selected = returns.find((item) => item.id === selectedId) ?? null;
  const actionItem = returns.find((item) => item.id === actionId) ?? null;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const rows = filtered.slice((page - 1) * pageSize, page * pageSize);
  const summary = {
    total: returns.length,
    pending: returns.filter((item) => item.status === "PENDING").length,
    approved: returns.filter((item) => item.status === "APPROVED").length,
    rejected: returns.filter((item) => item.status === "REJECTED").length,
    refunded: returns
      .filter((item) => item.status === "REFUNDED")
      .reduce((sum, item) => sum + item.refundAmount, 0),
  };

  const reset = () => {
    const defaults = defaultCustomRange();
    setSearch("");
    setStatus("ALL");
    setDatePreset("allTime");
    setCustomFrom(defaults.from);
    setCustomTo(defaults.to);
  };
  const openAction = (item: ReturnRequest, type: ActionType) => {
    setActionId(item.id);
    setActionType(type);
    setConfirmOpen(type === "refund");
  };
  const closeAction = () => {
    setActionId(null);
    setActionType(null);
  };
  const busy = approving || rejecting || markingRefunded;
  const validAction = Boolean(actionType);

  const viewReturn = async (item: ReturnRequest) => {
    setSelectedId(item.id);
    setReturnDetail(item);
    setDetailLoading(true);
    setDetailError(null);
    try {
      const response = await apiFetchDeduped(
        `${API_ROUTES.orders.base}/returns/${encodeURIComponent(item.id)}`,
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          data?.message ||
            data?.error ||
            "Failed to load return request details",
        );
      }
      const request = data?.data || data?.return || data;
      if (!request?.id)
        throw new Error("Return request details were unavailable");
      const mapped = mapApiReturn(request as ApiReturn);
      setReturnDetail(mapped);
      setReturns((current) =>
        current.map((entry) => (entry.id === mapped.id ? mapped : entry)),
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Please try again.";
      setDetailError(message);
      toast({
        title: "Unable to load return details",
        description: message,
        variant: "destructive",
      });
    } finally {
      setDetailLoading(false);
    }
  };

  const closeReturnDetail = () => {
    setSelectedId(null);
    setReturnDetail(null);
    setDetailError(null);
  };

  const applyAction = async () => {
    if (!actionItem || !actionType) return;
    setConfirmOpen(false);
    if (actionType === "approve") setApproving(true);
    if (actionType === "reject") setRejecting(true);
    if (actionType === "refund") setMarkingRefunded(true);
    try {
      const action =
        actionType === "approve"
          ? "APPROVE"
          : actionType === "reject"
            ? "REJECT"
            : "PROCESS";
      const response = await apiFetch(
        `${API_ROUTES.orders.base}/returns/${encodeURIComponent(actionItem.id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ action }),
        },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          data?.message || data?.error || "Failed to update return request",
        );
      const request = data?.data || data?.return || data;
      if (request?.id) {
        const mapped = mapApiReturn(request as ApiReturn);
        setReturns((current) =>
          current.map((item) => (item.id === mapped.id ? mapped : item)),
        );
        if (selectedId === mapped.id) setReturnDetail(mapped);
      } else {
        setReturns((current) =>
          current.map((item) =>
            item.id !== actionItem.id
              ? item
              : actionType === "approve"
                ? {
                    ...item,
                    status: "APPROVED",
                    refundStatus: "APPROVED",
                    refundAmount: Number(amount),
                    adminRemarks: remarks,
                  }
                : actionType === "reject"
                  ? {
                      ...item,
                      status: "REJECTED",
                      refundStatus: "NOT_APPLICABLE",
                      adminRemarks: `${reason}${remarks ? ` — ${remarks}` : ""}`,
                    }
                  : {
                      ...item,
                      status: "REFUNDED",
                      refundStatus: "REFUNDED",
                      adminRemarks: remarks || item.adminRemarks,
                    },
          ),
        );
      }
      const title =
        actionType === "approve"
          ? "Return approved"
          : actionType === "reject"
            ? "Return rejected"
            : actionItem.raw?.requestType === "EXCHANGE"
              ? "Exchange processed"
              : "Refund processed";
      toast({
        title,
        description: `${actionItem.returnNumber} was updated successfully.`,
      });
      setApproving(false);
      setRejecting(false);
      setMarkingRefunded(false);
      closeAction();
      await loadReturns();
    } catch (error) {
      toast({
        title: "Unable to update return request",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setApproving(false);
      setRejecting(false);
      setMarkingRefunded(false);
    }
  };
  const exportReturns = () => {
    setExporting(true);
    window.setTimeout(() => {
      const header = [
        "Return ID",
        "Order ID",
        "Customer",
        "Mobile",
        "Product",
        "Reason",
        "Requested Date",
        "Refund Amount",
        "Status",
      ];
      const data = filtered.map((item) => [
        item.returnNumber,
        item.orderNumber,
        item.customer.name,
        item.customer.mobileNumber,
        item.product.name,
        item.reason,
        item.requestedAt,
        item.refundAmount,
        item.status,
      ]);
      const csv = [header, ...data]
        .map((row) =>
          row
            .map((cell) => `"${String(cell).replaceAll('"', '""')}"`)
            .join(","),
        )
        .join("\n");
      const url = URL.createObjectURL(
        new Blob([csv], { type: "text/csv;charset=utf-8" }),
      );
      const link = document.createElement("a");
      link.href = url;
      // Was a hardcoded date, so every export was named after the same stale day
      // regardless of the filter in effect.
      link.download = `return-requests-${
        datePreset === "allTime" ? "all" : `${range.from}-to-${range.to}`
      }.csv`;
      link.click();
      URL.revokeObjectURL(url);
      setExporting(false);
      toast({
        title: "Returns exported",
        description: "The filtered return requests are ready as a CSV file.",
      });
    }, 600);
  };

  if (loading) return <PageSkeleton />;
  if (hasError) return <ErrorState onRetry={() => void loadReturns()} />;
  const kpis = [
    {
      label: "Total Return Requests",
      value: String(summary.total),
      icon: Undo2,
      tone: "bg-blue-50 text-blue-700",
    },
    {
      label: "Pending Requests",
      value: String(summary.pending),
      icon: Clock3,
      tone: "bg-amber-50 text-amber-700",
    },
    {
      label: "Approved Returns",
      value: String(summary.approved),
      icon: CheckCircle2,
      tone: "bg-cyan-50 text-cyan-700",
    },
    {
      label: "Rejected Returns",
      value: String(summary.rejected),
      icon: XCircle,
      tone: "bg-rose-50 text-rose-700",
    },
    {
      label: "Refunded Amount",
      value: currency.format(summary.refunded),
      icon: CircleDollarSign,
      tone: "bg-emerald-50 text-emerald-700",
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 pb-10 text-slate-950">
      <header className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <DashboardBreadcrumbs current="Returns" />
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Returns
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Review and manage customer product return requests
          </p>
        </div>
        <Button
          variant="outline"
          onClick={exportReturns}
          disabled={exporting || filtered.length === 0}
          className="self-start border-slate-300 bg-white"
        >
          {exporting ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <ArrowDownToLine className="mr-2 h-4 w-4" />
          )}
          {exporting ? "Exporting…" : "Export Returns"}
        </Button>
      </header>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {kpis.map((kpi) => (
          <Card key={kpi.label} className="border-slate-200 shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-start justify-between">
                <p className="text-sm font-medium text-slate-600">
                  {kpi.label}
                </p>
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-lg ${kpi.tone}`}
                >
                  <kpi.icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-4 text-2xl font-semibold">{kpi.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className="border-slate-200 shadow-sm">
        <CardContent className="p-4 sm:p-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_auto] lg:items-end">
            <div className="space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Search Returns
              </Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="pl-9"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Return Status
              </Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Status</SelectItem>
                  {Object.keys(statusStyles).map((value) => (
                    <SelectItem key={value} value={value}>
                      {humanize(value)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Date Range
              </Label>
              <DatePresetControl
                id="returns-date-preset"
                preset={datePreset}
                onPresetChange={(nextPreset) => {
                  setDatePreset(nextPreset);
                  if ((nextPreset === "singleDay" || nextPreset === "customRange") && (!customFrom || !customTo)) {
                    const today = toISODate(startOfToday());
                    setCustomFrom(today);
                    setCustomTo(today);
                  }
                }}
                startDate={customFrom}
                endDate={customTo}
                onRangeChange={(from, to) => {
                  setCustomFrom(from);
                  setCustomTo(to);
                }}
                className="items-stretch sm:flex-col sm:items-stretch"
                selectClassName="sm:w-full"
                pickerClassName="sm:w-full"
              />
            </div>
            <Button
              variant="ghost"
              onClick={reset}
              className="justify-start text-slate-600 lg:justify-center"
            >
              <RotateCcw className="mr-2 h-4 w-4" /> Reset Filters
            </Button>
          </div>
        </CardContent>
      </Card>
      <div className="relative">
        {filtering && (
          <div className="absolute inset-0 z-20 flex items-start justify-center rounded-xl bg-white/70 pt-20 backdrop-blur-[1px]">
            <div className="flex items-center gap-2 rounded-full border bg-white px-4 py-2 text-sm text-slate-600 shadow-sm">
              <Loader2 className="h-4 w-4 animate-spin" /> Filtering returns
            </div>
          </div>
        )}
        {filtered.length === 0 ? (
          <EmptyState onReset={reset} />
        ) : (
          <Card className="overflow-hidden border-slate-200 shadow-sm">
            <div className="border-b px-5 py-4">
              <h2 className="font-semibold">Return request list</h2>
              <p className="mt-1 text-sm text-slate-500">
                {filtered.length} requests match the current filters
              </p>
            </div>
            <div className="hidden overflow-x-auto lg:block">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                    <TableHead>Return ID</TableHead>
                    <TableHead>Order ID</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>Return Reason</TableHead>
                    <TableHead>Requested Date</TableHead>
                    <TableHead className="text-right">Refund Amount</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((item) => (
                    <ReturnRow
                      key={item.id}
                      item={item}
                      onView={() => void viewReturn(item)}
                      onAction={openAction}
                    />
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="divide-y lg:hidden">
              {rows.map((item) => (
                <ReturnCard
                  key={item.id}
                  item={item}
                  onView={() => void viewReturn(item)}
                  onAction={openAction}
                />
              ))}
            </div>
            <Pagination
              page={page}
              totalPages={totalPages}
              total={filtered.length}
              pageSize={pageSize}
              onPage={setPage}
              onPageSize={setPageSize}
            />
          </Card>
        )}
      </div>
      <ReturnDrawer
        item={returnDetail || selected}
        loading={detailLoading}
        error={detailError}
        onClose={closeReturnDetail}
        onAction={openAction}
      />
      <ActionDialog
        item={actionItem}
        type={actionType}
        open={Boolean(actionType) && actionType !== "refund"}
        busy={busy}
        valid={validAction}
        onClose={closeAction}
        onContinue={() => setConfirmOpen(true)}
      />
      <AlertDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          setConfirmOpen(open);
          if (!open && actionType === "refund") closeAction();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Confirm{" "}
              {actionType === "approve"
                ? "approval"
                : actionType === "reject"
                  ? "rejection"
                  : "refund"}
              ?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will update {actionItem?.returnNumber} and add the action to
              its return timeline.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={applyAction}
              className={
                actionType === "reject"
                  ? "bg-rose-600 hover:bg-rose-700"
                  : "bg-slate-950 hover:bg-slate-800"
              }
            >
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function StatusBadge({ value }: { value: ReturnStatus }) {
  return (
    <Badge variant="outline" className={statusStyles[value]}>
      {humanize(value)}
    </Badge>
  );
}
function RefundBadge({ value }: { value: RefundStatus }) {
  return (
    <Badge variant="outline" className={refundStyles[value]}>
      {humanize(value)}
    </Badge>
  );
}
// A return on a 2-hour order came from a delivery that was already rushed, so
// the desk needs to know why the item is sitting in the returns queue. Kept to
// a chip under the return id rather than a column of its own.
function TwoHourChip({ show }: { show?: boolean }) {
  if (!show) return null;
  return (
    <Badge
      variant="outline"
      className="mt-1 w-fit gap-1 border-blue-200 bg-blue-50 px-1.5 py-0 text-[10px] font-medium text-blue-700 hover:bg-blue-50"
    >
      <Clock3 className="h-2.5 w-2.5" /> 2-hour delivery
    </Badge>
  );
}
function ProductImage({
  item,
  image,
  className,
}: {
  item: ReturnRequest;
  image?: string;
  className?: string;
}) {
  const src = image ?? item.product.image;
  // A webp url can still point at media that was removed, so fall back to the
  // placeholder if the browser cannot load it.
  const [failed, setFailed] = useState(false);
  if (!src || failed)
    return (
      <div
        className={cn(
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700",
          className,
        )}
        aria-hidden="true"
      >
        <ImageIcon className="h-5 w-5" />
      </div>
    );
  return (
    <div
      className={cn(
        "h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50",
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={item.product.name}
        loading="lazy"
        className="h-full w-full object-cover"
        onError={() => setFailed(true)}
      />
    </div>
  );
}
function Actions({
  item,
  onView,
  onAction,
}: {
  item: ReturnRequest;
  onView: () => void;
  onAction: (item: ReturnRequest, type: ActionType) => void;
}) {
  return (
    <div className="flex justify-end gap-1">
      <Button variant="ghost" size="icon" onClick={onView}>
        <Eye className="h-4 w-4" />
        <span className="sr-only">View request</span>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={onView}>
            <Eye className="mr-2 h-4 w-4" /> View Request
          </DropdownMenuItem>
          {/* Approving is what turns the request into APPROVED, so once it is
              approved the decision has been made and re-offering it would only
              offer the API a transition it must reject. Mark Refunded is the
              only step left on an approved return. */}
          {item.status === "PENDING" && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onAction(item, "approve")}>
                <Check className="mr-2 h-4 w-4" /> Approve Return
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => onAction(item, "reject")}
                className="text-rose-600 focus:text-rose-600"
              >
                <X className="mr-2 h-4 w-4" /> Reject Return
              </DropdownMenuItem>
            </>
          )}
          {item.status === "APPROVED" && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onAction(item, "refund")}>
                <IndianRupee className="mr-2 h-4 w-4" /> Mark Refunded
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
function ReturnRow({
  item,
  onView,
  onAction,
}: {
  item: ReturnRequest;
  onView: () => void;
  onAction: (item: ReturnRequest, type: ActionType) => void;
}) {
  return (
    <TableRow>
      <TableCell className="font-semibold">
        {item.returnNumber}
        <TwoHourChip show={item.is2HoursDelivery} />
      </TableCell>
      <TableCell className="font-medium text-blue-700">
        {item.orderNumber}
      </TableCell>
      <TableCell>
        <p className="font-medium">{item.customer.name}</p>
        <p className="mt-1 text-xs text-slate-500">
          {item.customer.mobileNumber}
        </p>
      </TableCell>
      <TableCell>
        <div className="flex min-w-52 items-center gap-3">
          <ProductImage item={item} />
          <span className="font-medium">{item.product.name}</span>
        </div>
      </TableCell>
      <TableCell className="max-w-48 text-slate-600">{item.reason}</TableCell>
      <TableCell className="whitespace-nowrap">
        {formatDate(item.requestedAt)}
      </TableCell>
      <TableCell className="text-right font-semibold">
        {currency.format(item.refundAmount)}
      </TableCell>
      <TableCell>
        <StatusBadge value={item.status} />
      </TableCell>
      <TableCell>
        <Actions item={item} onView={onView} onAction={onAction} />
      </TableCell>
    </TableRow>
  );
}
function ReturnCard({
  item,
  onView,
  onAction,
}: {
  item: ReturnRequest;
  onView: () => void;
  onAction: (item: ReturnRequest, type: ActionType) => void;
}) {
  return (
    <div className="p-4">
      <div className="flex items-start justify-between">
        <div>
          <p className="font-semibold">{item.returnNumber}</p>
          <TwoHourChip show={item.is2HoursDelivery} />
          <p className="mt-1 text-xs text-blue-700">{item.orderNumber}</p>
        </div>
        <StatusBadge value={item.status} />
      </div>
      <div className="mt-4 flex gap-3">
        <ProductImage item={item} />
        <div>
          <p className="font-medium">{item.product.name}</p>
          <p className="mt-1 text-sm text-slate-500">
            {item.customer.name} · {item.customer.mobileNumber}
          </p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
        <Detail label="Reason" value={item.reason} />
        <Detail label="Requested" value={formatDate(item.requestedAt)} />
        <Detail
          label="Refund amount"
          value={currency.format(item.refundAmount)}
        />
      </div>
      <div className="mt-4 border-t pt-3">
        <Actions item={item} onView={onView} onAction={onAction} />
      </div>
    </div>
  );
}

function ReturnDrawer({
  item,
  loading,
  error,
  onClose,
  onAction,
}: {
  item: ReturnRequest | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onAction: (item: ReturnRequest, type: ActionType) => void;
}) {
  const detail = item?.raw;
  const returnItems = detail?.items || [];
  const isExchange = detail?.requestType === "EXCHANGE";
  return (
    <Sheet open={Boolean(item)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto p-0 sm:max-w-2xl">
        <SheetHeader className="border-b p-6 text-left">
          <SheetTitle className="flex items-center gap-2">
            {item?.returnNumber} {item && <StatusBadge value={item.status} />}
          </SheetTitle>
          <SheetDescription>
            Online order return request details
          </SheetDescription>
        </SheetHeader>
        {loading && (
          <div className="flex items-center gap-2 border-b bg-slate-50 px-6 py-3 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading the latest
            return details…
          </div>
        )}
        {error && (
          <div className="border-b bg-rose-50 px-6 py-3 text-sm text-rose-700">
            Showing the list data because the latest detail request could not be
            loaded: {error}
          </div>
        )}
        {item && (
          <Tabs defaultValue="overview" className="p-6">
            <TabsList className="h-auto w-full justify-start overflow-x-auto">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="product">Product</TabsTrigger>
              <TabsTrigger value="refund">Payment / Refund</TabsTrigger>
              <TabsTrigger value="timeline">Timeline</TabsTrigger>
            </TabsList>
            <TabsContent value="overview" className="mt-6">
              <InfoGrid
                items={[
                  ["Return ID", item.returnNumber],
                  ["Order ID", item.orderNumber],
                  ["Customer Name", item.customer.name],
                  ["Mobile Number", item.customer.mobileNumber],
                  [
                    "Order Status",
                    humanize(detail?.order?.orderStatus || "UNKNOWN"),
                  ],
                  ["Email", detail?.customer?.email || "—"],
                  ["Requested Date", formatDate(item.requestedAt)],
                  ["Return Reason", item.reason],
                  ["Customer Remarks", item.customerRemarks],
                  ["Request Type", humanize(detail?.requestType || "REFUND")],
                  [
                    "Policy Window",
                    detail?.policyWindowDays
                      ? `${detail.policyWindowDays} days`
                      : "—",
                  ],
                  [
                    "Processed By",
                    detail?.processedBy?.fullName || "Not processed",
                  ],
                  ["Status", humanize(item.status)],
                ]}
              />
              {item.status === "PENDING" && (
                <div className="mt-5 flex gap-2">
                  <Button onClick={() => onAction(item, "approve")}>
                    <Check className="mr-2 h-4 w-4" /> Approve
                  </Button>
                  <Button
                    variant="outline"
                    className="text-rose-600"
                    onClick={() => onAction(item, "reject")}
                  >
                    <X className="mr-2 h-4 w-4" /> Reject
                  </Button>
                </div>
              )}
            </TabsContent>
            <TabsContent value="product" className="mt-6">
              <div className="space-y-3">
                {(returnItems.length ? returnItems : [undefined]).map(
                  (returnItem, index) => {
                    const variant = returnItem?.orderItem?.productVariant;
                    const product = variant?.product;
                    const productName = product?.name || item.product.name;
                    const variantName = [variant?.name, variant?.value]
                      .filter(Boolean)
                      .join(" · ");
                    return (
                      <div
                        key={returnItem?.id || index}
                        className="rounded-xl border p-5"
                      >
                        <div className="flex items-center gap-4">
                          <ProductImage item={item} image={itemImage(returnItem)} />
                          <div className="min-w-0">
                            <p className="truncate font-semibold">
                              {productName}
                            </p>
                            {variantName && (
                              <p className="mt-1 text-sm text-slate-500">
                                {variantName}
                              </p>
                            )}
                            <p className="mt-1 font-mono text-xs text-slate-500">
                              {variant?.sku || item.product.sku}
                            </p>
                          </div>
                        </div>
                        <div className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                          <Detail
                            label="Return quantity"
                            value={String(
                              returnItem?.quantity ??
                                item.product.returnQuantity,
                            )}
                          />
                          <Detail
                            label="Unit price"
                            value={currency.format(
                              Number(
                                returnItem?.unitPrice ??
                                  item.product.orderAmount,
                              ),
                            )}
                          />
                          <Detail
                            label="Line total"
                            value={currency.format(
                              Number(
                                returnItem?.lineTotal ??
                                  returnItem?.unitPrice ??
                                  item.product.orderAmount,
                              ),
                            )}
                          />
                        </div>
                      </div>
                    );
                  },
                )}
              </div>
            </TabsContent>
            <TabsContent value="refund" className="mt-6">
              <InfoGrid
                items={[
                  [
                    "Order payment status",
                    detail?.order?.paymentStatus || item.payment.method,
                  ],
                  [
                    "Original Amount",
                    currency.format(
                      Number(detail?.originalAmount ?? item.payment.paidAmount),
                    ),
                  ],
                  [
                    "Refund Amount",
                    currency.format(
                      Number(detail?.refundAmount ?? item.refundAmount),
                    ),
                  ],
                  [
                    "Wallet Refund",
                    currency.format(Number(detail?.walletRefundAmount ?? 0)),
                  ],
                  [
                    "Source Refund",
                    currency.format(Number(detail?.sourceRefundAmount ?? 0)),
                  ],
                  [
                    "Exchange Credit",
                    currency.format(Number(detail?.exchangeCreditAmount ?? 0)),
                  ],
                  [
                    "Customer Payable",
                    currency.format(Number(detail?.customerPayableAmount ?? 0)),
                  ],
                  [
                    "Refund Percentage",
                    detail?.refundPercent !== undefined
                      ? `${detail.refundPercent}%`
                      : "—",
                  ],
                  [
                    "Exchange Percentage",
                    detail?.exchangePercent !== undefined
                      ? `${detail.exchangePercent}%`
                      : "—",
                  ],
                ]}
              />
              <div className="mt-4 rounded-xl bg-slate-50 p-5">
                <p className="mb-2 text-xs text-slate-400">Refund Status</p>
                <RefundBadge value={item.refundStatus} />
                {item.refundReference && (
                  <p className="mt-3 text-sm text-slate-600">
                    Reference:{" "}
                    <span className="font-medium">{item.refundReference}</span>
                  </p>
                )}
                {detail?.sourceRefundProcessedAt && (
                  <p className="mt-3 text-sm text-slate-600">
                    Processed:{" "}
                    <span className="font-medium">
                      {formatTimestamp(detail.sourceRefundProcessedAt)}
                    </span>
                  </p>
                )}
              </div>
              {item.status === "APPROVED" && (
                <Button
                  className="mt-5"
                  onClick={() => onAction(item, "refund")}
                >
                  <IndianRupee className="mr-2 h-4 w-4" />{" "}
                  {isExchange ? "Process Exchange" : "Process Refund"}
                </Button>
              )}
            </TabsContent>
            <TabsContent value="timeline" className="mt-6">
              <Timeline item={item} />
            </TabsContent>
          </Tabs>
        )}
      </SheetContent>
    </Sheet>
  );
}
function Timeline({ item }: { item: ReturnRequest }) {
  const detail = item.raw;
  const processedDate =
    detail?.processedAt || detail?.updatedAt || item.requestedAt;
  const events = [
    {
      title: "Return Requested",
      description: item.customerRemarks,
      date: item.requestedAt,
    },
    ...(item.status === "APPROVED" || item.status === "REFUNDED"
      ? [
          {
            title: "Return Approved",
            description: item.adminRemarks || "Return approved",
            date: processedDate,
          },
        ]
      : []),
    ...(item.status === "REJECTED"
      ? [
          {
            title: "Return Rejected",
            description: item.adminRemarks || "Return rejected",
            date: processedDate,
          },
        ]
      : []),
    ...(item.status === "REFUNDED"
      ? [
          {
            title: "Refund Processed",
            description: item.refundReference || "Refund completed",
            date: detail?.sourceRefundProcessedAt || processedDate,
          },
        ]
      : []),
  ];
  return (
    <div>
      {events.map((event, index) => (
        <div key={event.title} className="relative flex gap-4 pb-6">
          <div className="relative z-10 flex h-8 w-8 items-center justify-center rounded-full bg-slate-950 text-white">
            <CheckCircle2 className="h-4 w-4" />
          </div>
          {index < events.length - 1 && (
            <div className="absolute left-4 top-8 h-[calc(100%-1.5rem)] w-px bg-slate-200" />
          )}
          <div>
            <p className="font-semibold">{event.title}</p>
            <p className="mt-1 text-sm text-slate-500">{event.description}</p>
            <p className="mt-1 text-xs text-slate-400">
              {formatTimestamp(event.date)}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

function ActionDialog({
  item,
  type,
  open,
  busy,
  valid,
  onClose,
  onContinue,
}: {
  item: ReturnRequest | null;
  type: ActionType;
  open: boolean;
  busy: boolean;
  valid: boolean;
  onClose: () => void;
  onContinue: () => void;
}) {
  const title = type === "approve" ? "Approve Return" : "Reject Return";
  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Update {item?.returnNumber} after reviewing the request details.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
            {type === "approve"
              ? "This approves the requested return. The backend keeps the calculated settlement amounts."
              : "This rejects the requested return and marks its applicable settlement as failed."}
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy || !valid} onClick={onContinue}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Continue
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function InfoGrid({ items }: { items: [string, string][] }) {
  return (
    <div className="grid gap-4 rounded-xl bg-slate-50 p-5 sm:grid-cols-2">
      {items.map(([label, value]) => (
        <Detail key={label} label={label} value={value} />
      ))}
    </div>
  );
}
function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-slate-400">{label}</p>
      <p className="mt-1 break-words font-medium text-slate-800">{value}</p>
    </div>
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
        Showing {from}–{to} of {total} requests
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
function EmptyState({ onReset }: { onReset: () => void }) {
  return (
    <Card className="border-dashed">
      <CardContent className="flex min-h-80 flex-col items-center justify-center text-center">
        <FileX2 className="h-10 w-10 text-slate-400" />
        <h2 className="mt-4 text-lg font-semibold">No Return Requests Found</h2>
        <p className="mt-2 text-sm text-slate-500">
          No requests match the current filters.
        </p>
        <Button variant="outline" onClick={onReset} className="mt-6">
          <RotateCcw className="mr-2 h-4 w-4" /> Reset Filters
        </Button>
      </CardContent>
    </Card>
  );
}
function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex min-h-[65vh] items-center justify-center">
      <Card className="max-w-md text-center">
        <CardContent className="p-10">
          <AlertCircle className="mx-auto h-10 w-10 text-rose-600" />
          <h2 className="mt-4 text-xl font-semibold">
            Couldn&apos;t load return requests
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Something went wrong while loading requests.
          </p>
          <Button onClick={onRetry} className="mt-6">
            <RefreshCcw className="mr-2 h-4 w-4" /> Retry
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
function PageSkeleton() {
  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <div className="flex justify-between border-b pb-6">
        <div className="space-y-3">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-9 w-60" />
          <Skeleton className="h-4 w-80" />
        </div>
        <Skeleton className="h-10 w-36" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <Skeleton key={index} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-28 rounded-xl" />
      <Skeleton className="h-[430px] rounded-xl" />
    </div>
  );
}
