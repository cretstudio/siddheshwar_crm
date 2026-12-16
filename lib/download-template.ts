"use client"

import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"

const TEMPLATE_FILE_NAME = "products_import_template.xlsx"
const WORKBOOK_EXTENSIONS = /\.(xlsx|xls|xlsm)$/i

const fileNameFrom = (contentDisposition: string | null, fallback: string) => {
  if (!contentDisposition) return fallback
  // Covers both `filename="x.xlsx"` and the RFC 5987 `filename*=UTF-8''x.xlsx`.
  const encoded = /filename\*=(?:UTF-8'')?([^;]+)/i.exec(contentDisposition)
  if (encoded) {
    try {
      return decodeURIComponent(encoded[1].trim().replace(/^["']|["']$/g, ""))
    } catch {
      return encoded[1].trim().replace(/^["']|["']$/g, "")
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(contentDisposition)
  return plain ? plain[1].trim() : fallback
}

// The importer reads workbooks, so a csv name coming back from the server is
// rewritten rather than saved with the wrong double click behaviour. A name
// with no extension at all is given one for the same reason.
const asWorkbookName = (name: string) => {
  if (/\.csv$/i.test(name)) return name.replace(/\.csv$/i, ".xlsx")
  return WORKBOOK_EXTENSIONS.test(name) ? name : `${name}.xlsx`
}

/**
 * Downloads the product import template to the browser's usual downloads
 * folder. Auth is cookie based, so this cannot be a plain link and has to go
 * through a fetch plus a blob URL.
 *
 * Returns the file name that was saved, for the confirmation toast.
 */
export async function downloadProductImportTemplate(): Promise<string> {
  const response = await apiFetch(API_ROUTES.productImport.template)
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(data?.message || data?.error || "Failed to download the template")
  }

  const blob = await response.blob()
  const fileName = asWorkbookName(
    fileNameFrom(response.headers.get("content-disposition"), TEMPLATE_FILE_NAME),
  )

  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  // Revoked on the next tick so the navigation has already started.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)

  return fileName
}
