import { format } from 'date-fns'
import { Readable } from 'stream'

export async function generatePDFReport(data: any[], filename: string) {
  // For now, we'll just create a simple text content
  // In a real implementation, you would use a PDF library like pdfkit
  const content = data.map(item => {
    return `\nProduct: ${item.name}\nSKU: ${item.sku}\nCategory: ${item.category}\nStock: ${item.currentStock}\nMin Stock: ${item.minStockLevel}\nMax Stock: ${item.maxStockLevel}\nCost: ${item.costPrice}\nPrice: ${item.sellingPrice}\nStatus: ${item.status}\nCreated: ${format(new Date(item.createdAt), 'yyyy-MM-dd')}\nUpdated: ${format(new Date(item.updatedAt), 'yyyy-MM-dd')}\n`;
  }).join('\n');

  // Create a readable stream from the content
  const stream = Readable.from([content]);
  return stream;
}

export async function generateExcelReport(data: any[], filename: string) {
  // For now, we'll just create a simple text content
  // In a real implementation, you would use a library like exceljs
  const content = data.map(item => {
    return `\nProduct: ${item.name}\nSKU: ${item.sku}\nCategory: ${item.category}\nStock: ${item.currentStock}\nMin Stock: ${item.minStockLevel}\nMax Stock: ${item.maxStockLevel}\nCost: ${item.costPrice}\nPrice: ${item.sellingPrice}\nStatus: ${item.status}\nCreated: ${format(new Date(item.createdAt), 'yyyy-MM-dd')}\nUpdated: ${format(new Date(item.updatedAt), 'yyyy-MM-dd')}\n`;
  }).join('\n');

  // Create a readable stream from the content
  const stream = Readable.from([content]);
  return stream;
}

export async function generateCSVReport(data: any[], filename: string) {
  // Create CSV headers
  const headers = [
    'Product',
    'SKU',
    'Category',
    'Current Stock',
    'Min Stock',
    'Max Stock',
    'Cost Price',
    'Selling Price',
    'Status',
    'Created At',
    'Updated At'
  ].join(',') + '\n';

  // Create CSV rows
  const rows = data.map(item => [
    item.name,
    item.sku,
    item.category,
    item.currentStock,
    item.minStockLevel,
    item.maxStockLevel,
    item.costPrice,
    item.sellingPrice,
    item.status,
    format(new Date(item.createdAt), 'yyyy-MM-dd'),
    format(new Date(item.updatedAt), 'yyyy-MM-dd')
  ].join(','));

  const content = headers + rows.join('\n');
  // Create a readable stream from the content
  const stream = Readable.from([content]);
  return stream;
}
