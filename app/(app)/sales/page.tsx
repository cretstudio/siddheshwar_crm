"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Search,
  Eye,
  RefreshCw,
  DollarSign,
  ShoppingCart,
  TrendingUp,
  Calendar,
  Filter,
  Download,
  Receipt,
} from "lucide-react"
import { useApi, apiCall } from "@/hooks/use-api"
import { useToast } from "@/hooks/use-toast"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
import { useConfirmationDialog } from "@/hooks/use-confirmation-dialog"
import { formatAdminPhone } from "@/lib/admin-phone-display"
import { DatePresetControl } from "@/components/date-preset-control"
import { formatDisplayDate, startOfToday, toISODate } from "@/lib/date"
import { resolveDateRangePreset, type DateRangePreset } from "@/lib/date-range-presets"

interface Sale {
  _id: string
  saleNumber: string
  customerId?: { name: string; phone: string }
  items: Array<{
    productId: { name: string; sku: string }
    quantity: number
    unitPrice: number
    total: number
  }>
  subtotal: number
  totalTax: number
  totalDiscount: number
  totalAmount: number
  payments: Array<{
    method: string
    amount: number
    status: string
  }>
  status: "completed" | "pending" | "refunded" | "cancelled"
  cashierId: { name: string }
  createdAt: string
  notes?: string
}

