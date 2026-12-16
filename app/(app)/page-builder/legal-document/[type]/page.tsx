import { notFound } from "next/navigation"
import { isLegalDocumentId } from "@/lib/legal-documents"
import { LegalDocumentEditor } from "../legal-document-editor"

export default async function LegalDocumentEditorPage({ params }: { params: Promise<{ type: string }> }) {
  const { type: documentId } = await params
  if (!isLegalDocumentId(documentId)) notFound()

  return <LegalDocumentEditor key={documentId} documentId={documentId} />
}
