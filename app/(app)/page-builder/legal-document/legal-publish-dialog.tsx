"use client"

import { useRef, useState } from "react"
import { Loader2 } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { LegalPreview, LegalVersionDetail } from "@/lib/legal-documents"
import {
  approveLegalPublication, canConfirmLegalPublication, legalPublicationNeedsNewPreview,
  legalRequestMessage, publishLegalDocument,
} from "./legal-document-api"
import { LegalHtml } from "./legal-document-ui"

export function LegalPublishDialog({ endpoint, initialPreview, onClose, onPublished, onRefreshPreview, onCleanContent }: {
  endpoint: string
  initialPreview: LegalPreview
  onClose: () => void
  onPublished: (version: LegalVersionDetail) => void
  onRefreshPreview: () => Promise<LegalPreview>
  onCleanContent: () => void
}) {
  const [preview, setPreview] = useState<LegalPreview | null>(initialPreview)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)
  const approvedBody = useRef<string | null>(null)
  const canConfirm = preview !== null && canConfirmLegalPublication(preview)
  const unsupportedContent = preview?.warnings.some(({ code }) =>
    code === "LEGAL_HTML_UNSAFE" || code === "LEGAL_ASSETS_UNSUPPORTED",
  )

  function clearPreview() {
    approvedBody.current = null
    setPreview(null)
  }

  async function run(action: () => Promise<void>) {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (error) {
      setError(legalRequestMessage(error))
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  function requestPreview() {
    void run(async () => {
      setPreview(await onRefreshPreview())
    })
  }

  function publish() {
    if (!preview || !canConfirm) return
    void run(async () => {
      let published: Awaited<ReturnType<typeof publishLegalDocument>>
      try {
        approvedBody.current ??= approveLegalPublication(preview)
        published = await publishLegalDocument(endpoint, approvedBody.current)
      } catch (error) {
        if (!legalPublicationNeedsNewPreview(error)) throw error
        clearPreview()
        setError("The policy or its publication status changed. Review the new preview before confirming again.")
        setPreview(await onRefreshPreview())
        return
      }
      onPublished(published.version)
    })
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !inFlight.current) onClose() }}>
      <DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto" aria-busy={busy}>
        <DialogHeader>
          <DialogTitle>Publish Legal Document</DialogTitle>
          <DialogDescription>
            {preview
              ? "Review the policy before publishing it."
              : "Publishing will create a new version and update the legal document displayed on the website."}
          </DialogDescription>
        </DialogHeader>
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        {preview && (
          <div className="min-w-0 space-y-4">
            <div className="space-y-1">
              <h3 className="break-words text-xl font-semibold">{preview.title}</h3>
              <p className="text-sm text-muted-foreground">Publishing as Version {preview.nextVersionNumber}</p>
            </div>
            <div className="rounded-lg border p-4 text-sm">
              <span className="font-medium">Reacceptance Required</span>
              <p>{preview.requiresReacceptance ? "Yes" : "No"}</p>
            </div>
            {preview.warnings.length > 0 && (
              <Alert>
                <AlertDescription>
                  <ul className="list-disc space-y-1 pl-4">
                    {preview.warnings.map((warning, index) => <li key={`${warning.code}-${index}`}>{warning.message}</li>)}
                  </ul>
                </AlertDescription>
              </Alert>
            )}
            {unsupportedContent && (
              <Alert>
                <AlertDescription className="space-y-3">
                  <p>Colors, highlights, custom fonts, images, and unsupported links can block publication. Clean up the draft to keep the text, headings, lists, and other supported formatting. Then review it and open a new preview.</p>
                  <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onCleanContent}>
                    Remove unsupported formatting
                  </Button>
                </AlertDescription>
              </Alert>
            )}
            {!preview.canPublish && preview.warnings.length === 0 && (
              <Alert><AlertDescription>This draft cannot be published yet.</AlertDescription></Alert>
            )}
            {preview.canPublish && !canConfirm && (
              <Alert variant="destructive">
                <AlertDescription>The server returned an incomplete preview. Return to the editor and try again.</AlertDescription>
              </Alert>
            )}
            {preview.content && <LegalHtml content={preview.content} />}
            {preview.requiresReacceptance && (
              <div className="space-y-1 border-t pt-4">
                <h4 className="text-sm font-medium">Customer acknowledgment</h4>
                <p className="whitespace-pre-wrap break-words text-sm">{preview.consentWording || "—"}</p>
              </div>
            )}
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Back to Editor</Button>
          {preview ? (
            <Button type="button" disabled={busy || !canConfirm} onClick={publish}>
              {busy && <Loader2 className="animate-spin" />}
              {busy ? "Publishing…" : "Confirm & Publish"}
            </Button>
          ) : (
            <Button type="button" disabled={busy} onClick={requestPreview}>
              {busy && <Loader2 className="animate-spin" />}
              {busy ? "Loading…" : "Retry Preview"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
