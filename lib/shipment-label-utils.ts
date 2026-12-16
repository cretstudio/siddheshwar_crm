const LABEL_KEYS = [
  "labelUrl",
  "labelURL",
  "label_url",
  "pdfUrl",
  "pdfURL",
  "pdf_url",
  "downloadUrl",
  "downloadURL",
  "download_url",
  "pdf_download_link",
  "label",
  "pdf",
  "url",
] as const

const LABEL_CONTAINERS = ["data", "result", "shipment", "packages", "documents"] as const

export function getShipmentLabelFilename(
  contentDisposition: string | null,
  orderNumber: string,
) {
  const encoded = contentDisposition?.match(/filename\*=UTF-8''([^;]+)/i)?.[1]
  const quoted = contentDisposition?.match(/filename="([^"]+)"/i)?.[1]
  const plain = contentDisposition?.match(/filename=([^;]+)/i)?.[1]
  const headerFilename = encoded ? decodeURIComponent(encoded) : quoted || plain?.trim()

  return headerFilename || `${orderNumber || "shipment"}-shipment-label.pdf`
}

export function getShipmentLabelHref(payload: unknown, depth = 0): string | null {
  if (depth > 4 || payload == null) return null
  if (typeof payload === "string") {
    const value = payload.trim()
    return /^(https?:\/\/|blob:|data:application\/pdf)/i.test(value) ? value : null
  }
  if (Array.isArray(payload)) {
    for (const item of payload) {
      const href = getShipmentLabelHref(item, depth + 1)
      if (href) return href
    }
    return null
  }
  if (typeof payload !== "object") return null

  const record = payload as Record<string, unknown>
  for (const key of LABEL_KEYS) {
    const candidate = record[key]
    if (typeof candidate === "string" && /^JVBERi0[\w+/=\r\n]*$/.test(candidate.trim())) {
      return `data:application/pdf;base64,${candidate.trim()}`
    }
    const href = getShipmentLabelHref(candidate, depth + 1)
    if (href) return href
  }
  for (const key of LABEL_CONTAINERS) {
    const href = getShipmentLabelHref(record[key], depth + 1)
    if (href) return href
  }
  return null
}
