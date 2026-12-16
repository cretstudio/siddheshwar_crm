"use client"

import Link from "next/link"
import { useState, type ReactNode } from "react"
import { useParams, useRouter } from "next/navigation"
import { ArrowLeft, Loader2, Users } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useApi } from "@/hooks/use-api"
import { API_ROUTES } from "@/lib/api-routes"
import { formatAdminPhone } from "@/lib/admin-phone-display"
import { formatDisplayDate } from "@/lib/date"
import {
  formatCustomerDateTime,
  formatCustomerPhone,
} from "@/lib/customer-detail-display"

type CustomerDetailsResponse = {
  message?: string
  customer?: {
    id: string
    fullName?: string
    countryCode?: string | null
    phone?: string
    mobileNumber?: string | null
    email?: string
    avatar?: string | null
    userType?: string
    source?: string | null
    status?: string
    referralCode?: string | null
    roleId?: string | null
    role?: {
      id?: string
      name?: string
      description?: string | null
      permissions?: Array<{ id?: string; accessElement?: string }>
    } | null
    createdAt?: string
    updatedAt?: string
    totalOrders?: number
    totalSpent?: number
    walletBalance?: number
    rewardsEarned?: number
    referrals?: {
      totalReferrals?: number
      qualifiedReferrals?: number
      referralRevenue?: number
      rewardsEarned?: number
      referralCode?: string | null
      customers?: Array<{
        customerId?: string
        referredCustomerName?: string
        joinedDate?: string
        firstPurchaseDate?: string | null
        purchaseAmount?: number
        rewardsEarned?: number
      }>
    } | null
  }
}

type CustomerDetailPanel = "orders" | "wallet" | "addresses" | null

type CustomerOrdersResponse = {
  orders?: Array<{ id: string; orderNumber: string; orderSource: string; paymentStatus: string; orderStatus: string; deliveryStatus: string; orderDate: string }>
  total?: number
  pages?: number
  currentPage?: number
}

type CustomerWalletResponse = {
  walletSummary?: {
    totalCredits?: number
    totalDebits?: number
    totalRedemptions?: number
    lastActivity?: string | null
    currentWalletBalance?: number
  }
  transactions?: Array<{
    createdDate?: string
    type?: string
    amount?: number
    balance?: number
  }>
  total?: number
  pages?: number
  currentPage?: number
}

type CustomerAddressesResponse = {
  addresses?: Array<{ id: string; label?: string; fullName?: string; phone?: string; alternateNumber?: string; addressLine1?: string; addressLine2?: string | null; landmark?: string | null; city?: string; state?: string; country?: string; postalCode?: string; isDefault?: boolean }>
  total?: number
}

