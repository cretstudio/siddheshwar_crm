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
import { Plus, Search, Eye, Package, Truck, FileText, Calendar, CheckCircle } from "lucide-react"
import { useApi, apiCall } from "@/hooks/use-api"
import { useToast } from "@/hooks/use-toast"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
import { useConfirmationDialog } from "@/hooks/use-confirmation-dialog"
import { formatDisplayDate } from "@/lib/date"

interface Purchase {
  _id: string
  purchaseNumber: string
  supplierId: { _id: string; name: string; contactPerson: string }
  items: Array<{
    productId: { _id: string; name: string; sku: string }
    quantity: number
    unitCost: number
    total: number
  }>
  subtotal: number
  tax: number
  discount: number
  totalAmount: number
  status: "pending" | "ordered" | "received" | "cancelled"
  orderDate: string
  expectedDate: string
  receivedDate?: string
  notes: string
  createdBy: { name: string }
  createdAt: string
}

export default function PurchasesPage() {
  const route = "/purchases"
  const [searchTerm, setSearchTerm] = useFilterPrefs(route, "searchTerm", "")
  const [statusFilter, setStatusFilter] = useFilterPrefs(route, "statusFilter", "all")
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false)
  const [selectedPurchase, setSelectedPurchase] = useState<Purchase | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const { toast } = useToast()
  const { confirm, confirmationDialog } = useConfirmationDialog()

  // Fetch purchases from API
  const {
    data: purchasesData,
    loading: purchasesLoading,
    refetch: refetchPurchases,
  } = useApi<{
    purchases: Purchase[]
  }>(`/api/purchases?search=${searchTerm}&status=${statusFilter}`)

  // Fetch suppliers for dropdown
  const { data: suppliersData } = useApi<{
    suppliers: Array<{ _id: string; name: string }>
  }>("/api/suppliers")

  // Fetch products for purchase order
  const { data: productsData } = useApi<{
    products: Array<{ _id: string; name: string; sku: string; costPrice: number }>
  }>("/api/products")

  const purchases = purchasesData?.purchases || []
  const suppliers = suppliersData?.suppliers || []
  const products = productsData?.products || []

  const getStatusColor = (status: string) => {
    switch (status) {
      case "pending":
        return "secondary"
      case "ordered":
        return "default"
      case "received":
        return "default"
      case "cancelled":
        return "destructive"
      default:
        return "secondary"
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "pending":
        return Calendar
      case "ordered":
        return Truck
      case "received":
        return CheckCircle
      case "cancelled":
        return FileText
      default:
        return Calendar
    }
  }

  const handleReceivePurchase = async (purchaseId: string) => {
    if (!await confirm({ title: "Receive purchase?", description: "This purchase will be marked as received and inventory levels will be updated.", confirmLabel: "Mark as received" })) return

    setIsSubmitting(true)

    try {
      const { data, error } = await apiCall(`/api/purchases/${purchaseId}/receive`, {
        method: "POST",
      })

      if (error) {
        throw new Error(error)
      }

      toast({
        title: "Success",
        description: "Purchase received successfully! Inventory has been updated.",
      })

      refetchPurchases()
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to receive purchase",
        variant: "destructive",
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  // Calculate stats
  const totalPurchases = purchases.length
  const pendingPurchases = purchases.filter((p) => p.status === "pending").length
  const orderedPurchases = purchases.filter((p) => p.status === "ordered").length
  const totalValue = purchases.reduce((sum, p) => sum + p.totalAmount, 0)

  if (purchasesLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-muted-foreground">Loading purchases...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {confirmationDialog}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Purchase Management</h1>
          <p className="text-muted-foreground">Manage purchase orders and supplier transactions</p>
        </div>
        <div className="flex gap-2">
          <Button>
            <Plus className="h-4 w-4 mr-2" />
            New Purchase Order
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Orders</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalPurchases}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pending Orders</CardTitle>
            <Calendar className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{pendingPurchases}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">In Transit</CardTitle>
            <Truck className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{orderedPurchases}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Value</CardTitle>
            <Package className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">₹{totalValue.toFixed(2)}</div>
          </CardContent>
        </Card>
      </div>

      {/* Purchases Table */}
      <Card>
        <CardHeader>
          <CardTitle>Purchase Orders</CardTitle>
          <CardDescription>All purchase orders and their status</CardDescription>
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
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="ordered">Ordered</SelectItem>
                <SelectItem value="received">Received</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Purchase #</TableHead>
                <TableHead>Supplier</TableHead>
                <TableHead>Items</TableHead>
                <TableHead>Total</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Order Date</TableHead>
                <TableHead>Expected Date</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {purchases.length > 0 ? (
                purchases.map((purchase) => {
                  const StatusIcon = getStatusIcon(purchase.status)
                  return (
                    <TableRow key={purchase._id}>
                      <TableCell className="font-medium">{purchase.purchaseNumber}</TableCell>
                      <TableCell>
                        <div>
                          <div className="font-medium">{purchase.supplierId.name}</div>
                          <div className="text-sm text-muted-foreground">{purchase.supplierId.contactPerson}</div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">
                          {purchase.items.length} item{purchase.items.length > 1 ? "s" : ""}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">${purchase.totalAmount.toFixed(2)}</div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={getStatusColor(purchase.status)} className="flex items-center gap-1 w-fit">
                          <StatusIcon className="h-3 w-3" />
                          {purchase.status}
                        </Badge>
                      </TableCell>
                      <TableCell>{formatDisplayDate(purchase.orderDate)}</TableCell>
                      <TableCell>
                        {formatDisplayDate(purchase.expectedDate, "N/A")}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Dialog>
                            <DialogTrigger asChild>
                              <Button size="sm" variant="outline" onClick={() => setSelectedPurchase(purchase)}>
                                <Eye className="h-3 w-3" />
                              </Button>
                            </DialogTrigger>
                            <DialogContent className="max-w-2xl">
                              <DialogHeader>
                                <DialogTitle>Purchase Order - {purchase.purchaseNumber}</DialogTitle>
                                <DialogDescription>Complete purchase order information</DialogDescription>
                              </DialogHeader>
                              {selectedPurchase && (
                                <div className="space-y-4">
                                  <div className="grid grid-cols-2 gap-4">
                                    <div>
                                      <h4 className="font-medium mb-2">Supplier Information</h4>
                                      <p>
                                        <strong>Company:</strong> {selectedPurchase.supplierId.name}
                                      </p>
                                      <p>
                                        <strong>Contact:</strong> {selectedPurchase.supplierId.contactPerson}
                                      </p>
                                    </div>
                                    <div>
                                      <h4 className="font-medium mb-2">Order Information</h4>
                                      <p>
                                        <strong>Order Date:</strong>{" "}
                                        {formatDisplayDate(selectedPurchase.orderDate)}
                                      </p>
                                      <p>
                                        <strong>Expected:</strong>{" "}
                                        {selectedPurchase.expectedDate
                                          ? formatDisplayDate(selectedPurchase.expectedDate)
                                          : "N/A"}
                                      </p>
                                      <p>
                                        <strong>Created By:</strong> {selectedPurchase.createdBy.name}
                                      </p>
                                    </div>
                                  </div>

                                  <div>
                                    <h4 className="font-medium mb-2">Items</h4>
                                    <Table>
                                      <TableHeader>
                                        <TableRow>
                                          <TableHead>Product</TableHead>
                                          <TableHead>Qty</TableHead>
                                          <TableHead>Unit Cost</TableHead>
                                          <TableHead>Total</TableHead>
                                        </TableRow>
                                      </TableHeader>
                                      <TableBody>
                                        {selectedPurchase.items.map((item, index) => (
                                          <TableRow key={index}>
                                            <TableCell>
                                              <div className="font-medium">{item.productId.name}</div>
                                              <div className="text-sm text-muted-foreground">{item.productId.sku}</div>
                                            </TableCell>
                                            <TableCell>{item.quantity}</TableCell>
                                            <TableCell>${item.unitCost.toFixed(2)}</TableCell>
                                            <TableCell>${item.total.toFixed(2)}</TableCell>
                                          </TableRow>
                                        ))}
                                      </TableBody>
                                    </Table>
                                  </div>

                                  <div className="border-t pt-4">
                                    <div className="flex justify-between mb-2">
                                      <span>Subtotal:</span>
                                      <span>${selectedPurchase.subtotal.toFixed(2)}</span>
                                    </div>
                                    {selectedPurchase.tax > 0 && (
                                      <div className="flex justify-between mb-2">
                                        <span>Tax:</span>
                                        <span>${selectedPurchase.tax.toFixed(2)}</span>
                                      </div>
                                    )}
                                    {selectedPurchase.discount > 0 && (
                                      <div className="flex justify-between mb-2 text-green-600">
                                        <span>Discount:</span>
                                        <span>-${selectedPurchase.discount.toFixed(2)}</span>
                                      </div>
                                    )}
                                    <div className="flex justify-between font-bold text-lg border-t pt-2">
                                      <span>Total:</span>
                                      <span>${selectedPurchase.totalAmount.toFixed(2)}</span>
                                    </div>
                                  </div>

                                  {selectedPurchase.notes && (
                                    <div>
                                      <h4 className="font-medium mb-2">Notes</h4>
                                      <p className="text-sm text-muted-foreground">{selectedPurchase.notes}</p>
                                    </div>
                                  )}
                                </div>
                              )}
                            </DialogContent>
                          </Dialog>
                          {purchase.status === "ordered" && (
                            <Button
                              size="sm"
                              onClick={() => handleReceivePurchase(purchase._id)}
                              disabled={isSubmitting}
                            >
                              <CheckCircle className="h-3 w-3 mr-1" />
                              Receive
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8">
                    <FileText className="h-12 w-12 text-gray-400 mx-auto mb-2" />
                    <p className="text-muted-foreground">No purchase orders found</p>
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
