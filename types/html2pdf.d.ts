declare module 'html2pdf.js' {
  interface Html2PdfOptions {
    margin?: number
    filename?: string
    image?: { type?: string; quality?: number }
    html2canvas?: {
      scale?: number
      useCORS?: boolean
      backgroundColor?: string
      windowWidth?: number
      onclone?: (clonedDocument: Document) => void
    }
    jsPDF?: { unit?: string; format?: [number, number]; orientation?: string }
    pagebreak?: { mode?: string[] }
  }

  interface Html2Pdf {
    set: (options: Html2PdfOptions) => Html2Pdf
    from: (element: HTMLElement) => Html2Pdf
    outputPdf: (type: "blob") => Promise<Blob>
    save: () => Promise<void>
  }

  function html2pdf(): Html2Pdf
  export = html2pdf
}
