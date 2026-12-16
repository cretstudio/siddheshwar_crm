"use client"

import Link from "next/link"
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { ArrowLeft, Loader2 } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { prepareRichTextHtml, RichTextEditor } from "@/components/ui/rich-text-editor"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useApi } from "@/hooks/use-api"
import { useSession } from "@/hooks/use-auth"
import { useToast } from "@/hooks/use-toast"
import { API_ROUTES } from "@/lib/api-routes"
import { formatDisplayDateTime } from "@/lib/date"
import { canEditLegalDocuments } from "@/lib/navigation"
import { isSuperAdminUser } from "@/lib/store/auth-slice"
import {
  changedLegalDraftFields, getDefaultLegalConsentWording, getLegalDraft, legalDocumentRoute,
  type LegalDocument, type LegalDraft, type LegalPreview, type LegalVersionDetail, type UpdateLegalDocumentDraftRequest,
} from "@/lib/legal-documents"
import { LegalRequestError, legalRequest, legalRequestMessage, previewLegalDocument } from "./legal-document-api"
import { LegalDocumentHistory } from "./legal-document-history"
import { cleanLegalPublicationHtml } from "./legal-publication-html"
import { LegalHtml, LegalLoading, LegalReadError, PublicationStatus } from "./legal-document-ui"
import { LegalPublishDialog } from "./legal-publish-dialog"

type DocumentResponse = { document: LegalDocument }
type DraftErrors = Partial<Record<keyof LegalDraft, string>>

function useUnsavedDraftProtection(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return

    const message = "You have unsaved changes. Leave this page and discard them?"
    const editorUrl = new URL(window.location.href)
    const editorState = window.history.state
    const warnOnUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ""
    }
    const warnOnLink = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return
      const destination = new URL(link.href)
      if (destination.origin !== editorUrl.origin || destination.pathname === editorUrl.pathname) return
      if (!window.confirm(message)) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    const warnOnHistoryNavigation = (event: PopStateEvent) => {
      if (window.location.pathname === editorUrl.pathname || window.confirm(message)) return
      event.stopImmediatePropagation()
      window.history.pushState(editorState, "", editorUrl.href)
    }

    window.addEventListener("beforeunload", warnOnUnload)
    window.addEventListener("popstate", warnOnHistoryNavigation, true)
    document.addEventListener("click", warnOnLink, true)
    return () => {
      window.removeEventListener("beforeunload", warnOnUnload)
      window.removeEventListener("popstate", warnOnHistoryNavigation, true)
      document.removeEventListener("click", warnOnLink, true)
    }
  }, [dirty])
}

function validateDraft(fields: Partial<LegalDraft>, forPublication: boolean) {
  const errors: DraftErrors = {}
  if (fields.title !== undefined && !fields.title.trim()) errors.title = "Enter a document title."
  if (fields.content !== undefined) {
    const hasText = !forPublication || new DOMParser().parseFromString(fields.content, "text/html")
      .body.textContent?.replace(/[\s\p{Cf}]/gu, "")
    if (!fields.content.trim() || !hasText) {
      errors.content = "Enter the document content."
    }
  }
  return errors
}

export function LegalDocumentEditor({ documentId }: { documentId: string }) {
  const endpoint = API_ROUTES.legalDocuments.byId(documentId)
  const { data, loading, error, refetch } = useApi<DocumentResponse>(endpoint)

  if (!loading && !error && data?.document) {
    return <DraftEditor endpoint={endpoint} initialDocument={data.document} />
  }

  return (
    <div className="space-y-6">
      <EditorHeader title="Legal Document" />
      {loading ? <LegalLoading /> : <LegalReadError message={error || "This legal document is unavailable."} onRetry={refetch} />}
    </div>
  )
}

function EditorHeader({ title, document, actions }: { title: string; document?: LegalDocument; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex min-w-0 items-start gap-3">
        <Button asChild size="icon" variant="outline">
          <Link href={legalDocumentRoute} aria-label="Back to Legal Documents"><ArrowLeft /></Link>
        </Button>
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="break-words text-3xl font-bold">{title}</h1>
            {document && <PublicationStatus isPublic={document.isPublic} />}
          </div>
          {document && <p className="text-sm text-muted-foreground">Last saved {formatDisplayDateTime(document.updatedAt)}</p>}
        </div>
      </div>
      {actions}
    </header>
  )
}

