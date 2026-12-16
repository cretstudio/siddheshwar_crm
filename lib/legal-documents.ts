export const legalDocumentRoute = "/page-builder/legal-document"

export const legalDocumentNames = {
  TERMS_AND_CONDITIONS: "Terms and Conditions",
  PRIVACY_POLICY: "Privacy Policy",
} as const

export type LegalDocumentType = keyof typeof legalDocumentNames
export function isLegalDocumentType(value: string): value is LegalDocumentType {
  return Object.hasOwn(legalDocumentNames, value)
}

export function isLegalDocumentId(value: string) {
  return /^[A-Za-z0-9_-]{1,191}$/.test(value)
}

export function requiresLegalConsentWording(slug: string) {
  return slug === "privacy-policy" || slug === "terms-and-conditions"
}

export function getDefaultLegalConsentWording(slug: string, savedWording: string) {
  if (savedWording.trim() || !requiresLegalConsentWording(slug)) return undefined
  return slug === "privacy-policy"
    ? "I acknowledge the Privacy Policy."
    : "I agree to the Terms & Conditions."
}

type LegalDocumentAdmin = { id: string; fullName: string }

export type LegalDocumentSummary = {
  id: string
  type: string
  title: string
  slug: string
  isActive: boolean
  isPublic: boolean
  createdAt: string
  createdBy: LegalDocumentAdmin | null
  updatedAt: string
  updatedBy: LegalDocumentAdmin | null
}

export type LegalDocument = LegalDocumentSummary & {
  draftRevision: number
  draftContent: string
  draftConsentWording: string
}

export type LegalDraft = { title: string; content: string; consentWording: string }
export type UpdateLegalDocumentDraftRequest = Partial<LegalDraft> & { expectedDraftRevision: number }

export function getLegalDraft(document: LegalDocument): LegalDraft {
  return {
    title: document.title,
    content: document.draftContent,
    consentWording: document.draftConsentWording,
  }
}

export function changedLegalDraftFields(saved: LegalDraft, draft: LegalDraft): Partial<LegalDraft> {
  const changes: Partial<LegalDraft> = {}
  for (const key of ["title", "content", "consentWording"] as const) {
    if (saved[key] !== draft[key]) changes[key] = draft[key]
  }
  return changes
}

export type LegalDocumentPreviewRequest = { requiresReacceptance: boolean }

export type LegalPreview = LegalDocumentPreviewRequest & {
  title: string
  nextVersionNumber: number
  content: string | null
  consentWording: string
  canPublish: boolean
  warnings: { code: string; message: string }[]
  draftRevision?: number
  currentPublishedVersionId?: string | null
  snapshotHash?: string | null
  publishToken?: string
}

export type PublishLegalDocumentRequest = { publishToken: string } | {
  expectedDraftRevision: number
  expectedPublishedVersionId: string | null
  expectedSnapshotHash: string
  publicationKey: string
  requiresReacceptance: boolean
}

export type LegalVersion = {
  id: string
  versionNumber: number
  title: string
  publishedAt: string
  publishedBy: { fullName: string } | null
  requiresReacceptance: boolean
  isCurrent: boolean
}

export type LegalDocumentImage = { publicUrl: string; mobilePublicUrl?: string | null; altText?: string | null }

export type LegalVersionDetail = LegalVersion & Pick<LegalDraft, "content" | "consentWording"> & {
  images?: LegalDocumentImage[]
}

export type LegalPagination = {
  page: number
  limit: number
  totalItems: number
  totalPages: number
  hasNextPage: boolean
  hasPreviousPage: boolean
}

export type LegalVersionListResponse = {
  versions: LegalVersion[]
  pagination: LegalPagination
}

export type PublicLegalDocument = Pick<LegalVersionDetail, "versionNumber" | "publishedAt" | "requiresReacceptance" | "content" | "consentWording" | "images"> & {
  pageName: string
}
