"use client"

import Handlebars from "handlebars"
import QRCode from "qrcode"

export type InvoiceTemplateData = Record<string, unknown>

export type OrderInvoice = {
  status?: string | null
  template?: string | null
  orderId?: string | null
  orderNumber?: string | null
  qrCode?: string | null
  templateData?: InvoiceTemplateData | null
}

const LOCAL_TEMPLATE_PATH = "/templates/orderInvoice.template.hbs"
const STATIC_ASSETS = new Set(["laxminarayan-pearls-logo.png", "iso-badge.png", "plain-watermark.png"])
let templatePromise: Promise<Handlebars.TemplateDelegate> | null = null

const frontendBasePath = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/^\/+|\/+$/g, "")
const frontendPath = (path: string) => `${frontendBasePath ? `/${frontendBasePath}` : ""}${path}`

const getStaticAssetUrl = (assetName: unknown) => {
  if (typeof assetName !== "string" || !STATIC_ASSETS.has(assetName)) return assetName
  return frontendPath(`/invoicefiles/${assetName}`)
}

const getTemplate = async () => {
  if (!templatePromise) {
    const templatePath = frontendPath(LOCAL_TEMPLATE_PATH)
    templatePromise = fetch(templatePath, { credentials: "same-origin", cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error(`Template request returned HTTP ${response.status} at ${templatePath}.`)
        return response.text()
      })
      .then((source) => Handlebars.compile(source, { strict: false }))
      .catch((error) => {
        templatePromise = null
        throw new Error(`Failed to load invoice template at ${templatePath}: ${error instanceof Error ? error.message : String(error)}`)
      })
  }
  return templatePromise
}

const cloneTemplateData = (templateData: InvoiceTemplateData): InvoiceTemplateData => {
  if (typeof structuredClone === "function") return structuredClone(templateData)
  return JSON.parse(JSON.stringify(templateData)) as InvoiceTemplateData
}

const resolveLocalAssets = (data: InvoiceTemplateData) => {
  for (const key of ["supplierLogoImage", "isoBadgeImage", "watermarkImage", "signatureImage"]) {
    if (key in data) data[key] = getStaticAssetUrl(data[key])
  }
  return data
}

const safeFilenamePart = (value: string) => value.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "order"

const addInvoiceActions = (html: string, orderNumber: unknown) => {
  const filename = `Invoice-${safeFilenamePart(textValue(orderNumber) || "order")}.pdf`
  const filenameLiteral = JSON.stringify(filename)
  const pdfLibrary = `<script src="${frontendPath("/vendor/html2pdf.bundle.min.js")}"></script>`
  const actions = `<style>
    .invoice-actions { position: fixed; top: 16px; right: 16px; z-index: 9999; display: flex; gap: 8px; }
    .invoice-actions button { border: 0; border-radius: 6px; padding: 10px 14px; color: #fff; background: var(--orange-deep); cursor: pointer; font: 700 13px Arial, sans-serif; box-shadow: 0 2px 8px rgba(0,0,0,.18); }
    .invoice-actions button:hover { color: var(--ink); background: var(--orange); }
    @media print { .invoice-actions { display: none !important; } }
  </style>
  <nav class="invoice-actions" aria-label="Invoice actions">
    <button type="button" id="invoice-download">Download</button>
    <button type="button" id="invoice-print">Print</button>
  </nav>
  <script>
    document.getElementById("invoice-print").addEventListener("click", function () { window.print(); });
    document.getElementById("invoice-download").addEventListener("click", function () {
      if (typeof window.html2pdf !== "function") {
        alert("PDF download is unavailable. Please refresh the invoice and try again.");
        return;
      }
      var source = document.querySelector(".sheet");
      if (!source) {
        alert("Invoice content is unavailable. Please refresh the invoice and try again.");
        return;
      }
      window.html2pdf().set({
        margin: 0,
        filename: ${filenameLiteral},
        image: { type: "jpeg", quality: 0.98 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          backgroundColor: "#fff",
          windowWidth: 794
        },
        jsPDF: { unit: "mm", format: [210, 297], orientation: "portrait" },
        pagebreak: { mode: ["css", "legacy"] }
      }).from(source).save().then(function () {
        if (window.frameElement) window.frameElement.remove();
      }).catch(function () {
        if (window.frameElement) window.frameElement.remove();
        alert("PDF download failed. Please try again.");
      });
    });
  </script>`
  return html.replace("</body>", `${pdfLibrary}${actions}</body>`)
}

