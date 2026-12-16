"use client";

import type React from "react";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Copy,
  Download,
  Edit,
  Eye,
  Loader2,
  MoreHorizontal,
  RotateCcw,
  Search,
  UserX,
  Users,
  Wallet,
} from "lucide-react";

import { DateInput } from "@/components/date-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useApi } from "@/hooks/use-api";
import { useToast } from "@/hooks/use-toast";
import { useFilterPrefs } from "@/hooks/use-filter-prefs";
import { apiFetch } from "@/lib/api-client";
import { API_ROUTES } from "@/lib/api-routes";
import { formatAdminPhone } from "@/lib/admin-phone-display";
import { formatDisplayDate } from "@/lib/date";

type CustomerSource = "ONLINE" | "OFFLINE";
type CustomerStatus = "ACTIVE" | "INACTIVE";
type CustomerDetailTab = "overview" | "orders" | "wallet" | "referrals";

interface ApiCustomer {
  _id?: string;
  id?: string;
  name?: string;
  fullName?: string;
  email?: string;
  phone?: string;
  mobileNumber?: string;
  avatar?: string | null;
  avatarUrl?: string | null;
  profileImage?: string | null;
  userType?: string;
  referralCode?: string | null;
  isReferralCustomer?: boolean;
  roleId?: string;
  role?: {
    id?: string;
    name?: string;
    title?: string;
  } | null;
  source?: CustomerSource;
  totalOrders?: number;
  amountSpent?: number;
  rewardsEarned?: number;
  walletBalance?: number;
  successfulReferrals?: number;
  status?: CustomerStatus;
  isActive?: boolean;
  createdAt?: string;
  joinedAt?: string;
  updatedAt?: string;
  deletedAt?: string | null;
  isDeleted?: boolean;
  address?: {
    city?: string;
    state?: string;
    country?: string;
  };
}

interface CustomersResponse {
  message?: string;
  customers: ApiCustomer[];
  total: number;
  pages: number;
  currentPage: number;
  itemPerPage: number;
}

interface CustomerDetailResponse {
  message?: string;
  customer?: ApiCustomer;
  data?: ApiCustomer;
  id?: string;
  _id?: string;
  fullName?: string;
  name?: string;
  email?: string;
  phone?: string;
  mobileNumber?: string;
  avatar?: string | null;
  avatarUrl?: string | null;
  profileImage?: string | null;
  userType?: string;
  referralCode?: string | null;
  roleId?: string;
  role?: ApiCustomer["role"];
  status?: CustomerStatus;
  createdAt?: string;
  updatedAt?: string;
  address?: ApiCustomer["address"];
}

interface Customer {
  id: string;
  name: string;
  mobileNumber: string;
  email: string;
  avatar: string | null;
  roleId: string;
  address: {
    street: string;
    city: string;
    state: string;
    country: string;
  };
  location: string;
  source: CustomerSource;
  totalOrders: number;
  amountSpent: number;
  rewardsEarned: number;
  walletBalance: number;
  successfulReferrals: number;
  status: CustomerStatus;
  joinedAt: string;
}

interface CustomerForm {
  fullName: string;
  phone: string;
  email: string;
  avatar: File | null;
  avatarUrl: string;
  status: CustomerStatus;
  roleId: string;
}

const emptyForm: CustomerForm = {
  fullName: "",
  phone: "",
  email: "",
  avatar: null,
  avatarUrl: "",
  status: "ACTIVE",
  roleId: "",
};

const defaultPageSize = 10;
const pageSizeOptions = [10, 20, 50, 100];

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount || 0);

const formatDate = (value: string) => formatDisplayDate(value);

const sourceBadgeClass = (source: CustomerSource) =>
  source === "ONLINE"
    ? "border-blue-200 bg-blue-50 text-blue-700"
    : "border-violet-200 bg-violet-50 text-violet-700";

const statusBadgeClass = (status: CustomerStatus) =>
  status === "ACTIVE"
    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
    : "border-slate-200 bg-slate-50 text-slate-600";

const normalizeMobile = (value: string) =>
  value.replace(/\D/g, "").slice(0, 10);

