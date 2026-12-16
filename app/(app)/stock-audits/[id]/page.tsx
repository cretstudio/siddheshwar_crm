"use client"

import { useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, Download, Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { TablePagination } from "@/components/table-pagination"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useApi } from "@/hooks/use-api"
import { useToast } from "@/hooks/use-toast"
import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { formatDisplayDate } from "@/lib/date"
import { ApiStockAudit, normalizeApiAudit } from "../audit-data"

const formatDate = (value: string | null) => formatDisplayDate(value, "-")

const getAttachmentFilename = (contentDisposition: string | null) => {
  if (!contentDisposition) return null
  const encodedFilename = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1]
  if (encodedFilename) {
    try {
      return decodeURIComponent(encodedFilename)
    } catch {
      return encodedFilename
    }
  }
  return contentDisposition.match(/filename="?([^";]+)"?/i)?.[1] || null
}

interface PaginatedReportResponse<T> {
  message?: string
  data?: T[]
  total?: number
  pages?: number
  currentPage?: number
  itemPerPage?: number
}

interface DifferenceUnit {
  productId: string
  productName?: string | null
  expectedQuantity?: number
  foundQuantity?: number
  difference?: number
  status?: "MISSING" | "EXCESS"
}

interface MatchedUnit {
  productName?: string | null
  scannedQuantity?: number
  totalProductVariantOverallQuantity?: number
  matchedQuantity?: number
  status?: "MISSING" | "MATCHED" | "EXCESS"
}

const reportPageSize = 50

