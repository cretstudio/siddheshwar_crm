"use client"

import { useState } from "react"
import { Eye } from "lucide-react"
import { TablePagination } from "@/components/table-pagination"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useApi } from "@/hooks/use-api"
import { formatDisplayDateTime } from "@/lib/date"
import type { LegalVersion, LegalVersionDetail, LegalVersionListResponse } from "@/lib/legal-documents"
import { LegalHtml, LegalLoading, LegalReadError } from "./legal-document-ui"

const pageSize = 10

function VersionStatus({ current }: { current: boolean }) {
  return <Badge variant={current ? "default" : "secondary"}>{current ? "Current" : "Previous"}</Badge>
}

function VersionDetails({ endpoint, selected }: { endpoint: string; selected: LegalVersion }) {
  const { data, loading, error, refetch } = useApi<{ version: LegalVersionDetail }>(
    `${endpoint}/versions/${encodeURIComponent(selected.id)}`,
  )
  const version = data?.version

  return (
    <DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{version?.title ?? selected.title}</DialogTitle>
        <DialogDescription>Published version {selected.versionNumber}</DialogDescription>
      </DialogHeader>
      {loading ? <LegalLoading /> : error || !version ? (
        <LegalReadError message={error || "This version is unavailable."} onRetry={refetch} />
      ) : (
        <div className="min-w-0 space-y-5">
          <dl className="grid grid-cols-2 gap-4 rounded-lg border p-4 text-sm sm:grid-cols-4">
            <div><dt className="text-muted-foreground">Published Date</dt><dd>{formatDisplayDateTime(version.publishedAt)}</dd></div>
            <div><dt className="text-muted-foreground">Published By</dt><dd>{version.publishedBy?.fullName || "—"}</dd></div>
            <div><dt className="text-muted-foreground">Reacceptance Required</dt><dd>{version.requiresReacceptance ? "Yes" : "No"}</dd></div>
            <div><dt className="text-muted-foreground">Status</dt><dd><VersionStatus current={version.isCurrent} /></dd></div>
          </dl>
          <LegalHtml content={version.content} images={version.images} />
          <div className="space-y-1 border-t pt-4">
            <h3 className="text-sm font-medium">Consent Wording</h3>
            <p className="whitespace-pre-wrap break-words text-sm">{version.consentWording}</p>
          </div>
        </div>
      )}
    </DialogContent>
  )
}

function VersionTable({ endpoint, page, onPageChange, onView }: {
  endpoint: string
  page: number
  onPageChange: (page: number) => void
  onView: (version: LegalVersion) => void
}) {
  const { data, loading, error, refetch } = useApi<LegalVersionListResponse>(`${endpoint}/versions?page=${page}&limit=${pageSize}`)
  const versions = data?.versions ?? []

  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Version</TableHead>
            <TableHead>Published Date</TableHead>
            <TableHead>Published By</TableHead>
            <TableHead>Reacceptance Required</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading || error || !versions.length ? (
            <TableRow>
              <TableCell colSpan={6} className="py-8 text-center">
                {loading ? <LegalLoading /> : error ? <LegalReadError message={error} onRetry={refetch} /> : page === 1 ? (
                  <div className="space-y-1">
                    <p className="font-medium">No published versions yet.</p>
                    <p className="text-muted-foreground">Version history will appear here once this document is published.</p>
                  </div>
                ) : "No published versions on this page."}
              </TableCell>
            </TableRow>
          ) : versions.map((version) => (
            <TableRow key={version.id}>
              <TableCell className="font-medium">Version {version.versionNumber}</TableCell>
              <TableCell className="whitespace-nowrap">{formatDisplayDateTime(version.publishedAt)}</TableCell>
              <TableCell>{version.publishedBy?.fullName || "—"}</TableCell>
              <TableCell>{version.requiresReacceptance ? "Yes" : "No"}</TableCell>
              <TableCell><VersionStatus current={version.isCurrent} /></TableCell>
              <TableCell className="text-right">
                <Button type="button" variant="outline" size="sm" onClick={() => onView(version)} aria-label={`View version ${version.versionNumber}`}>
                  <Eye /> View
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {data && !error && (page > 1 || data.pagination.totalItems > pageSize) && (
        <TablePagination
          page={page}
          totalItems={data.pagination.totalItems}
          pageSize={pageSize}
          onPageChange={onPageChange}
          itemLabel="versions"
        />
      )}
    </div>
  )
}

export function LegalDocumentHistory({ endpoint }: { endpoint: string }) {
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<LegalVersion | null>(null)

  return (
    <>
      <VersionTable key={page} endpoint={endpoint} page={page} onPageChange={setPage} onView={setSelected} />
      <Dialog open={selected !== null} onOpenChange={(open) => { if (!open) setSelected(null) }}>
        {selected && <VersionDetails key={selected.id} endpoint={endpoint} selected={selected} />}
      </Dialog>
    </>
  )
}
