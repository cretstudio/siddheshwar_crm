import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import {
  isLegalDocumentId, requiresLegalConsentWording, type LegalPagination,
  type LegalDocumentSummary, type LegalDocumentPreviewRequest, type LegalPreview,
  type LegalVersionDetail, type PublishLegalDocumentRequest,
} from "@/lib/legal-documents"

export class LegalRequestError extends Error {
  readonly status: number
  readonly code: string | undefined

  constructor(status: number, code: string | undefined, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export async function legalRequest<T>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await apiFetch(url, { cache: "no-store", ...init, signal: init.signal ?? AbortSignal.timeout(20_000) })
  const data = await response.json().catch((error) => {
    if (error instanceof SyntaxError) return null
    throw error
  })
  if (!response.ok) {
    const message = response.status === 401 ? "Sign in again to continue."
      : response.status === 403 ? "You do not have permission for this action."
      : data?.message || data?.error || "The legal document request failed. Please try again."
    throw new LegalRequestError(response.status, data?.code, message)
  }
  if (data === null) throw new LegalRequestError(502, undefined, "The server returned an incomplete response.")
  return data as T
}

export function legalRequestMessage(error: unknown) {
  return error instanceof LegalRequestError
    ? error.message
    : "The server did not respond. Check your connection and try again."
}

function isDocumentSummary(value: unknown): value is LegalDocumentSummary {
  if (!value || typeof value !== "object") return false
  const row = value as Record<string, unknown>
  return typeof row.id === "string" && isLegalDocumentId(row.id)
    && typeof row.type === "string" && typeof row.title === "string" && typeof row.slug === "string"
    && typeof row.isPublic === "boolean" && typeof row.isActive === "boolean"
    && typeof row.createdAt === "string" && typeof row.updatedAt === "string"
    && isAuditAdmin(row.createdBy) && isAuditAdmin(row.updatedBy)
}

function isAuditAdmin(value: unknown) {
  return value === null || (
    typeof value === "object" && value !== null && "fullName" in value && typeof value.fullName === "string"
  )
}

function isLegalPagination(value: unknown): value is LegalPagination {
  if (!value || typeof value !== "object") return false
  const pagination = value as Record<string, unknown>
  return ["page", "limit", "totalItems", "totalPages"].every((key) => Number.isInteger(pagination[key]))
    && typeof pagination.hasNextPage === "boolean" && typeof pagination.hasPreviousPage === "boolean"
}

export function parseLegalDocumentList(data: unknown) {
  const list = data && typeof data === "object" ? data as Record<string, unknown> : {}
  const rows = list.documents
  if (!Array.isArray(rows) || !rows.every(isDocumentSummary) || !isLegalPagination(list.pagination)) {
    throw new LegalRequestError(502, undefined, "The server returned an unexpected legal documents response.")
  }
  return {
    documents: rows,
    pagination: list.pagination,
  }
}

export const legalDocumentPageSize = 10

export async function createLegalDocument(title: string) {
  const result = await legalRequest<{ document: unknown }>(API_ROUTES.legalDocuments.base, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ title: title.trim() }),
  })
  if (!isDocumentSummary(result.document)) {
    throw new LegalRequestError(502, undefined, "The server returned an unexpected legal document response.")
  }
  return result.document
}

export async function getLegalDocuments(page = 1) {
  const query = new URLSearchParams({ page: String(page), limit: String(legalDocumentPageSize), sortBy: "desc", mode: "full" })
  return parseLegalDocumentList(await legalRequest(`${API_ROUTES.legalDocuments.base}?${query}`, {
    headers: { Accept: "application/json" },
  }))
}

export async function previewLegalDocument(endpoint: string, slug: string) {
  const settings: LegalDocumentPreviewRequest = {
    requiresReacceptance: requiresLegalConsentWording(slug),
  }
  const { preview } = await legalRequest<{ preview: LegalPreview }>(`${endpoint}/preview`, {
    method: "POST",
    body: JSON.stringify(settings),
  })
  return preview
}

function getPublicationFields(preview: LegalPreview) {
  if (!preview.canPublish) return
  if (typeof preview.publishToken === "string" && preview.publishToken.trim()) {
    return { publishToken: preview.publishToken }
  }
  const { draftRevision, currentPublishedVersionId, snapshotHash, requiresReacceptance } = preview
  if (
    typeof draftRevision !== "number" || !Number.isInteger(draftRevision) || draftRevision < 0
    || (currentPublishedVersionId !== null && (typeof currentPublishedVersionId !== "string" || !/^[A-Za-z0-9_-]{1,191}$/.test(currentPublishedVersionId)))
    || typeof snapshotHash !== "string" || !/^[a-f0-9]{64}$/.test(snapshotHash)
    || typeof requiresReacceptance !== "boolean"
  ) return
  return {
    expectedDraftRevision: draftRevision,
    expectedPublishedVersionId: currentPublishedVersionId,
    expectedSnapshotHash: snapshotHash,
    requiresReacceptance,
  }
}

export function canConfirmLegalPublication(preview: LegalPreview) {
  return getPublicationFields(preview) !== undefined
}

export function approveLegalPublication(preview: LegalPreview): string {
  const fields = getPublicationFields(preview)
  if (!fields) throw new LegalRequestError(409, undefined, "Request a new publication preview.")
  const request: PublishLegalDocumentRequest = fields.publishToken !== undefined
    ? { publishToken: fields.publishToken }
    : { ...fields, publicationKey: crypto.randomUUID() }
  return JSON.stringify(request)
}

export function legalPublicationNeedsNewPreview(error: unknown) {
  return error instanceof LegalRequestError && (
    error.status === 409 || error.status === 410
    || /(?:TOKEN.*(?:EXPIRED|INVALID|STALE)|(?:EXPIRED|INVALID|STALE).*TOKEN)/i.test(error.code ?? "")
  )
}

function isUncertainPublish(error: unknown) {
  return !(error instanceof LegalRequestError) || [408, 500, 502, 503, 504].includes(error.status)
}

export async function publishLegalDocument(endpoint: string, approvedBody: string) {
  const publish = () => legalRequest<{ version: LegalVersionDetail }>(`${endpoint}/publish`, { method: "POST", body: approvedBody })
  try {
    return await publish()
  } catch (error) {
    if (!isUncertainPublish(error)) throw error
    return publish()
  }
}
