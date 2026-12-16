import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { apiFetch } from "@/lib/api-client"

export interface PrintData {
  storeName: string;
  address: string;
  phone: string;
  items: Array<{
    name: string;
    quantity: number;
    price: number;
  }>;
  subtotal: number;
  discount: number;
  total: number;
  cash: number;
  change: number;
  receiptNo: string;
  date: string;
  time: string;
  cashier: string;
}

class PrinterService {
  private defaultPrinter: string | null = null;
  private isConnected: boolean = false;
  private connectionCheckInterval: NodeJS.Timeout | null = null;

  constructor() {
    this.initializePrinter();
  }

  private async initializePrinter() {
    try {
      await this.detectAndSetDefaultPrinter();
      this.startConnectionMonitoring();
    } catch (error) {
      console.error('Failed to initialize printer:', error);
    }
  }

  private startConnectionMonitoring() {
    // Check printer connection every 30 seconds
    this.connectionCheckInterval = setInterval(async () => {
      try {
        await this.checkPrinterStatus();
      } catch (error) {
        console.error('Error monitoring printer status:', error);
      }
    }, 30000);
  }

  private async detectAndSetDefaultPrinter() {
    try {
      const printers = await this.getAvailablePrinters();
      const defaultPrinter = printers.find((p: any) => p.isDefault);

      if (defaultPrinter) {
        this.defaultPrinter = defaultPrinter.name;
        this.isConnected = true;
        console.log(`Default printer set to: ${this.defaultPrinter}`);
      } else if (printers.length > 0) {
        this.defaultPrinter = (printers[0] as any).name || String(printers[0]);
        this.isConnected = true;
        console.log(`Using first available printer: ${this.defaultPrinter}`);
      } else {
        // No printers returned from API — fallback to browser print dialog when available
        if (typeof window !== 'undefined' && 'print' in window) {
          this.defaultPrinter = 'Browser Print Dialog';
          this.isConnected = true;
          console.log('No physical printers found; using Browser Print Dialog fallback');
        } else {
          throw new Error('No printers found');
        }
      }
    } catch (error) {
      console.error('Error detecting printers:', error);
      this.isConnected = false;
      throw error;
    }
  }

  async getAvailablePrinters(): Promise<{name: string, isDefault: boolean}[]> {
    try {
      const response = await apiFetch('/api/print/printers', {
        method: 'GET',
      });
      
      if (!response.ok) {
        throw new Error('Failed to fetch printers');
      }
      
      // Normalize response shape: some APIs return { printers: [...] }
      const body = await response.json();
      if (Array.isArray(body)) return body
      if (body && Array.isArray((body as any).printers)) return (body as any).printers
      // If shape is unexpected, return an empty array to fall back gracefully
      return []
    } catch (error) {
      console.error('Error getting printers:', error);
      // Fallback to browser's print API
      if (typeof window !== 'undefined' && 'print' in window) {
        return [{ name: 'Browser Print Dialog', isDefault: true }];
      }
      throw error;
    }
  }

  private async checkPrinterStatus(): Promise<boolean> {
    try {
      // If we're in a browser, we can't check printer status directly
      if (typeof window !== 'undefined') {
        this.isConnected = true;
        return true;
      }

      const response = await apiFetch('/api/print/status', {
        method: 'GET',
      });
      
      if (!response.ok) {
        throw new Error('Failed to check printer status');
      }
      
      const data = await response.json();
      // Endpoint may return `{ connected: boolean }` or `{ isConnected: boolean }`
      this.isConnected = typeof data?.isConnected === 'boolean' ? data.isConnected : Boolean(data?.connected);
      return this.isConnected;
    } catch (error) {
      console.error('Error checking printer status:', error);
      this.isConnected = false;
      return false;
    }
  }

  async getPrinterStatus() {
    return {
      isConnected: this.isConnected,
      defaultPrinter: this.defaultPrinter,
    };
  }

  async printReceipt(data: PrintData): Promise<{ success: boolean; message: string }> {
    try {
      // Check if we have a printer connection
      const isConnected = await this.checkPrinterStatus();
      
      if (!isConnected) {
        // Fallback to PDF download
        return this.downloadReceiptAsPDF(data);
      }

      // Try to print using the default printer
      const response = await apiFetch('/api/print', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...data,
          printer: this.defaultPrinter,
          paperSize: '80mm',
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Failed to print receipt');
      }

      if (!result.success) {
        throw new Error('Print job was not successful');
      }

      return { success: true, message: 'Receipt printed successfully' };
    } catch (error) {
      console.error('Printing error:', error);
      
      // Fallback to PDF download if direct printing fails
      try {
        return await this.downloadReceiptAsPDF(data);
      } catch (pdfError) {
        console.error('PDF fallback failed:', pdfError);
        throw new Error('Failed to print receipt or save as PDF');
      }
    }
  }

