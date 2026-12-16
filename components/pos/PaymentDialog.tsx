import { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useToast } from "@/hooks/use-toast"
import { Plus, Trash2, Calculator } from "lucide-react"
import { formatCurrency } from "@/lib/utils/currency"

interface Payment {
  method: string
  amount: number
  amountTendered?: number
  change?: number
  reference?: string
}

interface PaymentDialogProps {
  isOpen: boolean
  onClose: () => void
  totalAmount: number
  onConfirmPayment: (payments: Payment[]) => void
  currency?: string
}

export function PaymentDialog({
  isOpen,
  onClose,
  totalAmount,
  onConfirmPayment,
  currency = 'INR'
}: PaymentDialogProps) {
  const [payments, setPayments] = useState<Payment[]>([{ method: "cash", amount: totalAmount }])
  const [remainingAmount, setRemainingAmount] = useState(0)
  const { toast } = useToast()

  useEffect(() => {
    if (isOpen) {
      // Reset state when dialog opens
      setPayments([{ method: "cash", amount: totalAmount }])
      setRemainingAmount(totalAmount)
    }
  }, [isOpen, totalAmount])

  const handleAddPayment = () => {
    if (remainingAmount <= 0) {
      toast({
        title: "Cannot add more payments",
        description: "The total amount has already been covered",
        variant: "destructive",
      })
      return
    }
    setPayments([...payments, { method: "cash", amount: remainingAmount }])
  }

  const handleRemovePayment = (index: number) => {
    const newPayments = payments.filter((_, i) => i !== index)
    setPayments(newPayments)
    calculateRemaining(newPayments)
  }

  const calculateRemaining = (currentPayments: Payment[]) => {
    const totalPaid = currentPayments.reduce((sum, payment) => sum + (payment.amount || 0), 0)
    setRemainingAmount(totalAmount - totalPaid)
  }

  const handlePaymentMethodChange = (value: string, index: number) => {
    const newPayments = [...payments]
    newPayments[index] = {
      ...newPayments[index],
      method: value,
      // Reset amount tendered and change when switching payment methods
      amountTendered: undefined,
      change: undefined,
    }
    setPayments(newPayments)
  }

  const handleAmountChange = (value: string, index: number) => {
    const amount = parseFloat(value) || 0
    const newPayments = [...payments]
    newPayments[index] = { ...newPayments[index], amount }
    setPayments(newPayments)
    calculateRemaining(newPayments)
  }

  const handleAmountTenderedChange = (value: string, index: number) => {
    const amountTendered = parseFloat(value) || 0
    const payment = payments[index]
    
    // Validate that amount tendered is not less than payment amount for cash payments
    if (payment.method === "cash" && amountTendered < payment.amount) {
      toast({
        title: "Invalid Amount",
        description: "Amount tendered must be equal to or greater than the payment amount",
        variant: "destructive",
      })
      return
    }
    
    const change = payment.method === "cash" ? Math.max(0, amountTendered - payment.amount) : 0

    const newPayments = [...payments]
    newPayments[index] = {
      ...newPayments[index],
      amountTendered,
      change,
    }
    setPayments(newPayments)
  }

  const handleReferenceChange = (value: string, index: number) => {
    const newPayments = [...payments]
    newPayments[index] = { ...newPayments[index], reference: value }
    setPayments(newPayments)
  }

  const handleConfirm = () => {
    // Validate payments
    const totalPaid = payments.reduce((sum, payment) => sum + (payment.amount || 0), 0)
    
    if (totalPaid < totalAmount) {
      toast({
        title: "Insufficient Payment",
        description: `Remaining balance: ${formatCurrency(totalAmount - totalPaid, currency)}`,
        variant: "destructive",
      })
      return
    }

    // Validate cash payments have sufficient amount tendered
    const invalidCashPayment = payments.some(
      (payment) => payment.method === "cash" && (!payment.amountTendered || payment.amountTendered < payment.amount)
    )

    if (invalidCashPayment) {
      toast({
        title: "Invalid Cash Payment",
        description: "Amount tendered must be equal to or greater than the payment amount for cash payments",
        variant: "destructive",
      })
      return
    }

    onConfirmPayment(payments)
    onClose()
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Payment</DialogTitle>
          <DialogDescription>
            Total Amount: {formatCurrency(totalAmount, currency)}
            {remainingAmount > 0 && (
              <span className="ml-2 text-yellow-600">
                (Remaining: {formatCurrency(remainingAmount, currency)})
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {payments.map((payment, index) => (
            <div key={index} className="space-y-2 border p-3 rounded-lg">
              <div className="flex items-center justify-between">
                <Label>Payment Method {index + 1}</Label>
                {index > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleRemovePayment(index)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>

              <Select
                value={payment.method}
                onValueChange={(value) => handlePaymentMethodChange(value, index)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="card">Credit/Debit Card</SelectItem>
                  <SelectItem value="mobile">Mobile Payment</SelectItem>
                  <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                </SelectContent>
              </Select>

              <div className="space-y-2">
                <Label>Amount</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={payment.amount || ""}
                  onChange={(e) => handleAmountChange(e.target.value, index)}
                />
              </div>

              {payment.method === "cash" && (
                <div className="space-y-2">
                  <Label>Amount Tendered</Label>
                  <div className="flex gap-2">
                    <Input
                      type="number"
                      step="0.01"
                      min={payment.amount}
                      value={payment.amountTendered || ""}
                      onChange={(e) => handleAmountTenderedChange(e.target.value, index)}
                    />
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => handleAmountTenderedChange(payment.amount?.toString() || "0", index)}
                    >
                      <Calculator className="h-4 w-4" />
                    </Button>
                  </div>
                  {payment.change !== undefined && payment.change > 0 && (
                    <p className="text-sm text-green-600">
                      Change: {formatCurrency(payment.change, currency)}
                    </p>
                  )}
                </div>
              )}

              {payment.method !== "cash" && (
                <div className="space-y-2">
                  <Label>Reference Number</Label>
                  <Input
                    type="text"
                    value={payment.reference || ""}
                    onChange={(e) => handleReferenceChange(e.target.value, index)}
                  />
                </div>
              )}
            </div>
          ))}

          {remainingAmount > 0 && payments.length < 4 && (
            <Button
              variant="outline"
              className="w-full"
              onClick={handleAddPayment}
            >
              <Plus className="h-4 w-4 mr-2" />
              Add Payment Method
            </Button>
          )}

          <div className="flex gap-2 pt-4">
            <Button variant="outline" className="flex-1" onClick={onClose}>
              Cancel
            </Button>
            <Button className="flex-1" onClick={handleConfirm}>
              Confirm Payment
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
} 