export async function renderInvoiceHtml(invoice: OrderInvoice): Promise<string> {
  const templateData = invoice.templateData
  if (!templateData || typeof templateData !== "object" || Array.isArray(templateData)) {
    throw new Error("Invoice template data is unavailable.")
  }
  if (!textValue(invoice.qrCode)) throw new Error("Invoice QR data is unavailable.")

  const qrImage = await QRCode.toDataURL(invoice.qrCode as string, { errorCorrectionLevel: "M", margin: 1, width: 320 })
  const data = resolveLocalAssets(cloneTemplateData(templateData))
  data.invoiceQrImage = qrImage

  const render = await getTemplate()
  return addInvoiceActions(render(data), data.orderNumber || invoice.orderNumber)
}

const textValue = (value: unknown) => typeof value === "string" ? value.trim() : ""

type InvoiceInitialAction = "print" | "download"

const withInitialAction = (html: string, initialAction?: InvoiceInitialAction) => {
  const actionScript = initialAction
    ? `<script>window.addEventListener("load", function () { document.getElementById("invoice-${initialAction}")?.click(); }, { once: true });</script>`
    : ""
  return actionScript ? html.replace("</body>", `${actionScript}</body>`) : html
}

export const openInvoiceHtml = (invoiceWindow: Window, html: string, initialAction?: InvoiceInitialAction) => {
  const documentHtml = withInitialAction(html, initialAction)
  invoiceWindow.document.open()
  invoiceWindow.document.write(documentHtml)
  invoiceWindow.document.close()
}

export const downloadInvoiceHtml = (html: string) => {
  const frame = document.createElement("iframe")
  frame.title = "Invoice PDF download"
  frame.setAttribute("aria-hidden", "true")
  Object.assign(frame.style, {
    position: "fixed",
    left: "-10000px",
    top: "0",
    width: "794px",
    height: "1123px",
    border: "0",
    pointerEvents: "none",
  })
  document.body.appendChild(frame)

  const frameWindow = frame.contentWindow
  if (!frameWindow) {
    frame.remove()
    throw new Error("The invoice download could not be prepared.")
  }

  openInvoiceHtml(frameWindow, html, "download")
  window.setTimeout(() => frame.remove(), 30_000)
}

export const printInvoiceHtml = (html: string) => {
  const frame = document.createElement("iframe")
  frame.title = "Invoice print"
  frame.setAttribute("aria-hidden", "true")
  Object.assign(frame.style, {
    position: "fixed",
    left: "-10000px",
    top: "0",
    width: "794px",
    height: "1123px",
    border: "0",
    pointerEvents: "none",
  })
  document.body.appendChild(frame)

  const frameWindow = frame.contentWindow
  if (!frameWindow) {
    frame.remove()
    throw new Error("The invoice print view could not be prepared.")
  }

  frameWindow.addEventListener("afterprint", () => frame.remove(), { once: true })
  openInvoiceHtml(frameWindow, html, "print")
  window.setTimeout(() => frame.remove(), 60_000)
}

const fetchInvoiceBlob = async (url: string) => {
  const response = await fetch(url, { credentials: "same-origin" })
  if (!response.ok) throw new Error(`Invoice request returned HTTP ${response.status}.`)
  return response.blob()
}

export const downloadInvoiceUrl = async (url: string, orderNumber: string) => {
  const objectUrl = URL.createObjectURL(await fetchInvoiceBlob(url))
  const link = document.createElement("a")
  link.href = objectUrl
  link.download = `Invoice-${safeFilenamePart(orderNumber)}.pdf`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1_000)
}

export const printInvoiceUrl = async (url: string) => {
  const objectUrl = URL.createObjectURL(await fetchInvoiceBlob(url))
  const frame = document.createElement("iframe")
  frame.title = "Invoice PDF print"
  frame.setAttribute("aria-hidden", "true")
  Object.assign(frame.style, {
    position: "fixed",
    left: "-10000px",
    top: "0",
    width: "794px",
    height: "1123px",
    border: "0",
    pointerEvents: "none",
  })

  const cleanup = () => {
    frame.remove()
    URL.revokeObjectURL(objectUrl)
  }
  frame.addEventListener("load", () => {
    const frameWindow = frame.contentWindow
    if (!frameWindow) {
      cleanup()
      return
    }
    frameWindow.addEventListener("afterprint", cleanup, { once: true })
    frameWindow.focus()
    frameWindow.print()
  }, { once: true })
  frame.src = objectUrl
  document.body.appendChild(frame)
  window.setTimeout(cleanup, 60_000)
}