  private async downloadReceiptAsPDF(data: PrintData): Promise<{ success: boolean; message: string }> {
    if (typeof document === 'undefined') {
      throw new Error('PDF generation is only available in browser environments');
    }

    let tempDiv: HTMLDivElement | null = null;
    
    try {
      // Create a temporary div to render the receipt
      tempDiv = document.createElement('div');
      tempDiv.style.position = 'absolute';
      tempDiv.style.left = '-9999px';
      tempDiv.style.width = '226px'; // 80mm in pixels at 72dpi
      tempDiv.style.padding = '10px';
      tempDiv.style.fontFamily = 'Arial, sans-serif'; // Use standard font
      tempDiv.style.fontSize = '12px';
      tempDiv.style.lineHeight = '1.2';
      tempDiv.style.color = '#000';
      tempDiv.style.backgroundColor = '#fff';
      
      // Append to body for rendering
      document.body.appendChild(tempDiv);
      
      // Format date as DD/MM/YYYY
      const formattedDate = new Date().toLocaleDateString('en-GB');
      
      // Build receipt HTML
      tempDiv.innerHTML = `
        <div style="width: 100%; text-align: center;">
          <h2 style="margin: 5px 0; font-size: 16px; font-weight: bold; text-transform: uppercase;">${data.storeName}</h2>
          <p style="margin: 2px 0; font-size: 10px;">${data.address}</p>
          <p style="margin: 2px 0 8px 0; font-size: 10px;">${data.phone}</p>
          
          <div style="border-top: 1px dashed #000; margin: 5px 0;"></div>
          
          <div style="text-align: left; margin: 5px 0;">
            <div style="display: flex; justify-content: space-between; margin: 4px 0; font-size: 10px;">
              <span>#${data.receiptNo}</span>
              <span>${formattedDate} ${data.time}</span>
            </div>
            <div style="font-size: 10px; margin-bottom: 5px;">Cashier: ${data.cashier}</div>
            
            <div style="margin: 8px 0;">
              ${data.items.map(item => `
                <div style="display: flex; justify-content: space-between; margin: 2px 0; font-size: 11px;">
                  <span>${item.quantity} x ${item.name}</span>
                  <span>${(item.price).toFixed(2)}</span>
                </div>
              `).join('')}
            </div>
          </div>
          
          <div style="border-top: 1px dashed #000; margin: 8px 0;"></div>
          
          <div style="text-align: right; margin: 5px 0;">
            <div style="display: flex; justify-content: space-between; margin: 4px 0; font-size: 12px;">
              <span>SUBTOTAL:</span>
              <span>${data.subtotal.toFixed(2)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; margin: 4px 0; font-size: 12px;">
              <span>DISCOUNT:</span>
              <span>${data.discount ? data.discount.toFixed(2) : '0.00'}</span>
            </div>
            <div style="display: flex; justify-content: space-between; margin: 8px 0; font-weight: bold; font-size: 12px;">
              <span>TOTAL:</span>
              <span>${data.total.toFixed(2)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; margin: 4px 0; font-size: 12px;">
              <span>CASH:</span>
              <span>${data.cash.toFixed(2)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; margin: 4px 0 10px 0; font-weight: bold; font-size: 12px;">
              <span>CHANGE:</span>
              <span>${data.change.toFixed(2)}</span>
            </div>
          </div>
          
          <div style="text-align: center; margin-top: 10px; font-size: 10px; color: #555;">
            <p style="margin: 3px 0;">Thank you for shopping with us!</p>
            <p style="margin: 3px 0;">${new Date().getFullYear()} ${data.storeName}</p>
          </div>
        </div>
      `;

      // Use html2canvas to render the receipt
      const canvas = await html2canvas(tempDiv, {
        scale: 3, // Higher scale for better quality
        width: 226, // 80mm in pixels at 72dpi
        windowWidth: 226,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
        allowTaint: true,
        removeContainer: true
      });
      
      // Calculate PDF dimensions
      const pdfWidth = 80; // mm
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

      // Create PDF with built-in 'courier' font to avoid font loading issues
      const pdf = new jsPDF({
        orientation: pdfHeight > pdfWidth ? 'portrait' : 'landscape',
        unit: 'mm',
        format: [pdfWidth, pdfHeight + 10] // Add some padding
      });
      
      // Set font to built-in 'courier' which is available by default
      pdf.setFont('courier');

      // Add image to PDF
      const imgData = canvas.toDataURL('image/png', 1.0);
      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
      
      // Save the PDF
      pdf.save(`receipt-${data.receiptNo}.pdf`);
      
      return { 
        success: true, 
        message: 'Receipt downloaded as PDF' 
      };
    } catch (error) {
      console.error('Error generating PDF:', error);
      throw new Error('Failed to generate PDF receipt');
    } finally {
      // Clean up the temporary div if it exists
      if (tempDiv && tempDiv.parentNode === document.body) {
        document.body.removeChild(tempDiv);
      }
    }
  }
}

export const printerService = new PrinterService();