function DraftEditor({ endpoint, initialDocument }: { endpoint: string; initialDocument: LegalDocument }) {
  const { data: session } = useSession()
  const { toast } = useToast()
  const user = session?.user
  const superAdmin = isSuperAdminUser(user)
  const canEdit = canEditLegalDocuments(user)
  const canPublish = superAdmin && user?.status?.trim().toUpperCase() === "ACTIVE"
  const [document, setDocument] = useState(initialDocument)
  const [draft, setDraft] = useState(() => getLegalDraft(initialDocument))
  const [errors, setErrors] = useState<DraftErrors>({})
  const [conflict, setConflict] = useState(false)
  const [busy, setBusy] = useState<"save" | "preview" | "reload" | null>(null)
  const inFlight = useRef(false)
  const [publicationPreview, setPublicationPreview] = useState<LegalPreview | null>(null)
  const [tab, setTab] = useState("editor")
  const [historyRefresh, setHistoryRefresh] = useState(0)
  const [refreshError, setRefreshError] = useState(false)

  // The shared editor normalizes saved HTML on load. That alone is not a draft edit.
  const savedEditorContent = useMemo(() => prepareRichTextHtml(document.draftContent), [document.draftContent])
  const changes = changedLegalDraftFields(getLegalDraft(document), draft)
  const dirty = Object.keys(changes).length > 0
  useUnsavedDraftProtection(dirty)

  function updateField(field: keyof LegalDraft, value: string) {
    if (inFlight.current || !canEdit) return
    setDraft((current) => ({ ...current, [field]: value }))
    setErrors((current) => current[field] ? { ...current, [field]: undefined } : current)
  }

  function updateContent(value: string) {
    const content = value === savedEditorContent ? document.draftContent : value
    if (content !== draft.content) updateField("content", content)
  }

  function applyDocument(next: LegalDocument, edits?: Partial<LegalDraft>) {
    setDocument(next)
    setDraft({ ...getLegalDraft(next), ...edits })
    setErrors({})
    setConflict(false)
  }

  async function refreshPublishedState() {
    try {
      const { document: next } = await legalRequest<DocumentResponse>(endpoint)
      applyDocument(next)
      setRefreshError(false)
      return next
    } finally {
      setHistoryRefresh((value) => value + 1)
    }
  }

  async function run(action: NonNullable<typeof busy>, work: () => Promise<void>) {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(action)
    try {
      await work()
    } catch (error) {
      toast({ title: "Unable to update the legal document", description: legalRequestMessage(error), variant: "destructive" })
    } finally {
      inFlight.current = false
      setBusy(null)
    }
  }

  function saveDraft(openPreview: boolean) {
    if (!canEdit || conflict || refreshError || (openPreview && !canPublish) || (!openPreview && !dirty)) return
    setTab("editor")
    const validation = validateDraft(openPreview ? draft : changes, openPreview)
    setErrors(validation)
    if (Object.keys(validation).length) return

    void run(openPreview ? "preview" : "save", async () => {
      let savedDocument = document
      const consentWording = openPreview
        ? getDefaultLegalConsentWording(document.slug, document.draftConsentWording)
        : undefined
      if (dirty || consentWording) {
        const payload: UpdateLegalDocumentDraftRequest = {
          ...changes,
          ...(consentWording ? { consentWording } : {}),
          expectedDraftRevision: document.draftRevision,
        }
        try {
          const { document: next } = await legalRequest<DocumentResponse>(`${endpoint}/draft`, {
            method: "PATCH",
            body: JSON.stringify(payload),
          })
          savedDocument = next
          applyDocument(next)
          toast({ title: "Draft saved successfully." })
        } catch (error) {
          if (!(error instanceof LegalRequestError) || error.status !== 409) throw error
          setConflict(true)
          return
        }
      }
      if (openPreview) setPublicationPreview(await previewLegalDocument(endpoint, savedDocument.slug))
    })
  }

  function reloadDraft(discard: boolean) {
    if (discard && !window.confirm("Discard your unsaved edits and load the latest saved draft?")) return
    void run("reload", async () => {
      const { document: next } = await legalRequest<DocumentResponse>(endpoint)
      applyDocument(next, discard ? undefined : changes)
      toast({
        title: "Latest draft loaded",
        description: discard ? undefined : "Your unsaved edits were kept. Review them before saving again.",
      })
    })
  }

  function refreshAfterPublishing() {
    void run("reload", async () => {
      try {
        await refreshPublishedState()
      } catch {
        setRefreshError(true)
      }
    })
  }

  function handlePublished(version: LegalVersionDetail) {
    setPublicationPreview(null)
    setDocument((current) => ({ ...current, isPublic: true }))
    toast({ title: `${version.title} version ${version.versionNumber} published successfully.` })
    refreshAfterPublishing()
  }

  return (
    <div className="space-y-6">
      <EditorHeader
        title={document.title}
        document={document}
        actions={canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            {dirty && <p role="status" className="text-sm text-muted-foreground">Unsaved changes</p>}
            <Button type="button" variant="outline" disabled={busy !== null || conflict || refreshError || !dirty} onClick={() => saveDraft(false)}>
              {busy === "save" && <Loader2 className="animate-spin" />} Save Draft
            </Button>
            {canPublish && (
              <Button type="button" disabled={busy !== null || conflict || refreshError} onClick={() => saveDraft(true)}>
                {busy === "preview" && <Loader2 className="animate-spin" />} Preview &amp; Publish
              </Button>
            )}
          </div>
        )}
      />
      {refreshError && (
        <Alert>
          <AlertTitle>Unable to refresh the published document details</AlertTitle>
          <AlertDescription className="mt-3">
            <Button type="button" size="sm" variant="outline" disabled={busy !== null} onClick={refreshAfterPublishing}>Retry</Button>
          </AlertDescription>
        </Alert>
      )}
      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList aria-label="Legal document sections">
          <TabsTrigger value="editor">Editor</TabsTrigger>
          <TabsTrigger value="versions">Version History</TabsTrigger>
        </TabsList>
        <TabsContent value="editor" forceMount className="space-y-5 data-[state=inactive]:hidden">
          {conflict && (
            <Alert>
              <AlertTitle>This draft was modified elsewhere</AlertTitle>
              <AlertDescription className="space-y-3">
                <p>Reload to keep your edited fields and update the others from the latest saved draft.</p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => reloadDraft(false)}>
                    {busy === "reload" && <Loader2 className="animate-spin" />} Reload and Keep Edits
                  </Button>
                  <Button type="button" variant="ghost" size="sm" disabled={busy !== null} onClick={() => reloadDraft(true)}>
                    Discard Edits and Reload
                  </Button>
                </div>
              </AlertDescription>
            </Alert>
          )}
          <div className="space-y-5 rounded-lg border bg-card p-4 sm:p-6" aria-busy={busy !== null}>
            <div className="space-y-2">
              <Label htmlFor="legal-document-title">Document Title</Label>
              <Input id="legal-document-title" maxLength={191} value={draft.title} readOnly={!canEdit || refreshError} disabled={busy !== null}
                aria-required aria-invalid={Boolean(errors.title)} aria-describedby={errors.title ? "legal-title-error" : undefined}
                onChange={(event) => updateField("title", event.target.value)} />
              {errors.title && <p id="legal-title-error" role="alert" className="text-sm text-destructive">{errors.title}</p>}
            </div>
            <div className="grid gap-2">
              <Label id="legal-content-label">Document Content</Label>
              {canEdit && !refreshError ? (
                <div inert={busy !== null}>
                  <RichTextEditor
                    value={draft.content}
                    onChange={updateContent}
                    editorClassName="min-h-80"
                    aria-label="Document Content"
                    aria-required
                    aria-invalid={Boolean(errors.content)}
                    aria-describedby={errors.content ? "legal-content-error" : undefined}
                  />
                </div>
              ) : <div className="min-h-24 rounded-lg border px-4 py-2"><LegalHtml content={draft.content} /></div>}
              {errors.content && <p id="legal-content-error" role="alert" className="text-sm text-destructive">{errors.content}</p>}
            </div>
          </div>
        </TabsContent>
        <TabsContent value="versions" forceMount className="data-[state=inactive]:hidden">
          <LegalDocumentHistory key={historyRefresh} endpoint={endpoint} />
        </TabsContent>
      </Tabs>
      {canPublish && publicationPreview && (
        <LegalPublishDialog
          endpoint={endpoint}
          initialPreview={publicationPreview}
          onClose={() => setPublicationPreview(null)}
          onPublished={handlePublished}
          onRefreshPreview={async () => {
            const refreshed = await refreshPublishedState()
            return previewLegalDocument(endpoint, refreshed.slug)
          }}
          onCleanContent={() => {
            updateField("content", cleanLegalPublicationHtml(draft.content))
            setPublicationPreview(null)
          }}
        />
      )}
    </div>
  )
}
