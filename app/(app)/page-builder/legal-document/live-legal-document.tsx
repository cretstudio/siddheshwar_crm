"use client"

import { ExternalLink } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useApi } from "@/hooks/use-api"
import { API_ROUTES } from "@/lib/api-routes"
import { formatDisplayDateTime } from "@/lib/date"
import { isLegalDocumentType, type LegalDocumentSummary, type PublicLegalDocument } from "@/lib/legal-documents"
import { LegalHtml, LegalLoading, LegalReadError } from "./legal-document-ui"

function getWebsiteUrl(type: string) {
  const origin = process.env.NEXT_PUBLIC_STOREFRONT_URL
  if (!origin || !isLegalDocumentType(type)) return
  try {
    const url = new URL(type === "PRIVACY_POLICY" ? "/privacy-policy" : "/terms", origin)
    if (url.protocol === "https:" || url.protocol === "http:") return url.href
  } catch {
    return
  }
}

export function LiveLegalDocument({ record, onClose }: { record: LegalDocumentSummary; onClose: () => void }) {
  const { data, loading, error, refetch } = useApi<{ document: PublicLegalDocument }>(API_ROUTES.legalDocuments.publicById(record.id))
  const document = data?.document
  const websiteUrl = getWebsiteUrl(record.type)

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{document?.pageName || record.title}</DialogTitle>
          <DialogDescription>{document ? `Published version ${document.versionNumber}` : "Current published document"}</DialogDescription>
        </DialogHeader>
        {loading ? <LegalLoading /> : error || !document ? (
          <LegalReadError message={error || "This document is currently unavailable on the website."} onRetry={refetch} />
        ) : (
          <div className="min-w-0 space-y-5">
            <dl className="grid grid-cols-2 gap-4 rounded-lg border p-4 text-sm">
              <div><dt className="text-muted-foreground">Published Date</dt><dd>{formatDisplayDateTime(document.publishedAt)}</dd></div>
              <div><dt className="text-muted-foreground">Reacceptance Required</dt><dd>{document.requiresReacceptance ? "Yes" : "No"}</dd></div>
            </dl>
            <LegalHtml content={document.content} images={document.images} />
            <div className="space-y-1 border-t pt-4">
              <h3 className="text-sm font-medium">Consent Wording</h3>
              <p className="whitespace-pre-wrap break-words text-sm">{document.consentWording}</p>
            </div>
            {websiteUrl && (
              <DialogFooter>
                <Button asChild variant="outline">
                  <a href={websiteUrl} target="_blank" rel="noopener noreferrer"><ExternalLink /> Open on Website</a>
                </Button>
              </DialogFooter>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
