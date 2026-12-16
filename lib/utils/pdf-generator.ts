import PDFDocument from 'pdfkit'
import { writeFile, mkdir } from 'fs/promises'
import { join } from 'path'
import { existsSync } from 'fs'
import { createWriteStream } from 'fs'

interface ReceiptData {
  storeName: string
  address: string
  phone: string
  items: Array<{
    name: string
    quantity: number
    price: number
  }>
  subtotal: number
  discount: number
  total: number
  cash: number
  change: number
  receiptNo: string
  date: string
  time: string
  cashier: string
}

export async function generateReceiptPDF(data: ReceiptData): Promise<string> {
  // Ensure receipts directory exists
  const receiptsDir = join(process.cwd(), 'public', 'receipts')
  if (!existsSync(receiptsDir)) {
    await mkdir(receiptsDir, { recursive: true })
  }

  const doc = new PDFDocument({
    size: [227, 800], // 80mm receipt width (227 pixels) with dynamic height
    margins: {
      top: 10,
      bottom: 10,
      left: 10,
      right: 10
    }
  })

  // Set up the document
  doc.font('Helvetica')

  // Store Header
  doc.fontSize(12)
    .font('Helvetica-Bold')
    .text(data.storeName.toUpperCase(), { align: 'center' })
  doc.fontSize(10)
    .font('Helvetica')
    .text(data.address, { align: 'center' })
    .text(`Tel: ${data.phone}`, { align: 'center' })
    .moveDown()

  // Receipt Info
  doc.fontSize(10)
    .text('--------------------------------')
    .text(`Receipt No: ${data.receiptNo}`)
    .text(`Date: ${data.date}`)
    .text(`Time: ${data.time}`)
    .text(`Cashier: ${data.cashier}`)
    .text('--------------------------------')
    .moveDown()

  // Column Headers
  const tableTop = doc.y
  doc.font('Helvetica-Bold')
    .text('ITEM', 10, tableTop)
    .text('QTY', 140, tableTop, { width: 30, align: 'right' })
    .text('PRICE', 170, tableTop, { width: 47, align: 'right' })

  doc.text('--------------------------------')
    .moveDown(0.5)

  // Items
  doc.font('Helvetica')
  data.items.forEach((item) => {
    const y = doc.y
    doc.text(item.name.length > 20 ? item.name.substring(0, 17) + '...' : item.name, 10, y, { width: 120 })
    doc.text(item.quantity.toString(), 140, y, { width: 30, align: 'right' })
    doc.text(`₹${item.price.toFixed(2)}`, 170, y, { width: 47, align: 'right' })
    doc.moveDown(0.5)
  })

  doc.text('--------------------------------')
    .moveDown(0.5)

  // Totals
  doc.text(`Subtotal: ₹${data.subtotal.toFixed(2)}`, { align: 'right' })
  if (data.discount > 0) {
    doc.text(`Discount: ₹${data.discount.toFixed(2)}`, { align: 'right' })
  }
  doc.font('Helvetica-Bold')
    .text(`TOTAL: ₹${data.total.toFixed(2)}`, { align: 'right' })
    .moveDown()

  // Payment Details
  doc.font('Helvetica')
    .text('--------------------------------')
    .text(`Cash: ₹${data.cash.toFixed(2)}`, { align: 'right' })
    .text(`Change: ₹${data.change.toFixed(2)}`, { align: 'right' })
    .text('--------------------------------')
    .moveDown()

  // Footer
  doc.text('Thank you for your purchase!', { align: 'center' })
    .text('Visit us again!', { align: 'center' })
    .moveDown()
    .fontSize(8)
    .text('Software by Deelaka', { align: 'center' })
    .text('Tel: 0752056898', { align: 'center' })

  // Save the PDF
  const fileName = `receipt-${data.receiptNo}-${Date.now()}.pdf`
  const filePath = join(receiptsDir, fileName)
  
  return new Promise((resolve, reject) => {
    // Create write stream
    const writeStream = createWriteStream(filePath)
    
    // Pipe the PDF document to the write stream
    doc.pipe(writeStream)
    
    // Handle events
    writeStream.on('finish', () => {
      resolve(`/receipts/${fileName}`) // Return the public URL
    })
    
    writeStream.on('error', (error) => {
      console.error('Error saving PDF:', error)
      reject(error)
    })

    // End the document
    doc.end()
  })
} 