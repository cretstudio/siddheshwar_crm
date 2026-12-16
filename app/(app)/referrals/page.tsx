"use client"

import type React from "react"
import { useMemo, useState } from "react"
import { Copy, Loader2, Search, TrendingUp, Trophy, Users, Wallet } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useToast } from "@/hooks/use-toast"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
import { useApi } from "@/hooks/use-api"
import { API_ROUTES } from "@/lib/api-routes"
import { formatAdminPhone } from "@/lib/admin-phone-display"
import { formatDisplayDate } from "@/lib/date"

interface ReferralCustomer {
  id: string
  name: string
  mobileNumber: string
  email?: string
}

type CustomerSource = "ONLINE" | "POS" | "BOTH"
type CustomerStatus = "ACTIVE" | "INACTIVE"
type CustomerDetailTab = "overview" | "orders" | "wallet" | "referrals"

interface ReferralCustomerProfile extends ReferralCustomer {
  email: string
  location: string
  address: string
  source: CustomerSource
  status: CustomerStatus
  joinedAt: string
  totalOrders: number
  totalSpent: number
  walletBalance: number
}

interface ReferralRelationship {
  id: string
  referralCode: string
  referrer: ReferralCustomer
  referredCustomer: ReferralCustomer
  registrationDate: string
  firstPurchaseDate: string | null
  orderNumber: string | null
  purchaseAmount: number
  rewardGenerated: number
  referrerReward: number
  referredCustomerReward: number
  referrerWalletTransaction: string | null
  referredCustomerWalletTransaction: string | null
}

const pageSize = 8

interface ReferralApiResponse {
  referrals?: Array<{
    id: string
    referrerUser?: { id?: string; name?: string; email?: string; phone?: string }
    referredUser?: { id?: string; name?: string; email?: string; phone?: string }
    qualifiedOrderDetails?: { id?: string; orderId?: string; orderAmount?: string | number } | null
    rewardAmount?: string | number
    status?: string
    qualifiedAt?: string | null
    rewardGenerated?: boolean
    rewardGeneratedAt?: string | null
    createdAt?: string
    updatedAt?: string
  }>
  total?: number
  pages?: number
  currentPage?: number
  itemPerPage?: number
}

const customerProfiles: Record<string, Partial<ReferralCustomerProfile>> = {
  "cus-001": {
    email: "asha@example.com",
    location: "Mumbai, Western",
    address: "Bandra West, Mumbai, Maharashtra, India",
    source: "ONLINE",
    joinedAt: "2026-02-19T10:00:00.000Z",
    totalOrders: 2,
    totalSpent: 20400,
    walletBalance: 2040,
  },
  "cus-002": {
    email: "ravi@example.com",
    location: "Kandy, Central",
    address: "Temple Road, Kandy, Central Province, Sri Lanka",
    source: "POS",
    joinedAt: "2026-03-21T10:00:00.000Z",
    totalOrders: 3,
    totalSpent: 5100,
    walletBalance: 510,
  },
  "cus-003": {
    email: "mina@example.com",
    location: "Galle, Southern",
    address: "Fort Road, Galle, Southern Province, Sri Lanka",
    source: "BOTH",
    joinedAt: "2026-04-30T10:00:00.000Z",
    totalOrders: 4,
    totalSpent: 6600,
    walletBalance: 660,
  },
}

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount || 0)

const formatDate = (value: string | null) => formatDisplayDate(value, "Not completed")