const formatCurrency = (value?: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(value || 0)

const formatDate = (value?: string | null) => formatDisplayDate(value, "-")

export default function CustomerDetailsPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const customerId = Array.isArray(params.id) ? params.id[0] : params.id
  const { data, loading, error, refetch } = useApi<CustomerDetailsResponse>(
    `${API_ROUTES.users.base}/customers/${encodeURIComponent(customerId)}`,
    undefined,
    Boolean(customerId),
  )
  const customer = data?.customer
  const [detailPanel, setDetailPanel] = useState<CustomerDetailPanel>(null)

  if (loading) {
    return <div className="flex min-h-[420px] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
  }

  if (error || !customer) {
    return (
      <Card className="mx-auto mt-12 max-w-md">
        <CardContent className="p-8 text-center">
          <p className="text-sm text-muted-foreground">{error || "Customer details could not be loaded."}</p>
          <div className="mt-4 flex justify-center gap-2">
            <Button variant="outline" asChild><Link href="/customers">Back</Link></Button>
            <Button onClick={refetch}>Retry</Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  const referrals = customer.referrals
  const referralCustomers = referrals?.customers || []
  const customerPhone = formatCustomerPhone(customer.countryCode, customer.phone, customer.mobileNumber)
  const statusClass = customer.status === "ACTIVE"
    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
    : "border-slate-200 bg-slate-50 text-slate-600"

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" asChild>
            <Link href="/customers"><ArrowLeft className="h-4 w-4" /><span className="sr-only">Back to customers</span></Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Customer Details</h1>
            <p className="text-sm text-muted-foreground">Customer profile, order value, wallet, and referrals.</p>
          </div>
        </div>
        <Badge variant="outline" className={statusClass}>{customer.status || "Unknown"}</Badge>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
          {customer.avatar ? (
            <img src={customer.avatar} alt={`${customer.fullName || "Customer"} profile`} className="h-16 w-16 rounded-full border object-cover" />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-xl font-semibold text-primary">
              {(customer.fullName || "C").slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><h2 className="text-xl font-semibold">{customer.fullName || "Unnamed customer"}</h2><Badge variant="secondary">{customer.userType || "CUSTOMER"}</Badge></div>
            <p className="mt-1 text-sm text-muted-foreground">
              {customer.email || "No email"}{customerPhone !== "No phone" ? `, ${customerPhone}` : ""}
            </p>
          </div>
          <div className="text-sm sm:text-right"><p className="text-muted-foreground">Referral code</p><p className="font-semibold">{customer.referralCode || referrals?.referralCode || "-"}</p></div>
        </CardContent>
      </Card>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Total Orders" value={String(customer.totalOrders || 0)} />
        <Metric label="Total Spent" value={formatCurrency(customer.totalSpent)} />
        <Metric label="Wallet Balance" value={formatCurrency(customer.walletBalance)} />
        <Metric label="Rewards Earned" value={formatCurrency(customer.rewardsEarned)} />
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Customer Activity</CardTitle>
          <CardDescription>Open customer-specific records in the detail slider.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <Button variant="outline" onClick={() => setDetailPanel("orders")}>Orders</Button>
          <Button variant="outline" onClick={() => setDetailPanel("wallet")}>Wallet Transactions</Button>
          <Button variant="outline" onClick={() => setDetailPanel("addresses")}>Addresses</Button>
        </CardContent>
      </Card>

      <section className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Profile Information</CardTitle><CardDescription>Data returned from the customer profile API.</CardDescription></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <Detail label="Customer ID" value={customer.id} />
            <Detail label="Phone" value={customerPhone} />
            <Detail label="Source" value={customer.source || "-"} />
            <Detail label="Created" value={formatCustomerDateTime(customer.createdAt)} />
            {customer.role?.permissions?.length ? <div className="sm:col-span-2"><Detail label="Permissions" value={customer.role.permissions.map((permission) => permission.accessElement).filter(Boolean).join(", ")} /></div> : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Referral Overview</CardTitle><CardDescription>Referral performance for this customer.</CardDescription></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <Metric label="Total Referrals" value={String(referrals?.totalReferrals || 0)} />
            <Metric label="Qualified Referrals" value={String(referrals?.qualifiedReferrals || 0)} />
            <Metric label="Referral Revenue" value={formatCurrency(referrals?.referralRevenue)} />
            <Metric label="Referral Rewards" value={formatCurrency(referrals?.rewardsEarned)} />
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader><CardTitle>Referred Customers</CardTitle><CardDescription>Customers associated with this referral code.</CardDescription></CardHeader>
        <CardContent>
          {referralCustomers.length ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader><TableRow><TableHead>Customer</TableHead><TableHead>Joined</TableHead><TableHead>First Purchase</TableHead><TableHead>Purchase Amount</TableHead><TableHead>Rewards Earned</TableHead></TableRow></TableHeader>
                <TableBody>
                  {referralCustomers.map((referral, index) => (
                    <TableRow key={referral.customerId || index}>
                      <TableCell>{referral.customerId ? <button className="font-medium hover:underline" onClick={() => router.push(`/customers/${encodeURIComponent(referral.customerId!)}`)}>{referral.referredCustomerName || "Unnamed customer"}</button> : referral.referredCustomerName || "Unnamed customer"}</TableCell>
                      <TableCell>{formatDate(referral.joinedDate)}</TableCell>
                      <TableCell>{formatDate(referral.firstPurchaseDate)}</TableCell>
                      <TableCell>{formatCurrency(referral.purchaseAmount)}</TableCell>
                      <TableCell>{formatCurrency(referral.rewardsEarned)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="flex min-h-32 flex-col items-center justify-center text-center text-sm text-muted-foreground"><Users className="mb-2 h-6 w-6" />No referred customers found.</div>
          )}
        </CardContent>
      </Card>
      <CustomerActivitySlider
        customerId={customer.id}
        panel={detailPanel}
        onOpenChange={(open) => !open && setDetailPanel(null)}
      />
    </div>
  )
}

function CustomerActivitySlider({
  customerId,
  panel,
  onOpenChange,
}: {
  customerId: string
  panel: CustomerDetailPanel
  onOpenChange: (open: boolean) => void
}) {
  const [ordersPage, setOrdersPage] = useState(1)
  const [walletPage, setWalletPage] = useState(1)
  const ordersUrl = `${API_ROUTES.orders.base}/customers/${encodeURIComponent(customerId)}?page=${ordersPage}&itemPerPage=10&sortBy=orderDate&order=desc`
  const walletUrl = `${API_ROUTES.wallet.base}/${encodeURIComponent(customerId)}/transactions?page=${walletPage}&itemPerPage=10&sortBy=createdAt&order=desc`
  const addressesUrl = `${API_ROUTES.addresses.base}/customers/${encodeURIComponent(customerId)}`
  const { data: ordersData, loading: ordersLoading, error: ordersError } = useApi<CustomerOrdersResponse>(ordersUrl, undefined, panel === "orders")
  const { data: walletData, loading: walletLoading, error: walletError } = useApi<CustomerWalletResponse>(walletUrl, undefined, panel === "wallet")
  const { data: addressesData, loading: addressesLoading, error: addressesError } = useApi<CustomerAddressesResponse>(addressesUrl, undefined, panel === "addresses")

  const title = panel === "orders" ? "Customer Orders" : panel === "wallet" ? "Wallet Transactions" : "Customer Addresses"
  const description = panel === "orders"
    ? "Order history for this customer."
    : panel === "wallet"
      ? "Wallet credits and debits for this customer."
      : "All active addresses for this customer."

  return (
    <Sheet open={Boolean(panel)} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-3xl">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        <div className="mt-6">
          {panel === "orders" ? (
            <SliderTable
              loading={ordersLoading}
              error={ordersError}
              emptyMessage="No customer orders found."
              headers={["Order Number", "Source", "Payment", "Order Status", "Delivery", "Date"]}
              rows={(ordersData?.orders || []).map((order) => [
                <Link
                  key={order.id}
                  href={`/orders/${encodeURIComponent(order.id)}`}
                  className="font-medium text-primary hover:underline"
                >
                  {order.orderNumber}
                </Link>,
                order.orderSource,
                readableStatus(order.paymentStatus),
                readableStatus(order.orderStatus),
                readableStatus(order.deliveryStatus),
                formatDate(order.orderDate),
              ])}
              page={ordersData?.currentPage || ordersPage}
              pages={ordersData?.pages || 1}
              total={ordersData?.total || 0}
              onPrevious={() => setOrdersPage((current) => Math.max(1, current - 1))}
              onNext={() => setOrdersPage((current) => current + 1)}
            />
          ) : panel === "wallet" ? (
            <div className="space-y-5">
              {walletData?.walletSummary ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <Metric label="Wallet Balance" value={formatCurrency(walletData.walletSummary.currentWalletBalance)} />
                  <Metric label="Total Credits" value={formatCurrency(walletData.walletSummary.totalCredits)} />
                  <Metric label="Total Debits" value={formatCurrency(walletData.walletSummary.totalDebits)} />
                  <Metric label="Total Redemptions" value={formatCurrency(walletData.walletSummary.totalRedemptions)} />
                  <Metric label="Last Activity" value={formatDate(walletData.walletSummary.lastActivity)} />
                </div>
              ) : null}
              <SliderTable
                loading={walletLoading}
                error={walletError}
                emptyMessage="No wallet transactions found."
                headers={["Date", "Type", "Amount", "Balance"]}
                rows={(walletData?.transactions || []).map((transaction) => [formatDate(transaction.createdDate), transaction.type || "-", formatCurrency(transaction.amount), formatCurrency(transaction.balance)])}
                page={walletData?.currentPage || walletPage}
                pages={walletData?.pages || 1}
                total={walletData?.total || 0}
                onPrevious={() => setWalletPage((current) => Math.max(1, current - 1))}
                onNext={() => setWalletPage((current) => current + 1)}
              />
            </div>
          ) : (
            <AddressList loading={addressesLoading} error={addressesError} addresses={addressesData?.addresses || []} />
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}

function SliderTable({
  loading,
  error,
  emptyMessage,
  headers,
  rows,
  page,
  pages,
  total,
  onPrevious,
  onNext,
}: {
  loading: boolean
  error: string | null
  emptyMessage: string
  headers: string[]
  rows: ReactNode[][]
  page: number
  pages: number
  total: number
  onPrevious: () => void
  onNext: () => void
}) {
  if (loading) return <div className="flex min-h-48 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
  if (error) return <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</p>
  if (!rows.length) return <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">{emptyMessage}</p>

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader><TableRow>{headers.map((header) => <TableHead key={header}>{header}</TableHead>)}</TableRow></TableHeader>
          <TableBody>{rows.map((row, rowIndex) => <TableRow key={rowIndex}>{row.map((cell, cellIndex) => <TableCell key={`${rowIndex}-${cellIndex}`}>{cell}</TableCell>)}</TableRow>)}</TableBody>
        </Table>
      </div>
      <div className="flex items-center justify-between"><p className="text-sm text-muted-foreground">{total} records</p><div className="flex items-center gap-2"><Button size="sm" variant="outline" disabled={page <= 1} onClick={onPrevious}>Previous</Button><span className="text-sm">Page {page} of {pages}</span><Button size="sm" variant="outline" disabled={page >= pages} onClick={onNext}>Next</Button></div></div>
    </div>
  )
}

function AddressList({ loading, error, addresses }: { loading: boolean; error: string | null; addresses: NonNullable<CustomerAddressesResponse["addresses"]> }) {
  if (loading) return <div className="flex min-h-48 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
  if (error) return <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</p>
  if (!addresses.length) return <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">No addresses found.</p>

  return <div className="space-y-3">{addresses.map((address) => <Card key={address.id}><CardContent className="space-y-3 p-4"><div className="flex items-center justify-between gap-3"><div><p className="font-semibold">{address.label || "Address"}</p><p className="text-sm text-muted-foreground">{address.fullName || "-"} {address.phone ? `, ${formatAdminPhone(address.phone, "-")}` : ""}</p></div>{address.isDefault ? <Badge>Default</Badge> : null}</div><p className="text-sm leading-6">{[address.addressLine1, address.addressLine2, address.landmark, address.city, address.state, address.country, address.postalCode].filter(Boolean).join(", ")}</p>{address.alternateNumber ? <p className="text-xs text-muted-foreground">Alternate number: {formatAdminPhone(address.alternateNumber, "-")}</p> : null}</CardContent></Card>)}</div>
}

function readableStatus(value: string) {
  return value ? value.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ") : "-"
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg border bg-white p-4"><p className="text-xs font-medium uppercase text-muted-foreground">{label}</p><p className="mt-1 text-lg font-semibold">{value}</p></div>
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg bg-muted/40 p-3"><p className="text-xs font-medium uppercase text-muted-foreground">{label}</p><p className="mt-1 break-words font-medium">{value || "-"}</p></div>
}
