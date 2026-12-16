"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { Eye, FileText, Pencil } from "lucide-react"
import { TablePagination } from "@/components/table-pagination"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { useSession } from "@/hooks/use-auth"
import { formatDisplayDateTime12Hour } from "@/lib/date"
import { legalDocumentRoute, type LegalDocumentSummary } from "@/lib/legal-documents"
import { canEditLegalDocuments } from "@/lib/navigation"
import { isSuperAdminUser } from "@/lib/store/auth-slice"
import { AddLegalDocument } from "./add-legal-document"
import { getLegalDocuments, legalDocumentPageSize, legalRequestMessage } from "./legal-document-api"
import { LegalLoading, LegalReadError, PublicationStatus } from "./legal-document-ui"
import { LiveLegalDocument } from "./live-legal-document"

type DocumentList = Awaited<ReturnType<typeof getLegalDocuments>>

function AuditCell({ date, admin }: { date: string; admin: LegalDocumentSummary["createdBy"] }) {
  return (
    <TableCell className="whitespace-nowrap">
      <div>{formatDisplayDateTime12Hour(date)}</div>
      <div className="text-xs text-muted-foreground">{admin?.fullName || "—"}</div>
    </TableCell>
  )
}

export default function LegalDocumentsPage() {
  const router = useRouter()
  const { data: session } = useSession()
  const canEdit = canEditLegalDocuments(session?.user)
  const [list, setList] = useState<DocumentList | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<LegalDocumentSummary | null>(null)

  function retry() {
    setLoading(true)
    setError(null)
    setAttempt((value) => value + 1)
  }

  useEffect(() => {
    let current = true
    void getLegalDocuments(page)
      .then((result) => { if (current) setList(result) })
      .catch((error) => { if (current) setError(legalRequestMessage(error)) })
      .finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [attempt, page])

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Legal Documents</h1>
          <p className="text-muted-foreground">Manage and publish legal policies displayed on the website.</p>
        </div>
        {isSuperAdminUser(session?.user) && (
          <AddLegalDocument onCreated={(id) => router.push(`${legalDocumentRoute}/${encodeURIComponent(id)}`)} />
        )}
      </header>
      <div className="overflow-hidden rounded-lg border bg-card">
        <TooltipProvider>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Document Name</TableHead>
                <TableHead>Slug</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Last Updated</TableHead>
                <TableHead>Active</TableHead>
                <TableHead>Publication Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading || error || !list?.documents.length ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center">
                    {loading ? <LegalLoading /> : error ? (
                      <LegalReadError message={error} onRetry={retry} />
                    ) : "No legal documents found."}
                  </TableCell>
                </TableRow>
              ) : list?.documents.map((document) => {
                const title = document.title
                const href = `${legalDocumentRoute}/${encodeURIComponent(document.id)}`
                return (
                  <TableRow key={document.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        <FileText aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                        {canEdit ? title : <Link className="hover:underline" href={href}>{title}</Link>}
                      </div>
                    </TableCell>
                    <TableCell>{document.slug}</TableCell>
                    <AuditCell date={document.createdAt} admin={document.createdBy} />
                    <AuditCell date={document.updatedAt} admin={document.updatedBy} />
                    <TableCell>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="inline-flex" tabIndex={0}>
                            <Switch checked={document.isActive} disabled aria-label={`Active status for ${title}`} />
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>Active status is controlled by publication.</TooltipContent>
                      </Tooltip>
                    </TableCell>
                    <TableCell><PublicationStatus isPublic={document.isPublic} /></TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        {canEdit && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button asChild variant="ghost" size="icon">
                                <Link href={href} aria-label={`Edit ${title}`}><Pencil /></Link>
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Edit</TooltipContent>
                          </Tooltip>
                        )}
                        {document.isPublic && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button type="button" variant="ghost" size="icon" onClick={() => setSelected(document)} aria-label={`View published document for ${title}`}>
                                <Eye />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>View Published Document</TooltipContent>
                          </Tooltip>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </TooltipProvider>
        {!loading && !error && list && (list.pagination.hasNextPage || list.pagination.hasPreviousPage) && (
          <TablePagination
            page={list.pagination.page}
            totalItems={list.pagination.totalItems}
            pageSize={legalDocumentPageSize}
            itemLabel="documents"
            onPageChange={(nextPage) => {
              setLoading(true)
              setError(null)
              setPage(nextPage)
            }}
          />
        )}
      </div>
      {selected && <LiveLegalDocument key={selected.id} record={selected} onClose={() => setSelected(null)} />}
    </div>
  )
}