const normalizeCustomer = (customer: ApiCustomer, index: number): Customer => {
  const id = customer.id || customer._id || `customer-${index + 1}`;
  const totalOrders = customer.totalOrders ?? 0;
  const amountSpent = customer.amountSpent ?? 0;
  const rewardsEarned = customer.rewardsEarned ?? 0;
  const walletBalance = customer.walletBalance ?? 0;
  const successfulReferrals = customer.successfulReferrals ?? 0;
  const address = {
    street: "",
    city: customer.address?.city || "",
    state: customer.address?.state || "",
    country: customer.address?.country || "",
  };
  const location = [customer.address?.city, customer.address?.state]
    .filter(Boolean)
    .join(", ");

  return {
    id,
    name: customer.fullName || customer.name || "Unnamed Customer",
    mobileNumber: customer.mobileNumber || customer.phone || "",
    email: customer.email || "",
    avatar: customer.avatarUrl || customer.avatar || customer.profileImage || null,
    roleId: customer.roleId || customer.role?.id || "",
    address,
    location: location || customer.address?.country || "N/A",
    source: customer.source || "ONLINE",
    totalOrders,
    amountSpent,
    rewardsEarned,
    walletBalance,
    successfulReferrals,
    status:
      customer.status || (customer.isActive === false ? "INACTIVE" : "ACTIVE"),
    joinedAt:
      customer.joinedAt || customer.createdAt || new Date().toISOString(),
  };
};

const CustomerAvatar = ({
  name,
  src,
  className = "h-9 w-9",
}: {
  name: string;
  src?: string | null;
  className?: string;
}) => {
  const [failed, setFailed] = useState(false);
  const image = src && !failed ? src : null;

  if (image) {
    return (
      <img
        src={image}
        alt={`${name} avatar`}
        onError={() => setFailed(true)}
        className={`${className} shrink-0 rounded-full border object-cover`}
      />
    );
  }
  return (
    <div
      className={`${className} flex shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary`}
    >
      {name.slice(0, 1).toUpperCase()}
    </div>
  );
};

const getOrders = (customer: Customer) =>
  Array.from({ length: Math.min(customer.totalOrders, 5) }, (_, index) => ({
    id: `ORD-${customer.id.slice(-4).toUpperCase()}-${1001 + index}`,
    source:
      index % 2 === 0 ? (customer.source === "OFFLINE" ? "POS" : "Online") : "POS",
    date: new Date(
      new Date(customer.joinedAt).getTime() + (index + 1) * 86400000 * 9,
    ).toISOString(),
    amount: Math.max(
      350,
      Math.round(customer.amountSpent / Math.max(customer.totalOrders, 1)),
    ),
    paymentStatus: index % 4 === 0 ? "Pending" : "Paid",
    orderStatus: index % 3 === 0 ? "Processing" : "Completed",
  }));

const getWalletTransactions = (customer: Customer) => {
  const transactions = [
    {
      type: "Referral Reward",
      amount: Math.min(customer.rewardsEarned, 250),
      reference: `REF-${customer.id.slice(-4).toUpperCase()}`,
    },
    { type: "Wallet Redemption", amount: -100, reference: "Order payment" },
    { type: "Refund Credit", amount: 150, reference: "Refund adjustment" },
  ];
  let balance = Math.max(customer.walletBalance - 300, 0);

  return transactions.map((transaction, index) => {
    balance += transaction.amount;
    return {
      date: new Date(Date.now() - (index + 1) * 86400000 * 4).toISOString(),
      type: transaction.type,
      amount: transaction.amount,
      balanceAfter: Math.max(balance, 0),
      reference: transaction.reference,
    };
  });
};

const getReferralRows = (customer: Customer) =>
  Array.from(
    { length: Math.min(customer.successfulReferrals || 1, 4) },
    (_, index) => ({
      id: `ref-${customer.id}-${index + 1}`,
      name: ["Aarav Mehta", "Diya Shah", "Kabir Rao", "Mira Patel"][index],
      mobileNumber: ["9876514455", "9876501122", "9876503355", "9876505577"][
        index
      ],
      joinedDate: new Date(
        Date.now() - (index + 1) * 86400000 * 13,
      ).toISOString(),
      firstPurchaseDate:
        index < customer.successfulReferrals
          ? new Date(Date.now() - (index + 1) * 86400000 * 9).toISOString()
          : null,
      purchaseAmount:
        index < customer.successfulReferrals ? 3200 + index * 1450 : 0,
      rewardEarned: index < customer.successfulReferrals ? 150 + index * 50 : 0,
    }),
  );

