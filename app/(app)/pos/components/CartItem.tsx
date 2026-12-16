import { Minus, Plus, Trash2, Percent, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { formatCurrency } from "@/lib/utils/currency"
import { useState } from "react"

interface CartItemProps {
  item: {
    id: string
    name: string
    price: number
    quantity: number
    sku: string
    discount?: number
    discountType?: 'percentage' | 'fixed'
  }
  onUpdateQuantity: (id: string, quantity: number) => void
  onUpdateDiscount: (id: string, discount: number, type: 'percentage' | 'fixed') => void
  onRemove: (id: string) => void
  currency?: string
}

export function CartItem({
  item,
  onUpdateQuantity,
  onUpdateDiscount,
  onRemove,
  currency = 'INR'
}: CartItemProps) {
  const [localDiscount, setLocalDiscount] = useState(item.discount?.toString() || '')
  const [discountType, setDiscountType] = useState<'percentage' | 'fixed'>(item.discountType || 'percentage')
  const [isDiscountOpen, setIsDiscountOpen] = useState(false)

  const handleDiscountApply = () => {
    const discountValue = parseFloat(localDiscount)
    if (!isNaN(discountValue) && discountValue >= 0) {
      onUpdateDiscount(item.id, discountValue, discountType)
      setIsDiscountOpen(false)
    }
  }

  const handleDiscountRemove = () => {
    onUpdateDiscount(item.id, 0, 'percentage')
    setLocalDiscount('')
    setIsDiscountOpen(false)
  }

  const calculateItemTotal = () => {
    const subtotal = item.price * item.quantity
    if (item.discount && item.discount > 0) {
      const discountAmount = item.discountType === 'percentage' 
        ? (subtotal * item.discount) / 100 
        : item.discount * item.quantity
      return subtotal - discountAmount
    }
    return subtotal
  }
  return (
    <div className="flex flex-col gap-2 p-3 bg-gray-50 rounded-lg">
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <h4 className="font-medium text-sm truncate">{item.name}</h4>
          <p className="text-xs text-muted-foreground truncate">SKU: {item.sku}</p>
        </div>
        <div className="flex items-center gap-2">
          <Popover open={isDiscountOpen} onOpenChange={setIsDiscountOpen}>
            <PopoverTrigger asChild>
              <Button
                variant={item.discount ? 'default' : 'outline'}
                size="sm"
                className="h-8 w-8 p-0"
                onClick={() => setIsDiscountOpen(true)}
              >
                <Percent className="h-3.5 w-3.5" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-64 p-3 space-y-2" align="end">
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min="0"
                  value={localDiscount}
                  onChange={(e) => setLocalDiscount(e.target.value)}
                  className="h-8"
                />
                <select
                  className="h-8 rounded-md border border-input bg-background px-2 text-sm"
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as 'percentage' | 'fixed')}
                >
                  <option value="percentage">%</option>
                  <option value="fixed">{currency}</option>
                </select>
                <Button size="sm" onClick={handleDiscountApply}>
                  Apply
                </Button>
              </div>
              {item.discount && item.discount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 text-xs text-red-500 hover:text-red-600"
                  onClick={handleDiscountRemove}
                >
                  <X className="h-3.5 w-3.5 mr-1" />
                  Remove discount
                </Button>
              )}
            </PopoverContent>
          </Popover>
          
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0 text-red-500 hover:text-red-600"
            onClick={() => onRemove(item.id)}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
      
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-8 w-8 p-0"
            onClick={() => onUpdateQuantity(item.id, item.quantity - 1)}
          >
            <Minus className="h-3 w-3" />
          </Button>
          
          <span className="w-6 text-center text-sm font-medium">
            {item.quantity}
          </span>
          
          <Button
            variant="outline"
            size="sm"
            className="h-8 w-8 p-0"
            onClick={() => onUpdateQuantity(item.id, item.quantity + 1)}
          >
            <Plus className="h-3 w-3" />
          </Button>
        </div>
        
        <div className="text-right">
          <p className="text-sm font-medium">
            {formatCurrency(calculateItemTotal(), currency)}
            {item.discount && item.discount > 0 && (
              <span className="text-xs text-muted-foreground line-through ml-1">
                {formatCurrency(item.price * item.quantity, currency)}
              </span>
            )}
          </p>
          {item.discount && item.discount > 0 && (
            <p className="text-xs text-green-600">
              -{formatCurrency(
                (item.discountType === 'percentage' 
                  ? (item.price * item.quantity * item.discount) / 100 
                  : item.discount * item.quantity),
                currency
              )} ({item.discount}{item.discountType === 'percentage' ? '%' : ` ${currency}`} off)
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
