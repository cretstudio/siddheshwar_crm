import React, { useState, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Download, Printer } from "lucide-react"
import { ReceiptTemplate } from "@/components/receipt/ReceiptTemplate"
import html2pdf from 'html2pdf.js'
import { printReceipt } from '@/lib/utils/printer'
import { apiFetch } from "@/lib/api-client"

interface BillPreviewDialogProps {
  isOpen: boolean
  onClose: () => void
  sale: {
    saleNumber: string
    items: Array<{
      productId: { name: string }
      quantity: number
      unitPrice: number
      total: number
    }>
    subtotal: number
    totalDiscount: number
    totalAmount: number
    payments: Array<{
      method: string
      amount: number
      amountTendered?: number
      change?: number
      reference?: string
    }>
    cashierId?: { name: string }
    createdAt: string
    remainingBalance?: number
    paymentStatus?: string
  }
  currency?: string
}

export function BillPreviewDialog({ isOpen, onClose, sale, currency = 'INR' }: BillPreviewDialogProps) {
  const receiptRef = React.useRef<HTMLDivElement>(null)
  const [isPrinting, setIsPrinting] = useState(false)
  const [store, setStore] = useState<{
    name: string
    address: {
      street: string
      city: string
      state: string
      zipCode: string
      country: string
    }
    phone: string
    email: string
    taxNumber: string
    currency: string
  } | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const handleDownloadPDF = async () => {
    if (!receiptRef.current) return

    const opt = {
      margin: 0,
      filename: `receipt-${sale.saleNumber}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { 
        scale: 2,
        width: 302, // 80mm at 96 DPI
        windowWidth: 302
      },
      jsPDF: { 
        unit: 'mm',
        format: [80, 297] as [number, number], // Standard receipt width (80mm) and A4 height
        orientation: 'portrait'
      }
    }

    try {
      await html2pdf().set(opt).from(receiptRef.current).save()
    } catch (error) {
      console.error('Error generating PDF:', error)
    }
  }

  useEffect(() => {
    const fetchStoreData = async () => {
      try {
        const response = await apiFetch('/api/store')
        if (!response.ok) {
          throw new Error('Failed to fetch store data')
        }
        const data = await response.json()
        setStore(data.store)
      } catch (err) {
        console.error('Error fetching store data:', err)
        setError('Failed to load store information. Please check your connection and try again.')
        setStore(null)
      } finally {
        setIsLoading(false)
      }
    }

    if (isOpen) {
      fetchStoreData()
    }
  }, [isOpen, currency])

  const handlePrint = async () => {
    if (!receiptRef.current) return
    try {
      setIsPrinting(true)
      await printReceipt(receiptRef.current)
    } catch (error) {
      console.error('Error printing:', error)
    } finally {
      setIsPrinting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between">
            <span>Bill Preview</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={handleDownloadPDF}>
                <Download className="h-4 w-4 mr-2" />
                Save PDF
              </Button>
              <Button variant="outline" size="sm" onClick={handlePrint} disabled={isPrinting}>
                <Printer className="h-4 w-4 mr-2" />
                Print
              </Button>
            </div>
          </DialogTitle>
          <DialogDescription>
            Review the bill before printing
          </DialogDescription>
        </DialogHeader>

        <div className="bg-white p-4 rounded-lg" ref={receiptRef} style={{ width: '302px', margin: '0 auto' }}>
          {isLoading ? (
            <div className="flex items-center justify-center p-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900"></div>
            </div>
          ) : error || !store ? (
            <div className="text-center p-4 text-red-500">
              {error || 'Store information not available'}
            </div>
          ) : (
            <ReceiptTemplate
              sale={sale}
              store={{
                name: store.name,
                address: {
                  street: store.address.street,
                  city: store.address.city,
                  state: store.address.state,
                  zipCode: store.address.zipCode,
                  country: store.address.country
                },
                phone: store.phone,
                email: store.email,
                taxNumber: store.taxNumber,
                currency: store.currency || currency
              }}
            />
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button onClick={handlePrint} disabled={isPrinting}>
            {isPrinting ? "Printing..." : "Print Receipt"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
} 