export default function ReferralsPage() {
  const route = "/referrals"
  const [searchInput, setSearchInput] = useFilterPrefs(route, "searchInput", "")
  const [search, setSearch] = useFilterPrefs(route, "search", "")
  const [topReferrerRange, setTopReferrerRange] = useFilterPrefs(route, "topReferrerRange", "all" as "all" | "month")
  const [currentPage, setCurrentPage] = useFilterPrefs(route, "currentPage", 1)
  const [viewingCustomer, setViewingCustomer] = useState<ReferralCustomer | null>(null)
  const [viewingCustomerTab, setViewingCustomerTab] = useState<CustomerDetailTab>("overview")

  const referralQuery = new URLSearchParams({
    page: String(currentPage),
    itemPerPage: String(pageSize),
    sortOrder: "desc",
  })
  if (search) referralQuery.set("search", search)
  const { data: referralResponse, loading: referralsLoading, error: referralsError, refetch: refetchReferrals } = useApi<ReferralApiResponse>(
    `${API_ROUTES.referrals.base}/admin/list?${referralQuery.toString()}`
  )
  const referralsData = useMemo<ReferralRelationship[]>(() => (referralResponse?.referrals || []).map((referral) => {
    const reward = Number(referral.rewardAmount) || 0
    return {
      id: referral.id,
      referralCode: referral.id,
      referrer: {
        id: referral.referrerUser?.id || "",
        name: referral.referrerUser?.name || "Unknown referrer",
        mobileNumber: referral.referrerUser?.phone || "",
        email: referral.referrerUser?.email || "",
      },
      referredCustomer: {
        id: referral.referredUser?.id || "",
        name: referral.referredUser?.name || "Unknown customer",
        mobileNumber: referral.referredUser?.phone || "",
        email: referral.referredUser?.email || "",
      },
      registrationDate: referral.createdAt || "",
      firstPurchaseDate: referral.qualifiedAt || null,
      orderNumber: referral.qualifiedOrderDetails?.orderId || null,
      purchaseAmount: Number(referral.qualifiedOrderDetails?.orderAmount) || 0,
      rewardGenerated: referral.rewardGenerated ? reward : 0,
      referrerReward: referral.rewardGenerated ? reward : 0,
      referredCustomerReward: 0,
      referrerWalletTransaction: null,
      referredCustomerWalletTransaction: null,
    }
  }), [referralResponse])

  const totalPages = Math.max(1, referralResponse?.pages || 1)
  const paginatedReferrals = referralsData
  const qualifiedReferrals = referralsData.filter((referral) => referral.firstPurchaseDate)
  const topReferrers = useMemo(() => {
    const now = new Date()
    const source =
      topReferrerRange === "month"
        ? referralsData.filter((referral) => {
            const date = new Date(referral.registrationDate)
            return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear()
          })
        : referralsData

    const grouped = source.reduce((acc, referral) => {
      const current = acc.get(referral.referrer.id) || {
        customer: referral.referrer,
        totalReferrals: 0,
        totalRewardsGenerated: 0,
      }
      current.totalReferrals += 1
      current.totalRewardsGenerated += referral.rewardGenerated
      acc.set(referral.referrer.id, current)
      return acc
    }, new Map<string, { customer: ReferralCustomer; totalReferrals: number; totalRewardsGenerated: number }>())

    return Array.from(grouped.values()).sort((a, b) => b.totalRewardsGenerated - a.totalRewardsGenerated)
  }, [topReferrerRange, referralsData])

  const topReferrer = topReferrers[0]
  const referralRevenue = referralsData.reduce((sum, referral) => sum + referral.purchaseAmount, 0)
  const applySearch = () => {
    const nextSearch = searchInput.trim()
    setCurrentPage(1)

    if (nextSearch === search) {
      refetchReferrals()
      return
    }

    setSearch(nextSearch)
  }
  const resetSearch = () => {
    setSearchInput("")
    setCurrentPage(1)
    setSearch("")
  }
  const openCustomerDetail = (customer: ReferralCustomer, tab: CustomerDetailTab = "overview") => {
    setViewingCustomerTab(tab)
    setViewingCustomer(customer)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Referral Management</h1>
        <p className="text-muted-foreground">Monitor referral performance and reward distribution</p>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <KpiCard title="Total Referrals" value={(referralResponse?.total || 0).toLocaleString("en-IN")} icon={Users} />
        <KpiCard title="Qualified Referrals" value={qualifiedReferrals.length.toLocaleString("en-IN")} icon={TrendingUp} />
        <KpiCard
          title="Total Rewards Generated"
          value={formatCurrency(referralsData.reduce((sum, referral) => sum + referral.rewardGenerated, 0))}
          icon={Wallet}
        />
        <KpiCard title="Referral Revenue" value={formatCurrency(referralRevenue)} icon={Trophy} />
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="self-start">
          <CardHeader>
            <CardTitle>Referral Relationships</CardTitle>
            <CardDescription>One row represents one referral relationship.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <form
              className="flex flex-col gap-3 sm:flex-row"
              onSubmit={(event) => {
                event.preventDefault()
                applySearch()
              }}
            >
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  className="pl-10"
                  placeholder="Search name, email, or phone"
                />
              </div>
              <Button type="submit">Search</Button>
              <Button type="button" variant="outline" onClick={resetSearch} disabled={!searchInput && !search}>
                Reset
              </Button>
            </form>

            {referralsLoading ? (
              <div className="flex justify-center py-12"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>
            ) : referralsError ? (
              <div className="rounded-xl border border-destructive/30 py-10 text-center"><p className="text-sm text-destructive">{referralsError}</p><Button variant="outline" className="mt-4" onClick={refetchReferrals}>Retry</Button></div>
            ) : referralsData.length === 0 ? (
              <div className="rounded-xl border border-dashed py-12 text-center">
                <Users className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
                <h3 className="font-semibold">No Referrals Found</h3>
                <Button variant="outline" className="mt-4" onClick={resetSearch}>
                  Reset
                </Button>
              </div>
            ) : (
              <>
                <div className="hidden overflow-x-auto rounded-xl border lg:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Referrer</TableHead>
                        <TableHead>Referred Customer</TableHead>
                        <TableHead>Registration Date</TableHead>
                        <TableHead>First Purchase Date</TableHead>
                        <TableHead>Purchase Amount</TableHead>
                        <TableHead>Reward Generated</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paginatedReferrals.map((referral) => (
                        <TableRow key={referral.id}>
                          <TableCell>
                            <ReferralCustomerButton customer={referral.referrer} onClick={openCustomerDetail} />
                          </TableCell>
                          <TableCell>
                            <ReferralCustomerButton customer={referral.referredCustomer} onClick={openCustomerDetail} />
                          </TableCell>
                          <TableCell>{formatDate(referral.registrationDate)}</TableCell>
                          <TableCell>{formatDate(referral.firstPurchaseDate)}</TableCell>
                          <TableCell className="font-medium">{formatCurrency(referral.purchaseAmount)}</TableCell>
                          <TableCell className="font-semibold text-emerald-700">{formatCurrency(referral.rewardGenerated)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                <div className="space-y-3 lg:hidden">
                  {paginatedReferrals.map((referral) => (
                    <div key={referral.id} className="rounded-xl border bg-white p-4 shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <button className="font-semibold hover:underline" onClick={() => openCustomerDetail(referral.referrer)}>
                            {referral.referrer.name}
                          </button>
                          <p className="text-sm text-muted-foreground">
                            to{" "}
                            <button className="hover:underline" onClick={() => openCustomerDetail(referral.referredCustomer)}>
                              {referral.referredCustomer.name}
                            </button>
                          </p>
                        </div>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                        <MobileMetric label="Registration" value={formatDate(referral.registrationDate)} />
                        <MobileMetric label="First Purchase" value={formatDate(referral.firstPurchaseDate)} />
                        <MobileMetric label="Purchase Amount" value={formatCurrency(referral.purchaseAmount)} />
                        <MobileMetric label="Reward Generated" value={formatCurrency(referral.rewardGenerated)} />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-muted-foreground">
                    Showing {(currentPage - 1) * pageSize + 1}-{Math.min(currentPage * pageSize, referralResponse?.total || referralsData.length)} of{" "}
                    {referralResponse?.total || referralsData.length} referrals
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                      disabled={currentPage === 1}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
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

        <aside className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Referral Program</CardTitle>
              <CardDescription>Current automated reward rules.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <ProgramRow label="Reward Type" value="Percentage" />
              <ProgramRow label="Reward Value" value="1%" />
              <div className="rounded-xl border bg-slate-50 p-3">
                <p className="text-sm font-medium">Reward Distribution</p>
                <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <p className="text-muted-foreground">Referrer</p>
                    <p className="font-semibold">1%</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Referred Customer</p>
                    <p className="font-semibold">1%</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

        </aside>
      </div>

      <CustomerProfileDrawer
        key={`${viewingCustomer?.id || "customer"}-${viewingCustomerTab}`}
        customer={viewingCustomer}
        referrals={referralsData}
        onOpenChange={(open) => !open && setViewingCustomer(null)}
        initialTab={viewingCustomerTab}
        onViewCustomer={(customer) => openCustomerDetail(customer, "referrals")}
      />
    </div>
  )
}

function KpiCard({
  title,
  value,
  icon: Icon,
}: {
  title: string
  value: string
  icon: typeof Users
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
  )
}

function ProgramRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between rounded-xl border bg-white p-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  )
}

function ReferralCustomerButton({
  customer,
  onClick,
}: {
  customer: ReferralCustomer
  onClick: (customer: ReferralCustomer) => void
}) {
  return (
    <button className="text-left hover:underline" onClick={() => onClick(customer)}>
      <p className="font-medium">{customer.name}</p>
      <p className="text-sm text-muted-foreground">{formatAdminPhone(customer.mobileNumber, "-")}</p>
      {customer.email ? <p className="text-sm text-muted-foreground">{customer.email}</p> : null}
    </button>
  )
}

function CustomerProfileDrawer({
  customer,
  referrals,
  onOpenChange,
  initialTab,
  onViewCustomer,
}: {
  customer: ReferralCustomer | null
  referrals: ReferralRelationship[]
  onOpenChange: (open: boolean) => void
  initialTab: CustomerDetailTab
  onViewCustomer: (customer: ReferralCustomer) => void
}) {
  const { toast } = useToast()
  if (!customer) return null

  const relatedReferrals = referrals.filter(
    (referral) => referral.referrer.id === customer.id || referral.referredCustomer.id === customer.id
  )
  const referredBy = relatedReferrals.filter((referral) => referral.referredCustomer.id === customer.id)
  const referredCustomers = relatedReferrals.filter((referral) => referral.referrer.id === customer.id)
  const totalRewardGenerated = relatedReferrals.reduce((sum, referral) => sum + referral.rewardGenerated, 0)
  const completedReferrals = relatedReferrals.filter((referral) => referral.firstPurchaseDate)
  const referralRevenue = relatedReferrals.reduce((sum, referral) => sum + referral.purchaseAmount, 0)
  const referralCode = referredCustomers[0]?.referralCode || referredBy[0]?.referralCode || `LN-${customer.id.slice(-5).toUpperCase()}`
  const copyReferralValue = async (label: string, value: string) => {
    await navigator.clipboard?.writeText(value)
    toast({ title: "Copied", description: `${label} copied successfully.` })
  }
  const profile = buildCustomerProfile(customer, relatedReferrals)
  const orders = buildCustomerOrders(profile, relatedReferrals)
  const walletTransactions = buildWalletTransactions(profile, relatedReferrals)

  return (
    <Sheet open={!!customer} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-3xl">
        <SheetHeader>
          <SheetTitle>{customer.name}</SheetTitle>
          <SheetDescription>Customer profile, orders, wallet transactions, and referral history.</SheetDescription>
        </SheetHeader>

        <Tabs defaultValue={initialTab} className="mt-6">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="orders">Orders</TabsTrigger>
            <TabsTrigger value="wallet">Wallet</TabsTrigger>
            <TabsTrigger value="referrals">Referrals</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-5">
            <DetailGrid>
              <DetailItem label="Customer Name" value={profile.name} />
              <DetailItem label="Mobile Number" value={formatAdminPhone(profile.mobileNumber, "-")} />
              <DetailItem label="Email" value={profile.email} />
              <DetailItem label="Location" value={profile.location} />
              <DetailItem label="Address" value={profile.address} />
              <DetailItem label="Source" value={sourceLabel(profile.source)} />
              <DetailItem label="Joined Date" value={formatDate(profile.joinedAt)} />
              <DetailItem label="Status" value={profile.status === "ACTIVE" ? "Active" : "Inactive"} />
              <DetailItem label="Total Orders" value={String(profile.totalOrders)} />
              <DetailItem label="Total Spent" value={formatCurrency(profile.totalSpent)} />
              <DetailItem label="Wallet Balance" value={formatCurrency(profile.walletBalance)} />
              <DetailItem label="Referral Reward Generated" value={formatCurrency(totalRewardGenerated)} />
            </DetailGrid>
          </TabsContent>

          <TabsContent value="orders" className="mt-5">
            <ResponsiveDetailTable
              headers={["Order ID", "Order Source", "Order Date", "Order Amount", "Payment Status", "Order Status"]}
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
              headers={["Date", "Transaction Type", "Amount", "Balance After Transaction", "Reference"]}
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
            <DetailGrid>
              <DetailItem label="Total Referrals" value={String(referredCustomers.length)} />
              <DetailItem label="Qualified Referrals" value={String(completedReferrals.length)} />
              <DetailItem label="Referral Revenue" value={formatCurrency(referralRevenue)} />
              <DetailItem label="Reward Earned" value={formatCurrency(totalRewardGenerated)} />
              <DetailItem label="Referred By" value={referredBy[0]?.referrer.name || "Direct customer"} />
              <DetailItem label="Customer ID" value={customer.id} />
            </DetailGrid>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Referral Code</CardTitle>
                <CardDescription>Shareable code for this customer.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="rounded-xl border bg-slate-50 p-3">
                  <p className="text-xs font-medium uppercase text-muted-foreground">Referral Code</p>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <p className="font-semibold">{referralCode}</p>
                    <Button size="sm" variant="outline" onClick={() => copyReferralValue("Referral code", referralCode)}>
                      <Copy className="h-4 w-4" />
                      Copy Code
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            {relatedReferrals.length > 0 ? (
              <ResponsiveDetailTable
                headers={["Referred Customer", "Joined Date", "First Purchase Date", "Purchase Amount", "Reward Earned"]}
                rows={relatedReferrals.map((referral) => {
                  const isReferrer = referral.referrer.id === customer.id
                  const displayCustomer = isReferrer ? referral.referredCustomer : referral.referrer
                  return [
                    <button className="font-medium hover:underline" onClick={() => onViewCustomer(displayCustomer)}>
                      {displayCustomer.name}
                    </button>,
                    formatDate(referral.registrationDate),
                    formatDate(referral.firstPurchaseDate),
                    formatCurrency(referral.purchaseAmount),
                    formatCurrency(isReferrer ? referral.referrerReward : referral.referredCustomerReward),
                  ]
                })}
              />
            ) : (
              <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
                No referral details found for this customer.
              </p>
            )}
          </TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  )
}

function buildCustomerProfile(customer: ReferralCustomer, referrals: ReferralRelationship[]): ReferralCustomerProfile {
  const savedProfile = customerProfiles[customer.id] || {}
  const referredPurchases = referrals.filter((referral) => referral.referredCustomer.id === customer.id)
  const referredByCustomer = referredPurchases[0]
  const generatedRewards = referrals.reduce((sum, referral) => {
    if (referral.referrer.id === customer.id) return sum + referral.referrerReward
    if (referral.referredCustomer.id === customer.id) return sum + referral.referredCustomerReward
    return sum
  }, 0)
  const purchaseTotal = referredPurchases.reduce((sum, referral) => sum + referral.purchaseAmount, 0)
  const fallbackJoinedAt = referredByCustomer?.registrationDate || new Date().toISOString()

  return {
    id: customer.id,
    name: customer.name,
    mobileNumber: customer.mobileNumber,
    email: savedProfile.email || `${customer.name.toLowerCase().replace(/\s+/g, ".")}@example.com`,
    location: savedProfile.location || "Not added",
    address: savedProfile.address || "Not added",
    source: savedProfile.source || (referredByCustomer ? "ONLINE" : "BOTH"),
    status: savedProfile.status || "ACTIVE",
    joinedAt: savedProfile.joinedAt || fallbackJoinedAt,
    totalOrders: savedProfile.totalOrders ?? Math.max(referredPurchases.filter((referral) => referral.firstPurchaseDate).length, 1),
    totalSpent: savedProfile.totalSpent ?? purchaseTotal,
    walletBalance: savedProfile.walletBalance ?? generatedRewards,
  }
}

function buildCustomerOrders(profile: ReferralCustomerProfile, referrals: ReferralRelationship[]) {
  const referralOrders = referrals
    .filter((referral) => referral.referredCustomer.id === profile.id && referral.orderNumber)
    .map((referral) => ({
      id: referral.orderNumber || "Not completed",
      source: "Online",
      date: referral.firstPurchaseDate || referral.registrationDate,
      amount: referral.purchaseAmount,
      paymentStatus: referral.firstPurchaseDate ? "Paid" : "Pending",
      orderStatus: referral.firstPurchaseDate ? "Completed" : "Pending",
    }))

  if (referralOrders.length > 0) return referralOrders

  return Array.from({ length: Math.min(profile.totalOrders, 3) }, (_, index) => ({
    id: `ORD-${profile.id.slice(-4).toUpperCase()}-${1001 + index}`,
    source: index % 2 === 0 ? sourceLabel(profile.source) : "POS",
    date: new Date(new Date(profile.joinedAt).getTime() + (index + 1) * 86400000 * 7).toISOString(),
    amount: Math.max(350, Math.round(profile.totalSpent / Math.max(profile.totalOrders, 1))),
    paymentStatus: "Paid",
    orderStatus: "Completed",
  }))
}

function buildWalletTransactions(profile: ReferralCustomerProfile, referrals: ReferralRelationship[]) {
  const transactions = referrals.flatMap((referral) => {
    const rows = []
    if (referral.referrer.id === profile.id && referral.referrerWalletTransaction) {
      rows.push({
        date: referral.firstPurchaseDate || referral.registrationDate,
        type: "Referral Reward",
        amount: referral.referrerReward,
        balanceAfter: profile.walletBalance,
        reference: referral.referrerWalletTransaction,
      })
    }
    if (referral.referredCustomer.id === profile.id && referral.referredCustomerWalletTransaction) {
      rows.push({
        date: referral.firstPurchaseDate || referral.registrationDate,
        type: "Referral Reward",
        amount: referral.referredCustomerReward,
        balanceAfter: profile.walletBalance,
        reference: referral.referredCustomerWalletTransaction,
      })
    }
    return rows
  })

  if (transactions.length > 0) return transactions

  return [
    {
      date: profile.joinedAt,
      type: "Wallet Opening Balance",
      amount: profile.walletBalance,
      balanceAfter: profile.walletBalance,
      reference: "Opening balance",
    },
  ]
}

const sourceLabel = (source: CustomerSource) => (source === "BOTH" ? "Both" : source === "ONLINE" ? "Online" : "POS")

function DetailSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="font-semibold">{title}</h3>
      {children}
    </section>
  )
}

function DetailGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2">{children}</div>
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border bg-white p-4">
      <p className="text-xs font-medium uppercase text-muted-foreground">{label}</p>
      <p className="mt-1 font-semibold">{value}</p>
    </div>
  )
}

function DetailMini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold">{value}</p>
    </div>
  )
}

function ResponsiveDetailTable({ headers, rows }: { headers: string[]; rows: React.ReactNode[][] }) {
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
  )
}

function MobileMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 truncate font-medium">{value}</p>
    </div>
  )
}