export default function CustomersPage() {
  const { toast } = useToast();
  const router = useRouter();
  const route = "/customers";
  const [searchTerm, setSearchTerm] = useFilterPrefs(route, "searchTerm", "");
  const [searchInput, setSearchInput] = useFilterPrefs(route, "searchInput", "");
  const [selectedSource, setSelectedSource] = useFilterPrefs(route, "selectedSource", "all" as "all" | CustomerSource);
  const [selectedStatus, setSelectedStatus] = useFilterPrefs(route, "selectedStatus", "all" as "all" | CustomerStatus);
  const [joinedDates, setJoinedDates] = useFilterPrefs(route, "joinedDates", { startDate: "", endDate: "" });
  const [draftJoinedDates, setDraftJoinedDates] = useState(joinedDates);
  const [currentPage, setCurrentPage] = useFilterPrefs(route, "currentPage", 1);
  const [pageSize, setPageSize] = useFilterPrefs(route, "pageSize", defaultPageSize);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [customerToDeactivate, setCustomerToDeactivate] =
    useState<Customer | null>(null);
  const [customerToExtendWallet, setCustomerToExtendWallet] =
    useState<Customer | null>(null);
  const [form, setForm] = useState<CustomerForm>(emptyForm);
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const exportInFlight = useRef(false);

  const customerFilters = new URLSearchParams({
    sortBy: "createdAt",
    order: "desc",
  });
  if (searchTerm.trim()) customerFilters.set("search", searchTerm.trim());
  if (joinedDates.startDate) customerFilters.set("startDate", joinedDates.startDate);
  if (joinedDates.endDate) customerFilters.set("endDate", joinedDates.endDate);
  if (selectedSource !== "all") customerFilters.set("source", selectedSource);
  if (selectedStatus !== "all") customerFilters.set("status", selectedStatus);

  const customerQuery = new URLSearchParams(customerFilters);
  customerQuery.set("page", String(currentPage));
  customerQuery.set("itemPerPage", String(pageSize));

  const {
    data: customersData,
    loading: customersLoading,
    error: customersError,
    refetch: refetchCustomers,
  } = useApi<CustomersResponse>(
    `${API_ROUTES.users.base}/customers?${customerQuery.toString()}`,
  );

  const customers = useMemo(
    () =>
      (customersData?.customers || []).map((customer, index) =>
        normalizeCustomer(customer, index),
      ),
    [customersData],
  );

  const totalPages = Math.max(1, Number(customersData?.pages || 1));
  const hasFilters =
    !!searchTerm ||
    !!searchInput ||
    !!joinedDates.startDate ||
    !!joinedDates.endDate ||
    !!draftJoinedDates.startDate ||
    !!draftJoinedDates.endDate ||
    selectedSource !== "all" ||
    selectedStatus !== "all";

  const stats = {
    total: Number(customersData?.total || 0),
    active: selectedStatus === "INACTIVE" ? 0 : Number(customersData?.total || 0),
    walletBalance: customers.reduce(
      (sum, customer) => sum + customer.walletBalance,
      0,
    ),
    successfulReferrals: customers.reduce(
      (sum, customer) => sum + customer.successfulReferrals,
      0,
    ),
  };

  const resetFilters = () => {
    setSearchTerm("");
    setSearchInput("");
    setSelectedSource("all");
    setSelectedStatus("all");
    const emptyDates = { startDate: "", endDate: "" };
    setJoinedDates(emptyDates);
    setDraftJoinedDates(emptyDates);
    setCurrentPage(1);
  };

  const exportCustomers = async () => {
    if (exportInFlight.current) return;
    exportInFlight.current = true;
    setExporting(true);
    try {
      const response = await apiFetch(
        API_ROUTES.users.customersExport + "?" + customerFilters.toString(),
        { method: "GET", cache: "no-store" },
      );
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data?.message || data?.error || "Failed to export customers.");
      }

      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = response.headers.get("content-disposition")?.match(/filename="([^"]+\.xlsx)"/i)?.[1] || "customers.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      toast({
        title: "Unable to export customers",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      exportInFlight.current = false;
      setExporting(false);
    }
  };

  const openCustomerDetail = (customer: Customer) => {
    router.push(`/customers/${encodeURIComponent(customer.id)}`);
  };


  const openEditDialog = (customer: Customer) => {
    setEditingCustomer(customer);
    setForm({
      fullName: customer.name,
      phone: normalizeMobile(customer.mobileNumber),
      email: customer.email,
      avatar: null,
      avatarUrl: customer.avatar || "",
      status: customer.status,
      roleId: customer.roleId,
    });
    setFormError("");
    setIsFormOpen(true);
  };

  const handleSaveCustomer = async () => {
    if (!editingCustomer) return;

    if (!form.fullName.trim()) {
      setFormError("Full name is required.");
      return;
    }
    if (!form.phone.trim()) {
      setFormError("Phone number is required.");
      return;
    }
    if (normalizeMobile(form.phone).length !== 10) {
      setFormError("Enter a valid 10 digit mobile number.");
      return;
    }

    setIsSaving(true);

    try {
      const payload = new FormData();
      payload.set("fullName", form.fullName.trim());
      payload.set("phone", normalizeMobile(form.phone));
      payload.set("email", form.email.trim());
      payload.set("status", form.status);
      if (form.roleId.trim()) payload.set("roleId", form.roleId.trim());
      if (form.avatar) payload.set("avatar", form.avatar);

      const response = await apiFetch(
        `${API_ROUTES.users.base}/customers/${encodeURIComponent(editingCustomer.id)}`,
        { method: "PATCH", body: payload },
      );
      const result = (await response.json().catch(() => ({}))) as {
        message?: string;
      };
      if (!response.ok) {
        throw new Error(result.message || "Failed to update customer.");
      }

      toast({
        title: "Success",
        description: result.message || "Customer updated successfully.",
      });
      setIsFormOpen(false);
      setEditingCustomer(null);
      setForm(emptyForm);
      refetchCustomers();
    } catch (error) {
      toast({
        title: "Error",
        description:
          error instanceof Error ? error.message : "Failed to save customer.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeactivateCustomer = async () => {
    if (!customerToDeactivate) return;
    setIsSaving(true);

    try {
      const payload = new FormData();
      payload.set("status", "INACTIVE");
      const response = await apiFetch(
        `${API_ROUTES.users.base}/customers/${encodeURIComponent(customerToDeactivate.id)}`,
        { method: "PATCH", body: payload },
      );
      const result = (await response.json().catch(() => ({}))) as {
        message?: string;
      };
      if (!response.ok) {
        throw new Error(result.message || "Failed to deactivate customer.");
      }

      toast({
        title: "Success",
        description: result.message || "Customer deactivated successfully.",
      });
      setCustomerToDeactivate(null);
      refetchCustomers();
    } catch (error) {
      toast({
        title: "Error",
        description:
          error instanceof Error
            ? error.message
            : "Failed to deactive customer.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleExtendWallet = async () => {
    if (!customerToExtendWallet) return;
    setIsSaving(true);

    try {
      const response = await apiFetch(`${API_ROUTES.wallet.base}/extend-expiry`, {
        method: "POST",
        body: JSON.stringify({
          customerId: customerToExtendWallet.id,
          extensionDays: 30,
        }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        message?: string;
      };
      if (!response.ok) {
        throw new Error(result.message || "Failed to extend wallet expiry.");
      }

      toast({
        title: "Success",
        description:
          result.message || `Wallet expiry extended by 30 days for ${customerToExtendWallet.name}.`,
      });
      setCustomerToExtendWallet(null);
      refetchCustomers();
    } catch (error) {
      toast({
        title: "Error",
        description:
          error instanceof Error
            ? error.message
            : "Failed to extend wallet expiry.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (customersError && !customersData) {
    return (
      <Card className="border-destructive/30">
        <CardHeader>
          <CardTitle>Unable to load customers</CardTitle>
          <CardDescription>{customersError}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={refetchCustomers}>Retry</Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Customer Management
          </h1>
          <p className="text-muted-foreground">
            Manage online and in-store customers
          </p>
        </div>
        <Dialog
          open={isFormOpen}
          onOpenChange={(open) => {
            setIsFormOpen(open);
            if (!open) {
              setEditingCustomer(null);
              setForm(emptyForm);
              setFormError("");
            }
          }}
        >
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <DialogTitle>Edit Customer</DialogTitle>
              <DialogDescription>
                Update the customer profile fields supported by the customer API.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2">
              {formError && (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive sm:col-span-2">
                  {formError}
                </div>
              )}
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="customer-name">Full Name *</Label>
                <Input
                  id="customer-name"
                  value={form.fullName}
                  onChange={(event) =>
                    setForm({ ...form, fullName: event.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="mobile-number">Phone *</Label>
                <Input
                  id="mobile-number"
                  value={form.phone}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      phone: normalizeMobile(event.target.value),
                    })
                  }
                  inputMode="numeric"
                  maxLength={10}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={form.email}
                  onChange={(event) =>
                    setForm({ ...form, email: event.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="customer-avatar">Avatar</Label>
                <Input
                  id="customer-avatar"
                  type="file"
                  accept="image/*"
                  onChange={(event) =>
                    setForm({
                      ...form,
                      avatar: event.target.files?.[0] || null,
                    })
                  }
                />
                {(form.avatar || form.avatarUrl) && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    {form.avatarUrl && !form.avatar && (
                      <img
                        src={form.avatarUrl}
                        alt="Current customer avatar"
                        className="h-8 w-8 rounded-full border object-cover"
                      />
                    )}
                    <span className="truncate">
                      {form.avatar?.name || "Current avatar"}
                    </span>
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select
                  value={form.status}
                  onValueChange={(value: CustomerStatus) =>
                    setForm({ ...form, status: value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="INACTIVE">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="customer-role-id">Role ID</Label>
                <Input
                  id="customer-role-id"
                  value={form.roleId}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      roleId: event.target.value,
                    })
                  }
                  placeholder="Customer role UUID"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setIsFormOpen(false)}
                disabled={isSaving}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSaveCustomer}
                disabled={isSaving || !editingCustomer}
              >
                {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                Update Customer
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <KpiCard
          title="Total Customers"
          value={stats.total.toLocaleString("en-IN")}
          icon={Users}
        />
        <KpiCard
          title="Active Customers"
          value={stats.active.toLocaleString("en-IN")}
          icon={CheckCircle2}
        />
        <KpiCard
          title="Total Wallet Balance"
          value={formatCurrency(stats.walletBalance)}
          icon={Wallet}
        />
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <CardTitle>Customer Database</CardTitle>
            <CardDescription>
              Unified online and offline customer profiles
            </CardDescription>
          </div>
          <Button type="button" variant="outline" onClick={() => void exportCustomers()} disabled={exporting}>
            {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            {exporting ? "Exporting..." : "Export Excel"}
          </Button>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-col gap-3 lg:flex-row">
            <div className="flex flex-1 gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      setSearchTerm(searchInput.trim());
                      setCurrentPage(1);
                    }
                  }}
                  placeholder="Search customers"
                  className="pl-10"
                />
              </div>
              <Button
                type="button"
                onClick={() => {
                  setSearchTerm(searchInput.trim());
                  setCurrentPage(1);
                }}
              >
                <Search className="h-4 w-4" />
                Search
              </Button>
            </div>
            <Select
              value={selectedSource}
              onValueChange={(value: "all" | CustomerSource) => {
                setSelectedSource(value);
                setCurrentPage(1);
              }}
            >
              <SelectTrigger className="lg:w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Sources</SelectItem>
                <SelectItem value="ONLINE">Online</SelectItem>
                <SelectItem value="OFFLINE">Offline</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={selectedStatus}
              onValueChange={(value: "all" | CustomerStatus) => {
                setSelectedStatus(value);
                setCurrentPage(1);
              }}
            >
              <SelectTrigger className="lg:w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="INACTIVE">Inactive</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              onClick={resetFilters}
              disabled={!hasFilters}
            >
              <RotateCcw className="h-4 w-4" />
              Reset Filters
            </Button>
          </div>

          <div
            role="group"
            aria-label="Customer join date range"
            className="grid gap-3 sm:flex sm:flex-wrap sm:items-end"
          >
            <div className="space-y-2">
              <Label htmlFor="customer-start-date">Joined from</Label>
              <div className="flex items-center gap-1">
                <DateInput
                  id="customer-start-date"
                  value={draftJoinedDates.startDate}
                  max={draftJoinedDates.endDate || undefined}
                  onChange={(startDate) => setDraftJoinedDates((dates) => ({ ...dates, startDate }))}
                />
                {draftJoinedDates.startDate && (
                  <Button type="button" variant="ghost" aria-label="Clear start date"
                    onClick={() => setDraftJoinedDates((dates) => ({ ...dates, startDate: "" }))}>
                    Clear
                  </Button>
                )}
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="customer-end-date">Joined through</Label>
              <div className="flex items-center gap-1">
                <DateInput
                  id="customer-end-date"
                  value={draftJoinedDates.endDate}
                  min={draftJoinedDates.startDate || undefined}
                  onChange={(endDate) => setDraftJoinedDates((dates) => ({ ...dates, endDate }))}
                />
                {draftJoinedDates.endDate && (
                  <Button type="button" variant="ghost" aria-label="Clear end date"
                    onClick={() => setDraftJoinedDates((dates) => ({ ...dates, endDate: "" }))}>
                    Clear
                  </Button>
                )}
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setJoinedDates(draftJoinedDates);
                setCurrentPage(1);
              }}
            >
              Apply Dates
            </Button>
          </div>

          {customersLoading ? (
            <div className="flex min-h-[340px] items-center justify-center rounded-xl border border-dashed">
              <div className="text-center">
                <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
                <p className="mt-2 text-sm text-muted-foreground">
                  Loading customers...
                </p>
              </div>
            </div>
          ) : customers.length === 0 ? (
            <div className="rounded-xl border border-dashed py-12 text-center">
              <Users className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
              <h3 className="font-semibold">No Customers Found</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Try adjusting or resetting the filters.
              </p>
              <div className="mt-4 flex justify-center">
                <Button variant="outline" onClick={resetFilters}>
                  Reset Filters
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-xl border lg:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Customer</TableHead>
                      <TableHead>Contact</TableHead>
                      <TableHead>Source</TableHead>
                      <TableHead>Total Orders</TableHead>
                      <TableHead>Amount Spent</TableHead>
                      <TableHead>Wallet Balance</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-center">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {customers.map((customer) => (
                      <TableRow key={customer.id}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <CustomerAvatar
                              name={customer.name}
                              src={customer.avatar}
                            />
                            <div>
                              <p className="font-medium">{customer.name}</p>
                              <p className="text-sm text-muted-foreground">
                                Joined {formatDate(customer.joinedAt)}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="space-y-1 text-sm">
                            <p>{formatAdminPhone(customer.mobileNumber, "N/A")}</p>
                            <p className="text-muted-foreground">
                              {customer.email || "No email"}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={sourceBadgeClass(customer.source)}
                          >
                            {customer.source}
                          </Badge>
                        </TableCell>
                        <TableCell>{customer.totalOrders}</TableCell>
                        <TableCell>
                          {formatCurrency(customer.amountSpent)}
                        </TableCell>
                        <TableCell>
                          {formatCurrency(customer.walletBalance)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={statusBadgeClass(customer.status)}
                          >
                            {customer.status === "ACTIVE"
                              ? "Active"
                              : "Inactive"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <CustomerActions
                            customer={customer}
                            onView={(selectedCustomer) =>
                              openCustomerDetail(selectedCustomer)
                            }
                            onEdit={openEditDialog}
                            onDeactivate={setCustomerToDeactivate}
                            onExtendWallet={setCustomerToExtendWallet}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="space-y-3 lg:hidden">
                {customers.map((customer) => (
                  <div
                    key={customer.id}
                    className="rounded-xl border bg-white p-4 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <CustomerAvatar
                          name={customer.name}
                          src={customer.avatar}
                        />
                        <div>
                          <p className="font-semibold">{customer.name}</p>
                          <p className="text-sm text-muted-foreground">
                            Joined {formatDate(customer.joinedAt)}
                          </p>
                        </div>
                      </div>
                      <CustomerActions
                        customer={customer}
                        onView={(selectedCustomer) =>
                          openCustomerDetail(selectedCustomer)
                        }
                        onEdit={openEditDialog}
                        onDeactivate={setCustomerToDeactivate}
                        onExtendWallet={setCustomerToExtendWallet}
                      />
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                      <MobileMetric
                        label="Mobile"
                        value={formatAdminPhone(customer.mobileNumber, "N/A")}
                      />
                      <MobileMetric
                        label="Location"
                        value={customer.location}
                      />
                      <MobileMetric
                        label="Orders"
                        value={String(customer.totalOrders)}
                      />
                      <MobileMetric
                        label="Amount Spent"
                        value={formatCurrency(customer.amountSpent)}
                      />
                      <MobileMetric
                        label="Wallet"
                        value={formatCurrency(customer.walletBalance)}
                      />
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Badge
                        variant="outline"
                        className={sourceBadgeClass(customer.source)}
                      >
                        {customer.source}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={statusBadgeClass(customer.status)}
                      >
                        {customer.status === "ACTIVE" ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted-foreground">
                  Showing{" "}
                  {customers.length === 0
                    ? 0
                    : (currentPage - 1) * pageSize + 1}
                  -
                  {Math.min(
                    (currentPage - 1) * pageSize + customers.length,
                    Number(customersData?.total || 0),
                  )}{" "}
                  of {Number(customersData?.total || 0)} customers
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={String(pageSize)}
                    onValueChange={(value) => {
                      setPageSize(Number(value));
                      setCurrentPage(1);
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
                    onClick={() =>
                      setCurrentPage((page) => Math.max(1, page - 1))
                    }
                    disabled={currentPage === 1}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setCurrentPage((page) => Math.min(totalPages, page + 1))
                    }
                    disabled={currentPage === totalPages}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={!!customerToExtendWallet}
        onOpenChange={(open) => !open && setCustomerToExtendWallet(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Extend Wallet</DialogTitle>
            <DialogDescription>
              Extend the wallet expiry for {customerToExtendWallet?.name} by 30
              days?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCustomerToExtendWallet(null)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button onClick={handleExtendWallet} disabled={isSaving}>
              {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              Extend by 30 Days
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!customerToDeactivate}
        onOpenChange={(open) => !open && setCustomerToDeactivate(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Deactive Customer</DialogTitle>
            <DialogDescription>
              Are you sure you want to deactive {customerToDeactivate?.name}?
              The customer profile will remain available for history.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCustomerToDeactivate(null)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeactivateCustomer}
              disabled={isSaving}
            >
              {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              Deactive Customer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function KpiCard({
  title,
  value,
  icon: Icon,
}: {
  title: string;
  value: string;
  icon: typeof Users;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
      </CardContent>
    </Card>
  );
}

function CustomerActions({
  customer,
  onView,
  onEdit,
  onDeactivate,
  onExtendWallet,
}: {
  customer: Customer;
  onView: (customer: Customer) => void;
  onEdit: (customer: Customer) => void;
  onDeactivate: (customer: Customer) => void;
  onExtendWallet: (customer: Customer) => void;
}) {
  return (
    <div className="flex justify-center">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            aria-label={`Actions for ${customer.name}`}
          >
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onClick={() => onView(customer)}>
            <Eye className="h-4 w-4" />
            View Customer
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onEdit(customer)}>
            <Edit className="h-4 w-4" />
            Edit Customer
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => onExtendWallet(customer)}
            disabled={customer.status === "INACTIVE"}
          >
            <Wallet className="h-4 w-4" />
            Extend Wallet
          </DropdownMenuItem>
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            onClick={() => onDeactivate(customer)}
            disabled={customer.status === "INACTIVE"}
          >
            <UserX className="h-4 w-4" />
            Deactive Customer
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function MobileMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 truncate font-medium">{value}</p>
    </div>
  );
}

function CustomerDetailSheet({
  customer,
  onOpenChange,
  initialTab,
  onViewCustomer,
}: {
  customer: Customer | null;
  onOpenChange: (open: boolean) => void;
  initialTab: CustomerDetailTab;
  onViewCustomer: (customer: Customer) => void;
}) {
  const { toast } = useToast();
  const customerId = customer?.id;
  const {
    data: customerDetailsData,
    loading: customerDetailsLoading,
    error: customerDetailsError,
  } = useApi<CustomerDetailResponse>(
    customerId
      ? `${API_ROUTES.users.base}/customers/${encodeURIComponent(customerId)}`
      : `${API_ROUTES.users.base}/customers`,
    undefined,
    Boolean(customerId),
  );

  if (!customer) return null;

  const detailPayload =
    customerDetailsData?.customer ||
    customerDetailsData?.data ||
    customerDetailsData;
  const detailId = detailPayload?.id || detailPayload?._id;
  const hasCurrentCustomerDetails = detailId === customer.id;
  const detailedCustomer = hasCurrentCustomerDetails
    ? normalizeCustomer(
        {
          ...customer,
          ...detailPayload,
          address: {
            ...customer.address,
            ...detailPayload?.address,
          },
        },
        0,
      )
    : customer;
  const customerDetails = hasCurrentCustomerDetails ? detailPayload : null;
  // normalizeCustomer already resolves avatarUrl/avatar, and falls back to the
  // list row's avatar when the detail payload omits both.
  const customerDetailsAvatar = detailedCustomer.avatar;

  const orders = getOrders(detailedCustomer);
  const walletTransactions = getWalletTransactions(detailedCustomer);
  const referralRows = getReferralRows(detailedCustomer);
  const referralCode =
    customerDetails?.referralCode ||
    `LN-${detailedCustomer.id.slice(-5).toUpperCase()}`;
  const qualifiedReferrals = referralRows.filter(
    (referral) => referral.firstPurchaseDate,
  ).length;
  const referralRevenue = referralRows.reduce(
    (sum, referral) => sum + referral.purchaseAmount,
    0,
  );
  const copyReferralValue = async (label: string, value: string) => {
    await navigator.clipboard?.writeText(value);
    toast({ title: "Copied", description: `${label} copied successfully.` });
  };
  const openReferredCustomer = (
    referral: ReturnType<typeof getReferralRows>[number],
  ) => {
    onViewCustomer({
      id: referral.id,
      name: referral.name,
      mobileNumber: referral.mobileNumber,
      email: "",
      avatar: null,
      roleId: "",
      address: { street: "", city: "", state: "", country: "" },
      location: "N/A",
      source: "ONLINE",
      totalOrders: referral.firstPurchaseDate ? 1 : 0,
      amountSpent: referral.purchaseAmount,
      rewardsEarned: 0,
      walletBalance: 0,
      successfulReferrals: 0,
      status: "ACTIVE",
      joinedAt: referral.joinedDate,
    });
  };

  return (
    <Sheet open={!!customer} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-3xl">
        <SheetHeader>
          <div className="flex items-center gap-3">
            <CustomerAvatar
              name={detailedCustomer.name}
              src={customerDetailsAvatar}
              className="h-11 w-11"
            />
            <div>
              <SheetTitle>{detailedCustomer.name}</SheetTitle>
              {customerDetailsLoading && (
                <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Loading latest customer details...
                </div>
              )}
            </div>
          </div>
          <SheetDescription>
            Customer profile, orders, wallet transactions, and referral history.
          </SheetDescription>
        </SheetHeader>

        {customerDetailsError && (
          <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            Could not load the latest customer details. Showing the information
            available from the customer list.
          </p>
        )}

        <Tabs defaultValue={initialTab} className="mt-6">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="orders">Orders</TabsTrigger>
            <TabsTrigger value="wallet">Wallet</TabsTrigger>
            <TabsTrigger value="referrals">Referrals</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <DetailItem label="Customer name" value={detailedCustomer.name} />
              <DetailItem
                label="Mobile number"
                value={formatAdminPhone(detailedCustomer.mobileNumber, "N/A")}
              />
              <DetailItem
                label="Email"
                value={detailedCustomer.email || "No email"}
              />
              <DetailItem label="Location" value={detailedCustomer.location} />
              <DetailItem
                label="Address"
                value={
                  [
                    detailedCustomer.address.street,
                    detailedCustomer.address.city,
                    detailedCustomer.address.state,
                    detailedCustomer.address.country,
                  ]
                    .filter(Boolean)
                    .join(", ") || "Not added"
                }
              />
              <DetailItem
                label="User type"
                value={customerDetails?.userType || sourceLabel(detailedCustomer.source)}
              />
              <DetailItem
                label="Role"
                value={
                  customerDetails?.role?.name ||
                  customerDetails?.role?.title ||
                  "Customer"
                }
              />
              <DetailItem
                label="Created date"
                value={formatDate(
                  customerDetails?.createdAt || detailedCustomer.joinedAt,
                )}
              />
              <DetailItem
                label="Status"
                value={
                  detailedCustomer.status === "ACTIVE" ? "Active" : "Inactive"
                }
              />
              <DetailItem
                label="Referral code"
                value={customerDetails?.referralCode || "Not available"}
              />
              {customerDetails?.updatedAt && (
                <DetailItem
                  label="Last updated"
                  value={formatDate(customerDetails.updatedAt)}
                />
              )}
              <DetailItem
                label="Total Orders"
                value={String(detailedCustomer.totalOrders)}
              />
              <DetailItem
                label="Total Spent"
                value={formatCurrency(detailedCustomer.amountSpent)}
              />
              <DetailItem
                label="Rewards Earned"
                value={formatCurrency(detailedCustomer.rewardsEarned)}
              />
              <DetailItem
                label="Wallet Balance"
                value={formatCurrency(detailedCustomer.walletBalance)}
              />
            </div>
          </TabsContent>

          <TabsContent value="orders" className="mt-5">
            <ResponsiveDetailTable
              headers={[
                "Order ID",
                "Order Source",
                "Order Date",
                "Order Amount",
                "Payment Status",
                "Order Status",
              ]}
              rows={orders.map((order) => [
                order.id,
                order.source,
                formatDate(order.date),
                formatCurrency(order.amount),
                order.paymentStatus,
                order.orderStatus,
              ])}
            />
          </TabsContent>

          <TabsContent value="wallet" className="mt-5">
            <ResponsiveDetailTable
              headers={[
                "Date",
                "Transaction Type",
                "Amount",
                "Balance After Transaction",
                "Reference",
              ]}
              rows={walletTransactions.map((transaction) => [
                formatDate(transaction.date),
                transaction.type,
                formatCurrency(transaction.amount),
                formatCurrency(transaction.balanceAfter),
                transaction.reference,
              ])}
            />
          </TabsContent>

          <TabsContent value="referrals" className="mt-5 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <DetailItem
                label="Total Referrals"
                value={String(
                  Math.max(
                    detailedCustomer.successfulReferrals,
                    referralRows.length,
                  ),
                )}
              />
              <DetailItem
                label="Qualified Referrals"
                value={String(qualifiedReferrals)}
              />
              <DetailItem
                label="Referral Revenue"
                value={formatCurrency(referralRevenue)}
              />
              <DetailItem
                label="Rewards Earned"
                value={formatCurrency(detailedCustomer.rewardsEarned)}
              />
            </div>
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Referral Code</CardTitle>
                <CardDescription>
                  Shareable code for this customer.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="rounded-xl border bg-slate-50 p-3">
                  <p className="text-xs font-medium uppercase text-muted-foreground">
                    Referral Code
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <p className="font-semibold">{referralCode}</p>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        copyReferralValue("Referral code", referralCode)
                      }
                    >
                      <Copy className="h-4 w-4" />
                      Copy Code
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
            <ResponsiveDetailTable
              headers={[
                "Referred Customer",
                "Joined Date",
                "First Purchase Date",
                "Purchase Amount",
                "Reward Earned",
              ]}
              rows={referralRows.map((referral) => [
                <button
                  className="font-medium hover:underline"
                  onClick={() => openReferredCustomer(referral)}
                >
                  {referral.name}
                </button>,
                formatDate(referral.joinedDate),
                referral.firstPurchaseDate
                  ? formatDate(referral.firstPurchaseDate)
                  : "Not completed",
                formatCurrency(referral.purchaseAmount),
                formatCurrency(referral.rewardEarned),
              ])}
            />
          </TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border bg-white p-4">
      <p className="text-xs font-medium uppercase text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 font-semibold">{value}</p>
    </div>
  );
}

function ResponsiveDetailTable({
  headers,
  rows,
}: {
  headers: string[];
  rows: React.ReactNode[][];
}) {
  return (
    <div className="overflow-x-auto rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow>
            {headers.map((header) => (
              <TableHead key={header}>{header}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, index) => (
            <TableRow key={index}>
              {row.map((cell, cellIndex) => (
                <TableCell key={`${index}-${cellIndex}`}>{cell}</TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
