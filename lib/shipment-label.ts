import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import {
  getShipmentLabelFilename,
  getShipmentLabelHref,
} from "@/lib/shipment-label-utils"

function clickDownload(href: string, filename: string) {
  const anchor = document.createElement("a")
  anchor.href = href
  anchor.download = filename
  anchor.target = "_blank"
  anchor.rel = "noopener noreferrer"
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
}

export async function openShipmentLabel(shipmentId: string) {
  const labelWindow = window.open("about:blank", "_blank")
  if (!labelWindow) throw new Error("Allow pop-ups to open the shipping label.")
  labelWindow.opener = null

  try {
    const response = await apiFetch(
      `${API_ROUTES.shipping.base}/shipments/${encodeURIComponent(shipmentId)}/label?pdf=true&pdf_size=A4`,
    )
    const contentType = response.headers.get("content-type")?.toLowerCase() || ""
    let href: string

    if (contentType.includes("json")) {
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data?.message || data?.error || "Failed to open shipment label")
      }
      const labelHref = getShipmentLabelHref(data)
      if (!labelHref) throw new Error("The shipment label link was not included in the response")
      href = labelHref
    } else {
      if (!response.ok) {
        const message = await response.text().catch(() => "")
        throw new Error(message || "Failed to open shipment label")
      }
      href = URL.createObjectURL(await response.blob())
      window.setTimeout(() => URL.revokeObjectURL(href), 60_000)
    }

    labelWindow.location.href = href
  } catch (error) {
    labelWindow.close()
    throw error
  }
}

export async function downloadShipmentLabel(
  shipmentId: string,
  orderNumber: string,
) {
  const response = await apiFetch(
    `${API_ROUTES.shipping.base}/shipments/${encodeURIComponent(shipmentId)}/label`,
  )
  const contentType = response.headers.get("content-type")?.toLowerCase() || ""

  if (contentType.includes("json")) {
    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      throw new Error(data?.message || data?.error || "Failed to download shipment label")
    }
    const href = getShipmentLabelHref(data)
    if (!href) throw new Error("The shipment label file was not included in the response")
    clickDownload(href, `${orderNumber || "shipment"}-shipment-label.pdf`)
    return
  }

  if (!response.ok) {
    const message = await response.text().catch(() => "")
    throw new Error(message || "Failed to download shipment label")
  }

  const blob = await response.blob()
  const href = URL.createObjectURL(blob)
  clickDownload(
    href,
    getShipmentLabelFilename(response.headers.get("content-disposition"), orderNumber),
  )
  window.setTimeout(() => URL.revokeObjectURL(href), 0)
}
