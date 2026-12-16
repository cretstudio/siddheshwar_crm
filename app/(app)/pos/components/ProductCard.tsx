import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { formatCurrency } from "@/lib/utils/currency"
import { Plus } from "lucide-react"

interface Product {
  _id: string
  name: string
  sellingPrice: number
  sku: string
  category: { name: string }
  currentStock: number
}

export function ProductCard({
  product,
  onAddToCart,
}: {
  product: Product
  onAddToCart: (product: Product) => void
}) {
  return (
    <Card
      className={`relative overflow-hidden transition-all duration-200 hover:shadow-lg ${
        product.currentStock <= 0 ? "opacity-70 cursor-not-allowed" : "cursor-pointer hover:border-primary"
      }`}
      onClick={() => product.currentStock > 0 && onAddToCart(product)}
    >
      <CardContent className="p-3">
        <div className="flex flex-col h-full">
          <div className="flex justify-between items-start mb-2">
            <h3 className="font-medium text-sm leading-tight line-clamp-2 flex-1">
              {product.name}
            </h3>
            <Badge 
              variant={product.currentStock > 10 ? "default" : product.currentStock > 0 ? "secondary" : "destructive"}
              className="ml-2 flex-shrink-0"
            >
              {product.currentStock}
            </Badge>
          </div>
          
          <p className="text-xs text-muted-foreground mb-2 truncate">
            SKU: {product.sku}
          </p>
          
          <div className="mt-auto pt-2 border-t border-gray-100">
            <div className="flex items-center justify-between">
              <span className="font-bold text-base text-primary">
                {formatCurrency(product.sellingPrice, 'INR')}
              </span>
              <Button 
                size="sm" 
                className="h-7 w-7 p-0 rounded-full"
                onClick={(e) => {
                  e.stopPropagation()
                  onAddToCart(product)
                }}
                disabled={product.currentStock <= 0}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </CardContent>
      
      {product.currentStock <= 0 && (
        <div className="absolute inset-0 bg-black/5 flex items-center justify-center">
          <span className="bg-destructive text-destructive-foreground text-xs font-medium px-2 py-0.5 rounded">
            Out of Stock
          </span>
        </div>
      )}
    </Card>
  )
}
