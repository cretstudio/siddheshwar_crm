import { format } from "date-fns"
import { Receipt, MapPin, Phone, Receipt as ReceiptIcon } from 'lucide-react'
import { formatCurrency } from "@/lib/utils/currency"
import { formatAdminPhone } from "@/lib/admin-phone-display"

interface SaleItem {
  productId: {
    name: string
    sku?: string
  }
  quantity: number
  total: number
  unitPrice: number
}

interface SalePayment {
  method: string
  amount: number
  amountTendered?: number
  change?: number
  reference?: string
}

interface ReceiptTemplateProps {
  sale: {
    saleNumber: string
    items: SaleItem[]
    subtotal: number
    totalDiscount: number
    totalAmount: number
    payments: SalePayment[]
    remainingBalance?: number
    paymentStatus?: string
    cashierId?: { name: string }
    createdAt: string
  }
  store: {
    name: string
    address: {
      street: string
      city: string
      state: string
      zipCode: string
      country?: string
    }
    phone: string
    taxNumber?: string
    currency?: string
    email?: string
  } | {
    name?: string
    address: string
    phone?: string
    taxNumber?: string
    currency?: string
  }
}

export function ReceiptTemplate({ sale, store }: ReceiptTemplateProps) {
  const getItemName = (item: SaleItem) => {
    return item.productId.name || 'Unknown Item'
  }

  const currency = store.currency || 'INR'

  return (
    <>
      <style>
        {`
          @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap');

          @media print {
            @page {
              size: 80mm auto;
              margin: 0;
            }
            
            body {
              margin: 0;
              padding: 0;
              width: 80mm;
              font-family: 'Poppins', sans-serif !important;
            }

            .receipt {
              width: 80mm !important;
              max-width: none !important;
              padding: 12px !important;
              margin: 0 !important;
              background: white !important;
              color: black !important;
              font-size: 12px !important;
              line-height: 1.4 !important;
              font-family: 'Poppins', sans-serif !important;
            }

            .receipt * {
              color: black !important;
              background: white !important;
              font-family: 'Poppins', sans-serif !important;
            }
          }

          .receipt {
            padding: 1rem;
            max-width: 302px;
            margin: 0 auto;
            font-family: 'Poppins', sans-serif;
          }

          .receipt-header {
            text-align: center;
            margin-bottom: 1rem;
          }

          .store-name {
            font-size: 1.5rem;
            font-weight: 600;
            margin-bottom: 0.5rem;
          }

          .store-info {
            font-size: 0.875rem;
            color: #666;
          }

          .receipt-divider {
            border-top: 1px dashed #ccc;
            margin: 0.75rem 0;
          }

          .receipt-info {
            font-size: 0.875rem;
            margin: 0.75rem 0;
          }

          .items-section {
            margin: 1rem 0;
          }

          .items-header {
            font-weight: 600;
            padding: 0.5rem 0;
            border-bottom: 2px solid #eee;
            display: flex;
            justify-content: space-between;
            align-items: center;
          }

          .items-header-item {
            font-size: 0.875rem;
          }

          .items-header-item:nth-child(1) { width: 50%; }
          .items-header-item:nth-child(2) { width: 20%; text-align: center; }
          .items-header-item:nth-child(3) { width: 30%; text-align: right; }

          .receipt-item {
            padding: 0.5rem 0;
            border-bottom: 1px solid #f5f5f5;
            display: flex;
            justify-content: space-between;
            align-items: center;
          }

          .item-detail {
            font-size: 0.875rem;
          }

          .item-detail:nth-child(1) { width: 50%; }
          .item-detail:nth-child(2) { width: 20%; text-align: center; }
          .item-detail:nth-child(3) { width: 30%; text-align: right; }

          .receipt-total {
            margin-top: 1rem;
            font-size: 0.875rem;
          }

          .total-line {
            display: flex;
            justify-content: space-between;
            margin: 0.25rem 0;
          }

          .grand-total {
            font-weight: 600;
            font-size: 1.1rem;
            margin-top: 0.5rem;
            padding-top: 0.5rem;
            border-top: 2px solid #000;
          }

          .receipt-footer {
            text-align: center;
            margin-top: 1.5rem;
            font-size: 0.875rem;
          }

          .footer-message {
            font-weight: 600;
            margin-bottom: 0.5rem;
          }

          .footer-contact {
            color: #666;
            font-size: 0.75rem;
          }

          .developer-info {
            margin-top: 1rem;
            padding-top: 1rem;
            border-top: 1px dashed #ccc;
            text-align: center;
            font-size: 0.7rem;
            color: #666;
          }
        `}
      </style>
      <div className="receipt">
        <div className="receipt-header">
          <div className="store-name">{store.name}</div>
          <div className="store-info">
            {typeof store.address === 'string' ? (
              <div>{store.address}</div>
            ) : (
              <>
                {store.address.street && <div>{store.address.street}</div>}
                {store.address.city && <div>{store.address.city}</div>}
                {/* {store.address.country && <div>{store.address.country}</div>} */}
              </>
            )}
            {store.phone && <div>Tel: {formatAdminPhone(store.phone, "-")}</div>}
            {store.taxNumber && <div>Tax ID: {store.taxNumber}</div>}
          </div>
        </div>

        <div className="receipt-divider" />

        <div className="receipt-info">
          <div className="total-line">
            <span>Receipt No:</span>
            <span>{sale.saleNumber}</span>
          </div>
          <div className="total-line">
            <span>Date:</span>
            <span>{format(new Date(sale.createdAt), "dd/MM/yyyy")}</span>
          </div>
          <div className="total-line">
            <span>Time:</span>
            <span>{format(new Date(sale.createdAt), "hh:mm a")}</span>
          </div>
          <div className="total-line">
            <span>Cashier:</span>
            <span>{sale.cashierId?.name || "Admin"}</span>
          </div>
        </div>

        <div className="receipt-divider" />

        <div className="items-section">
          <div className="items-header">
            <div className="items-header-item">Item</div>
            <div className="items-header-item">Qty</div>
            <div className="items-header-item">Amount</div>
          </div>

          {sale.items.map((item: SaleItem, index: number) => (
            <div key={index} className="receipt-item">
              <div className="item-detail">{getItemName(item)}</div>
              <div className="item-detail">{item.quantity}</div>
              <div className="item-detail">{formatCurrency(item.total, currency)}</div>
            </div>
          ))}
        </div>

        <div className="receipt-divider" />

        <div className="receipt-total">
          <div className="total-line">
            <span>Subtotal:</span>
            <span>{formatCurrency(sale.subtotal, currency)}</span>
          </div>
          {sale.totalDiscount > 0 && (
            <div className="total-line">
              <span>Discount:</span>
              <span>-{formatCurrency(sale.totalDiscount, currency)}</span>
            </div>
          )}
          <div className="total-line grand-total">
            <span>Total:</span>
            <span>{formatCurrency(sale.totalAmount, currency)}</span>
          </div>
        </div>

        <div className="receipt-divider" />

        <div className="receipt-total">
          <div className="font-bold mb-2">Payment Details</div>
          {sale.payments.map((payment: SalePayment, index: number) => (
            <div key={index}>
              <div className="total-line">
                <span>Total:</span>
                <span>{formatCurrency(payment.amount, currency)}</span>
              </div>
              {payment.method === "cash" && payment.amountTendered && (
                <>
                  <div className="total-line">
                    <span>Cash:</span>
                    <span>{formatCurrency(payment.amountTendered, currency)}</span>
                  </div>
                  {payment.change && payment.change > 0 && (
                    <div className="total-line">
                      <span>Change:</span>
                      <span>{formatCurrency(payment.change, currency)}</span>
                    </div>
                  )}
                </>
              )}
              {payment.reference && (
                <div className="text-sm">Ref: {payment.reference}</div>
              )}
            </div>
          ))}
        </div>

        <div className="receipt-footer">
          <div className="footer-message">
            {sale.paymentStatus === "partially_paid" ? (
              "*** PARTIALLY PAID ***"
            ) : (
              "Thank you for your purchase!"
            )}
          </div>
          <div className="footer-contact">
            <div>Visit us again!</div>
            <div>{formatAdminPhone(store.phone, "-")}</div>
          </div>
        </div>

        <div className="developer-info">
          Software developed by Deelaka - 0752056898
        </div>
      </div>
    </>
  )
} 