export default function StockAuditDetailsPage() {
  const params = useParams<{ id: string }>()
  const auditId = encodeURIComponent(params.id)
  const { toast } = useToast()
  const [differencePage, setDifferencePage] = useState(1)
  const [matchedPage, setMatchedPage] = useState(1)
  const [isDownloadingMissedItems, setIsDownloadingMissedItems] = useState(false)
  const { data, loading: isLoading, error } = useApi<{ message?: string; data?: ApiStockAudit }>(`${API_ROUTES.stockAudits.base}/${auditId}`)
  const { data: differenceResponse, loading: differenceLoading, error: differenceError } = useApi<PaginatedReportResponse<DifferenceUnit>>(
    `${API_ROUTES.stockAudits.base}/${auditId}/difference-units?page=${differencePage}&itemPerPage=${reportPageSize}`,
  )
  const { data: matchedResponse, loading: matchedLoading, error: matchedError } = useApi<PaginatedReportResponse<MatchedUnit>>(
    `${API_ROUTES.stockAudits.base}/${auditId}/matched-units?page=${matchedPage}&itemPerPage=${reportPageSize}`,
  )
  const audit = data?.data ? normalizeApiAudit(data.data) : null

  if (isLoading) {
    return (
      <div className="flex min-h-[420px] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  if (!audit) {
    return (
      <Card className="mx-auto max-w-md text-center">
        <CardContent className="pt-6">
          <p className="font-medium">{error || "Audit not found."}</p>
          <Button asChild className="mt-4">
            <Link href="/stock-audits">Back to Stock Audits</Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

  const totalProducts = audit.totalProductCount || audit.totalItems || audit.items.length
  const totalUnits = audit.items.reduce((sum, item) => sum + item.systemStock, 0)
  const scannedUnits = Number(data?.data?.totalScannedQuantity ?? 0)
  const varianceUnits = audit.items.reduce((sum, item) => sum + Math.abs(item.difference), 0)
  const differenceItems = differenceResponse?.data || []
  const matchedItems = matchedResponse?.data || []
  const selectedCategory = audit.subCategoryNames?.length
    ? audit.subCategoryNames.join(", ")
    : audit.categoryNames?.length
      ? audit.categoryNames.join(", ")
      : audit.scope === "ALL"
        ? "All categories"
        : "-"

  const downloadMissingReport = async () => {
    setIsDownloadingMissedItems(true)
    try {
      const response = await apiFetch(`${API_ROUTES.stockAudits.base}/${auditId}/missing-report`, {
        headers: { Accept: "application/pdf" },
      })
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData?.message || "Unable to download the missing-items report.")
      }

      const blob = await response.blob()
      const filename = getAttachmentFilename(response.headers.get("content-disposition")) || `${(audit.auditCode || audit.auditName || "stock-audit").replace(/[^a-zA-Z0-9_-]+/g, "-")}-missing-report.pdf`
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
      toast({ title: "Report downloaded", description: "The missing stock audit report is ready." })
    } catch (downloadError) {
      toast({
        title: "Unable to download report",
        description: downloadError instanceof Error ? downloadError.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setIsDownloadingMissedItems(false)
    }
  }

  return (
    <div className="space-y-7">
      <Button asChild variant="ghost" size="sm" className="-ml-3">
        <Link href="/stock-audits">
          <ArrowLeft className="h-4 w-4" />
          Back to Stock Audits
        </Link>
      </Button>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-6">
        <h1 className="text-4xl font-bold tracking-tight">Stock Audit Report</h1>
      </div>

      <ReportSection title="1. Audit Setup">
        <Card className="rounded-lg border-slate-200 shadow-sm">
          <CardContent className="grid gap-0 p-0 sm:grid-cols-2">
            <SetupItem label="Name" value={audit.auditName} />
            <SetupItem label="Date" value={formatDate(audit.auditDate || audit.createdAt)} />
            <SetupItem label="Selected Category" value={selectedCategory} wide />
            <SetupItem label="Remark" value={audit.remarks || "-"} wide />
          </CardContent>
        </Card>
      </ReportSection>

      <ReportSection title="2. Audit Summary">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard label="Total Products" value={totalProducts} />
          <SummaryCard label="Total Units" value={totalUnits} />
          <SummaryCard label="Scanned Units" value={scannedUnits} />
          <SummaryCard label="Difference Units" value={varianceUnits} tone="danger" />
        </div>
      </ReportSection>

      <ReportSection
        title="3. Difference Units"
        action={(
          <Button type="button" variant="outline" onClick={downloadMissingReport} disabled={isDownloadingMissedItems}>
            {isDownloadingMissedItems ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Download Missing Items Report
          </Button>
        )}
      >
        {differenceLoading ? (
          <ReportLoading />
        ) : differenceError ? (
          <ReportError message={differenceError} />
        ) : differenceItems.length ? (
          <Card className="overflow-hidden rounded-lg border-slate-200 shadow-sm">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead className="text-center">Expected Qty</TableHead>
                  <TableHead className="text-center">Found Qty</TableHead>
                  <TableHead className="text-center">Difference</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {differenceItems.map((item) => {
                  const isExcess = item.status === "EXCESS" || (item.status !== "MISSING" && Number(item.foundQuantity || 0) > Number(item.expectedQuantity || 0))
                  return (
                    <TableRow key={item.productId}>
                      <TableCell className="font-medium">{item.productName || "-"}</TableCell>
                      <TableCell className="text-center">{Number(item.expectedQuantity || 0)}</TableCell>
                      <TableCell className="text-center">{Number(item.foundQuantity || 0)}</TableCell>
                      <TableCell className={isExcess ? "text-center font-medium text-orange-600" : "text-center font-medium text-red-600"}>
                        {isExcess ? `+${Math.abs(Number(item.difference || 0))}` : `-${Math.abs(Number(item.difference || 0))}`}
                      </TableCell>
                      <TableCell className="text-center">
                        <span className={isExcess ? "inline-flex rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-xs font-medium text-orange-700" : "inline-flex rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700"}>
                          {isExcess ? "Excess" : "Missing"}
                        </span>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
            <TablePagination page={differencePage} totalItems={Number(differenceResponse?.total || 0)} pageSize={reportPageSize} onPageChange={setDifferencePage} itemLabel="difference units" />
          </Card>
        ) : (
          <Card className="rounded-lg border-emerald-200 bg-emerald-50 shadow-sm">
            <CardContent className="p-4 text-sm font-medium text-emerald-700">
              All audited units match expected stock. No difference found.
            </CardContent>
          </Card>
        )}
      </ReportSection>

      <ReportSection title="4. Matched Units">
        {matchedLoading ? <ReportLoading /> : matchedError ? <ReportError message={matchedError} /> : <Card className="overflow-hidden rounded-lg border-slate-200 shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead className="text-center">Expected Qty</TableHead>
                <TableHead className="text-center">Scanned Qty</TableHead>
                <TableHead className="text-center">Matched Qty</TableHead>
                <TableHead className="text-center">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {matchedItems.length ? matchedItems.map((item, index) => (
                <TableRow key={`${item.productName || "matched"}-${index}`}>
                  <TableCell className="font-medium">{item.productName || "-"}</TableCell>
                  <TableCell className="text-center">{Number(item.totalProductVariantOverallQuantity || 0)}</TableCell>
                  <TableCell className="text-center">{Number(item.scannedQuantity || 0)}</TableCell>
                  <TableCell className="text-center font-medium text-emerald-600">{Number(item.matchedQuantity || 0)}</TableCell>
                  <TableCell className="text-center">
                    <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${reportStatusClassName(item.status)}`}>
                      {reportStatusLabel(item.status)}
                    </span>
                  </TableCell>
                </TableRow>
              )) : (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">No matched units found.</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          <TablePagination page={matchedPage} totalItems={Number(matchedResponse?.total || 0)} pageSize={reportPageSize} onPageChange={setMatchedPage} itemLabel="matched units" />
        </Card>
        }
      </ReportSection>
    </div>
  )
}

function ReportLoading() {
  return <Card className="rounded-lg border-slate-200 shadow-sm"><CardContent className="flex min-h-36 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></CardContent></Card>
}

function ReportError({ message }: { message: string }) {
  return <Card className="rounded-lg border-destructive/30 shadow-sm"><CardContent className="p-5 text-sm text-destructive">{message}</CardContent></Card>
}

function reportStatusLabel(status?: MatchedUnit["status"]) {
  if (status === "EXCESS") return "Excess"
  if (status === "MISSING") return "Missing"
  return "Matched"
}

function reportStatusClassName(status?: MatchedUnit["status"]) {
  if (status === "EXCESS") return "border-orange-200 bg-orange-50 text-orange-700"
  if (status === "MISSING") return "border-red-200 bg-red-50 text-red-700"
  return "border-emerald-200 bg-emerald-50 text-emerald-700"
}

function ReportSection({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

function SetupItem({ label, value, wide = false }: { label: string; value: string | number; wide?: boolean }) {
  return (
    <div className={wide ? "border-t p-5 sm:col-span-2" : "border-b p-5 sm:border-b-0 sm:first:border-r"}>
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <p className="mt-2 text-base font-medium text-foreground">{value}</p>
    </div>
  )
}

function SummaryCard({ label, value, tone = "default" }: { label: string; value: number; tone?: "default" | "danger" }) {
  return (
    <Card className="rounded-lg border-slate-200 shadow-sm">
      <CardContent className="flex min-h-28 flex-col items-center justify-center p-4 text-center">
        <p className="text-sm font-medium text-foreground">{label}</p>
        <p className={tone === "danger" ? "mt-3 text-3xl font-bold text-red-600" : "mt-3 text-3xl font-bold text-foreground"}>
          {value}
        </p>
      </CardContent>
    </Card>
  )
}
