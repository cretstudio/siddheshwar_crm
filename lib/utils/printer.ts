import { jsPDF } from "jspdf"
import html2canvas from "html2canvas"

export interface Printer {
  name: string
  type: "receipt" | "label" | "kitchen" | "thermal"
  connection: string
  isDefault: boolean
}

/**
 * Detect available printers on the system
 * In a web environment, this will return the browser's print dialog as the default printer
 */
export async function detectPrinters(): Promise<Printer[]> {
  try {
    // In a browser environment, we can only detect the print dialog
    if (typeof window !== "undefined") {
      return [{
        name: "Browser Print Dialog",
        type: "receipt",
        connection: "browser",
        isDefault: true
      }]
    }
    
    // In a Node.js environment (Electron, etc.), you would implement actual printer detection here
    // This is a placeholder for server-side printer detection
    return []
  } catch (error) {
    console.error("Error detecting printers:", error)
    return []
  }
}

/**
 * Print an HTML element as a receipt
 * @param element The HTML element to print
 * @param options Print options
 * @returns A promise that resolves when printing is complete
 */
export async function printReceipt(
  element: HTMLElement,
  options: {
    printerName?: string
    silent?: boolean
    copies?: number
  } = {}
): Promise<boolean> {
  return new Promise((resolve, reject) => {
    // Check if we're in a browser environment
    if (typeof window === 'undefined') {
      reject(new Error('Printing is only supported in browser environments'))
      return
    }

    // Create a hidden iframe for printing
    const iframe = document.createElement('iframe')
    let cleanupCalled = false
    
    let timeout: NodeJS.Timeout
    
    // Set up cleanup function
    const cleanup = () => {
      if (cleanupCalled) return
      cleanupCalled = true
      window.removeEventListener('message', handleMessage)
      if (timeout) clearTimeout(timeout)
      if (iframe && document.body.contains(iframe)) {
        document.body.removeChild(iframe)
      }
    }
    
    // Handle print completion
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'printComplete') {
        cleanup()
        resolve(true)
      } else if (event.data?.type === 'printError') {
        cleanup()
        reject(new Error(event.data.error || 'Printing failed'))
      }
    }
    
    try {
      // Set up message listener before doing anything else
      window.addEventListener('message', handleMessage)
      
      // Set up iframe
      iframe.style.position = 'fixed'
      iframe.style.right = '-9999px'
      iframe.style.bottom = '-9999px'
      document.body.appendChild(iframe)

      // Add the print styles
      const printStyles = `
        @page {
          size: 80mm auto;
          margin: 0;
        }
        @media print {
          html, body {
            margin: 0;
            padding: 0;
            width: 80mm;
          }
          * {
            font-family: 'Poppins', sans-serif !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
        }
      `

      // Set up the iframe content
      const iframeDoc = iframe.contentWindow?.document
      if (!iframeDoc) {
        throw new Error('Could not access iframe document')
      }

      // Clone the element to avoid modifying the original
      const elementToPrint = element.cloneNode(true) as HTMLElement
      
      // Add a class to identify the print content
      elementToPrint.classList.add('print-content')

      iframeDoc.write(`
        <!DOCTYPE html>
        <html>
          <head>
            <title>Receipt</title>
            <style>${printStyles}</style>
            <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet">
          </head>
          <body>
            ${elementToPrint.outerHTML}
            <script>
              // Auto-print once everything is loaded
              document.fonts.ready.then(() => {
                setTimeout(() => {
                  window.print();
                }, 100);
              });
              
              // Handle print events
              window.addEventListener('afterprint', () => {
                window.parent.postMessage({ type: 'printComplete', success: true }, '*');
              });
              
              // Handle print errors
              window.addEventListener('beforeprint', () => {
                try {
                  // Check if we can access the print function
                  if (window.print) return true;
                  throw new Error('Print function not available');
                } catch (error) {
                  window.parent.postMessage({ 
                    type: 'printError', 
                    error: error instanceof Error ? error.message : 'Unknown print error' 
                  }, '*');
                  return false;
                }
              });
            </script>
          </body>
        </html>
      `)
      iframeDoc.close()

      // Set a timeout in case the print dialog is blocked
      timeout = setTimeout(() => {
        cleanup()
        reject(new Error('Print dialog was blocked or took too long'))
      }, 30000)

      // Clean up timeout when done
      if (iframe.contentWindow) {
        iframe.contentWindow.addEventListener('afterprint', () => {
          cleanup()
        }, { once: true })
      }
    } catch (error) {
      cleanup()
      reject(error)
    }
  })
}

/**
 * Convert an HTML element to a PDF and download it
 * @param element The HTML element to convert
 * @param filename The name of the PDF file
 * @returns A promise that resolves when the PDF is downloaded
 */
export async function downloadAsPDF(
  element: HTMLElement,
  filename: string = 'receipt.pdf'
): Promise<void> {
  try {
    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      logging: false,
      backgroundColor: '#fff',
    })

    const imgData = canvas.toDataURL('image/png')
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: [80, 297], // 80mm width, A4 height (will auto-adjust)
    })

    const imgProps = pdf.getImageProperties(imgData)
    const pdfWidth = 70 // 80mm - 5mm margins on each side
    const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width
    
    pdf.addImage(imgData, 'PNG', 5, 5, pdfWidth, pdfHeight)
    pdf.save(filename)
    
  } catch (error) {
    console.error('Error generating PDF:', error)
    throw new Error('Failed to generate PDF')
  }
} 