export default function SalesPage() {
  const route = "/sales"
  const [searchTerm, setSearchTerm] = useFilterPrefs(route, "searchTerm", "")
  const [statusFilter, setStatusFilter] = useFilterPrefs(route, "statusFilter", "all")
  const [statsPeriod, setStatsPeriod] = useFilterPrefs(route, "statsPeriod", "today" as DateRangePreset)
  const [rangeStart, setRangeStart] = useFilterPrefs(route, "rangeStart", toISODate(startOfToday()))
  const [rangeEnd, setRangeEnd] = useFilterPrefs(route, "rangeEnd", toISODate(startOfToday()))
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null)

  const { toast } = useToast()
  const { confirm, confirmationDialog } = useConfirmationDialog()
  const reportDate = toISODate(startOfToday())
  const selectedRange = resolveDateRangePreset(statsPeriod, reportDate, rangeStart, rangeEnd)
  const salesParams = new URLSearchParams({
    search: searchTerm,
    status: statusFilter,
    dateFilter: statsPeriod === "allTime" ? "all" : statsPeriod === "today" ? "today" : statsPeriod === "yesterday" ? "yesterday" : "custom",
  })
  if (salesParams.get("dateFilter") === "custom" && selectedRange) {
    salesParams.set("startDate", selectedRange.startDate)
    salesParams.set("endDate", selectedRange.endDate)
  }
  const salesUrl = `/api/sales?${salesParams.toString()}`

  // Fetch sales from API
  const {
    data: salesData,
    loading: salesLoading,
    refetch: refetchSales,
  } = useApi<{
    sales: Sale[]
    pagination: {
      page: number
      limit: number
      total: number
      pages: number
    }
  }>(salesUrl)

  const sales = salesData?.sales || []
  
  // Update dateFilter when statsPeriod changes
  const handlePeriodChange = (period: typeof statsPeriod) => {
    setStatsPeriod(period)
    if ((period === "singleDay" || period === "customRange") && (!rangeStart || !rangeEnd)) {
      setRangeStart(reportDate)
      setRangeEnd(reportDate)
    }
    // The API call will automatically refetch with the new period
  }

  // Helper function to safely format numbers
  const safeToFixed = (value: number | undefined | null, decimals: number = 2): string => {
    if (value === undefined || value === null || isNaN(value)) {
      return "0.00"
    }
    return Number(value).toFixed(decimals)
  }

  // Helper function to safely get numeric value
  const safeNumber = (value: number | undefined | null): number => {
    if (value === undefined || value === null || isNaN(value)) {
      return 0
    }
    return Number(value)
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case "completed":
        return "default"
      case "pending":
        return "secondary"
      case "refunded":
        return "destructive"
      case "cancelled":
        return "outline"
      default:
        return "default"
    }
  }

  const getPaymentMethodIcon = (method: string) => {
    switch (method) {
      case "cash":
        return "💵"
      case "card":
        return "💳"
      case "mobile":
        return "📱"
      case "bank_transfer":
        return "🏦"
      default:
        return "💳"
    }
  }

  const handleRefund = async (saleId: string) => {
    if (!await confirm({ title: "Process refund?", description: "This sale will be marked as refunded.", confirmLabel: "Process refund", destructive: true })) return

    try {
      const { error } = await apiCall(`/api/sales/${saleId}`, {
        method: "PUT",
        body: JSON.stringify({ status: "refunded" }),
      })

      if (error) {
        throw new Error(error)
      }

      toast({
        title: "Success",
        description: "Refund processed successfully!",
      })

      refetchSales()
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to process refund",
        variant: "destructive",
      })
    }
  }

  // Export functionality
  const handleExport = () => {
    try {
      const csvHeaders = [
        "Sale Number",
        "Customer Name",
        "Customer Phone",
        "Items Count",
        "Subtotal",
        "Tax",
        "Discount",
        "Total Amount",
        "Payment Method",
        "Status",
        "Cashier",
        "Date",
        "Time"
      ]

      const csvData = sales.map(sale => [
        sale.saleNumber || "",
        sale.customerId?.name || "Walk-in Customer",
        formatAdminPhone(sale.customerId?.phone, "N/A"),
        sale.items?.length || 0,
        safeToFixed(sale.subtotal),
        safeToFixed(sale.totalTax),
        safeToFixed(sale.totalDiscount),
        safeToFixed(sale.totalAmount),
        sale.payments?.[0]?.method || "cash",
        sale.status || "",
        sale.cashierId?.name || "Unknown",
        formatDisplayDate(sale.createdAt),
        new Date(sale.createdAt).toLocaleTimeString()
      ])

      const csvContent = [
        csvHeaders.join(","),
        ...csvData.map(row => row.map(cell => `"${cell}"`).join(","))
      ].join("\n")

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
      const link = document.createElement("a")
      const url = URL.createObjectURL(blob)
      link.setAttribute("href", url)
      link.setAttribute("download", `sales_export_${new Date().toISOString().split('T')[0]}.csv`)
      link.style.visibility = "hidden"
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)

      toast({
        title: "Success",
        description: "Sales data exported successfully!",
      })
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to export sales data",
        variant: "destructive",
      })
    }
  }

  // Get sales for the current period (already filtered by the backend)
  const getSalesByPeriod = (period: typeof statsPeriod) => {
    // The filtering is now handled by the backend
    return sales
  }

  // Calculate stats from sales data with safe number handling
  const periodSales = getSalesByPeriod(statsPeriod)
  const periodRevenue = periodSales.reduce((sum, sale) => {
    return sum + safeNumber(sale.totalAmount)
  }, 0)
  
  const salesCount = periodSales.length
  const averageSale = salesCount > 0 ? periodRevenue / salesCount : 0
  const pendingSales = sales.filter((sale) => sale.status === "pending").length
  
  console.log('Calculated stats:', {
    period: statsPeriod,
    salesCount,
    periodRevenue,
    averageSale,
    pendingSales
  })

  if (salesLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-muted-foreground">Loading sales...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {confirmationDialog}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Sales Management</h1>
          <p className="text-muted-foreground">Track and manage all sales transactions</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleExport}>
            <Download className="h-4 w-4 mr-2" />
            Export
          </Button>
        </div>
      </div>

      {/* Period Selector */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold">Sales Overview</h2>
        <DatePresetControl
          preset={statsPeriod}
          onPresetChange={handlePeriodChange}
          startDate={rangeStart}
          endDate={rangeEnd}
          onRangeChange={(from, to) => { setRangeStart(from); setRangeEnd(to) }}
          max={reportDate}
          id="sales-overview-date-range"
        />
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              {statsPeriod === 'today' ? "Today's" : 
               statsPeriod === 'yesterday' ? "Yesterday's" : 
               statsPeriod === 'last7Days' ? "Last 7 Days'" :
               statsPeriod === 'last30Days' ? "Last 30 Days'" :
               "Total"} Revenue
            </CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">₹{safeToFixed(periodRevenue)}</div>
            <p className="text-xs text-muted-foreground">From {salesCount} transactions</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Sales Count</CardTitle>
            <ShoppingCart className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{salesCount}</div>
            <p className="text-xs text-muted-foreground">
              {statsPeriod === 'today' ? "Today's" : 
               statsPeriod === 'yesterday' ? "Yesterday's" : 
               statsPeriod === 'last7Days' ? "Last 7 days'" :
               statsPeriod === 'last30Days' ? "Last 30 days'" :
               "Total"} completed transactions
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Average Sale</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">₹{safeToFixed(averageSale)}</div>
            <p className="text-xs text-muted-foreground">Per transaction</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pending Sales</CardTitle>
            <Calendar className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{pendingSales}</div>
            <p className="text-xs text-muted-foreground">Awaiting completion</p>
          </CardContent>
        </Card>
      </div>

      {/* Sales Table */}
      <Card>
        <CardHeader>
          <CardTitle>Sales Transactions</CardTitle>
          <CardDescription>All sales transactions and their details</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-4 mb-6">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="refunded">Refunded</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sale #</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Items</TableHead>
                <TableHead>Total</TableHead>
                <TableHead>Payment</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Cashier</TableHead>
                <TableHead>Date/Time</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sales.length > 0 ? (
                sales.map((sale) => (
                  <TableRow key={sale._id}>
                    <TableCell className="font-medium">{sale.saleNumber}</TableCell>
                    <TableCell>
                      <div>
                        <div className="font-medium">{sale.customerId?.name || "Walk-in Customer"}</div>
                        <div className="text-sm text-muted-foreground">{formatAdminPhone(sale.customerId?.phone, "N/A")}</div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">
                        {sale.items?.length || 0} item{(sale.items?.length || 0) > 1 ? "s" : ""}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">₹{safeToFixed(sale.totalAmount)}</div>
                      {safeNumber(sale.totalDiscount) > 0 && (
                        <div className="text-sm text-green-600">-₹{safeToFixed(sale.totalDiscount)} discount</div>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <span>{getPaymentMethodIcon(sale.payments?.[0]?.method || "cash")}</span>
                        <span className="capitalize">{sale.payments?.[0]?.method || "cash"}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={getStatusColor(sale.status)}>{sale.status}</Badge>
                    </TableCell>
                    <TableCell>{sale.cashierId?.name || "Unknown"}</TableCell>
                    <TableCell>
                      <div>
                        <div className="text-sm">{formatDisplayDate(sale.createdAt)}</div>
                        <div className="text-sm text-muted-foreground">
                          {new Date(sale.createdAt).toLocaleTimeString()}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Dialog>
                          <DialogTrigger asChild>
                            <Button size="sm" variant="outline" onClick={() => setSelectedSale(sale)}>
                              <Eye className="h-3 w-3" />
                            </Button>
                          </DialogTrigger>
                          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
                            <DialogHeader>
                              <DialogTitle>Sale Details - {sale.saleNumber}</DialogTitle>
                              <DialogDescription>Complete transaction information</DialogDescription>
                            </DialogHeader>
                            {selectedSale && (
                              <div className="space-y-6">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                  <div className="bg-blue-50 p-4 rounded-lg">
                                    <h4 className="font-medium mb-3 text-blue-800">Customer Information</h4>
                                    <div className="space-y-2">
                                      <p className="flex justify-between">
                                        <span className="text-muted-foreground">Name:</span>
                                        <span className="font-medium">{selectedSale.customerId?.name || "Walk-in Customer"}</span>
                                      </p>
                                      <p className="flex justify-between">
                                        <span className="text-muted-foreground">Phone:</span>
                                        <span className="font-medium">{formatAdminPhone(selectedSale.customerId?.phone, "N/A")}</span>
                                      </p>
                                    </div>
                                  </div>
                                  <div className="bg-green-50 p-4 rounded-lg">
                                    <h4 className="font-medium mb-3 text-green-800">Sale Information</h4>
                                    <div className="space-y-2">
                                      <p className="flex justify-between">
                                        <span className="text-muted-foreground">Date:</span>
                                        <span className="font-medium">{formatDisplayDate(selectedSale.createdAt)}</span>
                                      </p>
                                      <p className="flex justify-between">
                                        <span className="text-muted-foreground">Time:</span>
                                        <span className="font-medium">{new Date(selectedSale.createdAt).toLocaleTimeString()}</span>
                                      </p>
                                      <p className="flex justify-between">
                                        <span className="text-muted-foreground">Cashier:</span>
                                        <span className="font-medium">{selectedSale.cashierId?.name || "Unknown"}</span>
                                      </p>
                                      <p className="flex justify-between">
                                        <span className="text-muted-foreground">Payment:</span>
                                        <span className="font-medium capitalize">{selectedSale.payments?.[0]?.method || "cash"}</span>
                                      </p>
                                    </div>
                                  </div>
                                </div>

                                <div>
                                  <h4 className="font-medium mb-4">Items ({selectedSale.items?.length || 0})</h4>
                                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-h-64 overflow-y-auto">
                                    {selectedSale.items?.map((item, index) => (
                                      <div key={index} className="border rounded-lg p-3 bg-gray-50 hover:bg-gray-100 transition-colors">
                                        <div className="space-y-2">
                                          <div>
                                            <div className="font-medium text-sm truncate" title={item.productId?.name || "Unknown Product"}>
                                              {item.productId?.name || "Unknown Product"}
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                              SKU: {item.productId?.sku || "N/A"}
                                            </div>
                                          </div>
                                          <div className="flex justify-between items-center text-sm">
                                            <span className="text-muted-foreground">Qty:</span>
                                            <span className="font-medium">{safeNumber(item.quantity)}</span>
                                          </div>
                                          <div className="flex justify-between items-center text-sm">
                                            <span className="text-muted-foreground">Unit:</span>
                                            <span className="font-medium">₹{safeToFixed(item.unitPrice)}</span>
                                          </div>
                                          <div className="flex justify-between items-center text-sm border-t pt-2">
                                            <span className="font-medium">Total:</span>
                                            <span className="font-bold text-blue-600">₹{safeToFixed(item.total)}</span>
                                          </div>
                                        </div>
                                      </div>
                                    )) || []}
                                  </div>
                                  {(!selectedSale.items || selectedSale.items.length === 0) && (
                                    <div className="text-center py-8 text-muted-foreground">
                                      <ShoppingCart className="h-8 w-8 mx-auto mb-2 opacity-50" />
                                      <p>No items found</p>
                                    </div>
                                  )}
                                </div>

                                <div className="bg-gray-50 p-4 rounded-lg">
                                  <h4 className="font-medium mb-4 text-gray-800">Order Summary</h4>
                                  <div className="space-y-3">
                                    <div className="flex justify-between text-sm">
                                      <span className="text-muted-foreground">Subtotal:</span>
                                      <span className="font-medium">₹{safeToFixed(selectedSale.subtotal)}</span>
                                    </div>
                                    <div className="flex justify-between text-sm">
                                      <span className="text-muted-foreground">Tax:</span>
                                      <span className="font-medium">₹{safeToFixed(selectedSale.totalTax)}</span>
                                    </div>
                                    {safeNumber(selectedSale.totalDiscount) > 0 && (
                                      <div className="flex justify-between text-sm">
                                        <span className="text-muted-foreground">Discount:</span>
                                        <span className="font-medium text-green-600">-₹{safeToFixed(selectedSale.totalDiscount)}</span>
                                      </div>
                                    )}
                                    <div className="border-t pt-3">
                                      <div className="flex justify-between">
                                        <span className="font-bold text-lg">Total:</span>
                                        <span className="font-bold text-lg text-blue-600">₹{safeToFixed(selectedSale.totalAmount)}</span>
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                <div className="flex gap-2">
                                  <Button variant="outline" className="flex-1">
                                    <Receipt className="h-4 w-4 mr-2" />
                                    Print Receipt
                                  </Button>
                                  {selectedSale.status === "completed" && (
                                    <Button
                                      variant="outline"
                                      className="flex-1"
                                      onClick={() => handleRefund(selectedSale._id)}
                                    >
                                      <RefreshCw className="h-4 w-4 mr-2" />
                                      Process Refund
                                    </Button>
                                  )}
                                </div>
                              </div>
                            )}
                          </DialogContent>
                        </Dialog>
                        {sale.status === "completed" && (
                          <Button size="sm" variant="outline" onClick={() => handleRefund(sale._id)}>
                            <RefreshCw className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-8">
                    <ShoppingCart className="h-12 w-12 text-gray-400 mx-auto mb-2" />
                    <p className="text-muted-foreground">No sales found</p>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
