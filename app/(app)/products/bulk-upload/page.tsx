"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  TriangleAlert,
  UploadCloud,
  X,
  XCircle,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { useToast } from "@/hooks/use-toast"
import { useProductImport } from "@/hooks/use-product-import"
import { downloadProductImportTemplate } from "@/lib/download-template"

const WORKBOOK_EXTENSIONS = /\.(xlsx|xls|xlsm)$/i
// Windows and Android often report a workbook as octet-stream or with no type,
// so the extension decides and the mime list is only a second signal.
const WORKBOOK_MIME_TYPES = [
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
  "application/octet-stream",
  "",
]

const isWorkbook = (file: File) =>
  WORKBOOK_EXTENSIONS.test(file.name) || WORKBOOK_MIME_TYPES.includes(file.type)

export default function BulkUploadPage() {
  const { toast } = useToast()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [dragging, setDragging] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const { phase, progress, result, error, run, reset } = useProductImport()

  const busy = phase === "reading" || phase === "starting" || phase === "uploading"
  // A closed tab mid upload would leave the server holding a half committed
  // session, so the browser gets its own leave warning too.
  useEffect(() => {
    if (!busy) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ""
    }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [busy])

  // The import owns the file only for the duration of a run. Clearing it when
  // the run finishes keeps a stale workbook from being uploaded twice by
  // accident, and resets the native picker for the next file.
  useEffect(() => {
    if (phase !== "finished") return
    setFile(null)
    if (fileInputRef.current) fileInputRef.current.value = ""
  }, [phase])

  // Measured against the queue this run is walking, which on a failed session
  // is only the rows init asked us to retry.
  const percent = useMemo(() => {
    if (!progress || !progress.queuedRows) return 0
    return Math.min(100, Math.round((progress.processedRows / progress.queuedRows) * 100))
  }, [progress])

  const handleDownload = useCallback(async () => {
    setDownloading(true)
    try {
      const fileName = await downloadProductImportTemplate()
      toast({ title: "Template downloaded", description: `Saved as ${fileName}` })
    } catch (cause) {
      toast({
        title: "Could not download the template",
        description: cause instanceof Error ? cause.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setDownloading(false)
    }
  }, [toast])

  const pickFile = (next: File | null) => {
    if (!next) return
    if (!isWorkbook(next)) {
      toast({
        title: "Unsupported file",
        description: "Select an Excel workbook (.xlsx) built from the template.",
        variant: "destructive",
      })
      return
    }
    setFile(next)
    reset()
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 pb-10">
      <div>
        <Button variant="ghost" size="sm" asChild className="-ml-3">
          <Link href="/products">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Products
          </Link>
        </Button>
        <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
          Bulk Upload
        </h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Download the template, fill it in, then upload the workbook.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Download className="h-4 w-4" />
            Step 1 · Download the template
          </CardTitle>
          <CardDescription>
            The template carries the exact column headers and sample row the
            importer expects. Add one product per row in the productImport
            sheet and save the workbook as .xlsx.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={() => void handleDownload()} disabled={downloading || busy}>
            {downloading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Download className="mr-2 h-4 w-4" />
            )}
            {downloading ? "Preparing template..." : "Download Template"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <UploadCloud className="h-4 w-4" />
            Step 2 · Upload the filled workbook
          </CardTitle>
          <CardDescription>
            Drop the completed Excel workbook here, or choose it from your
            computer. Rows are prepared and committed one at a time.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div
            onDragOver={(event) => {
              event.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault()
              setDragging(false)
              if (busy) return
              pickFile(event.dataTransfer.files?.[0] ?? null)
            }}
            className={`rounded-xl border-2 border-dashed p-8 text-center transition ${
              dragging
                ? "border-slate-900 bg-slate-50"
                : "border-slate-200 hover:border-slate-300"
            }`}
          >
            {file ? (
              <div className="flex items-center justify-center gap-3">
                <FileSpreadsheet className="h-5 w-5 shrink-0 text-emerald-600" />
                <div className="min-w-0 text-left">
                  <p className="truncate text-sm font-medium">{file.name}</p>
                  <p className="text-xs text-slate-500">
                    {(file.size / 1024).toFixed(1)} KB
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="shrink-0"
                  onClick={() => {
                    setFile(null)
                    reset()
                    if (fileInputRef.current) fileInputRef.current.value = ""
                  }}
                  disabled={busy}
                  aria-label="Remove selected file"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <>
                <UploadCloud className="mx-auto h-8 w-8 text-slate-400" />
                <p className="mt-3 text-sm font-medium">Drop an Excel file here</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={busy}
                >
                  Choose File
                </Button>
              </>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.xlsm,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              className="hidden"
              onChange={(event) => pickFile(event.target.files?.[0] ?? null)}
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>{error}</p>
            </div>
          )}

          <Button
            className="w-full"
            disabled={!file || busy}
            onClick={() => {
              if (file) void run(file)
            }}
          >
            {busy ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <UploadCloud className="mr-2 h-4 w-4" />
            )}
            {busy ? "Uploading products..." : "Start Import"}
          </Button>
        </CardContent>
      </Card>

      {result && !busy && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              {result.failedCount > 0 ? (
                <TriangleAlert className="h-4 w-4" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {result.alreadyComplete
                ? "Already uploaded"
                : result.retryingFailedOnly
                  ? "Failed rows retried"
                  : "Import finished"}
            </CardTitle>
            <CardDescription>
              {result.alreadyComplete
                ? "This file's items are already uploaded. Please select another file."
                : result.retryingFailedOnly
                  ? `Retried ${result.attemptedRows} failed row${result.attemptedRows === 1 ? "" : "s"}.`
                  : `${result.attemptedRows} of ${result.totalProducts} product${result.totalProducts === 1 ? "" : "s"} processed.`}
              {result.alreadyComplete ? "" : ` ${result.successCount} uploaded in total.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {result.status === "FAILED" && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{result.message || "The import session is in a failed state."}</p>
              </div>
            )}

            {result.priorFailures.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-medium">
                  Reported by the server
                  {result.retryingFailedOnly ? ", retried in this run" : ""}
                </p>
                <ul className="max-h-60 space-y-1 overflow-y-auto rounded-md bg-amber-50 p-3 text-xs text-amber-800">
                  {result.priorFailures.map((failure) => (
                    <li key={failure.rowNumber}>
                      Row {failure.rowNumber} · {failure.name}: {failure.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {result.failures.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-medium">Still failing after this run</p>
                <ul className="max-h-60 space-y-1 overflow-y-auto rounded-md bg-red-50 p-3 text-xs text-red-700">
                  {result.failures.map((failure) => (
                    <li key={failure.rowNumber}>
                      Row {failure.rowNumber} · {failure.name}: {failure.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="text-xs text-slate-500">
              Import id <span className="font-mono">{result.importId}</span> ·
              key from templateId!A2{" "}
              <span className="font-mono">{result.importKey}</span>
            </p>
            <Button variant="outline" size="sm" asChild>
              <Link href="/products">Back to products</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Covers the page so no link or button can be reached while the session
          is open. Leaving mid import would strand the remaining rows. */}
      {busy && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="bulk-upload-busy-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-white/95 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md space-y-5 text-center">
            <Loader2 className="mx-auto h-10 w-10 animate-spin text-slate-900" />
            <div className="space-y-1">
              <h2 id="bulk-upload-busy-title" className="text-lg font-semibold">
                {phase === "reading"
                  ? "Reading the workbook..."
                  : phase === "starting"
                    ? "Starting the import..."
                    : progress?.retryingFailedOnly
                      ? "Retrying failed rows..."
                      : "Uploading products..."}
              </h2>
              {progress && (
                <p className="text-sm text-slate-500">
                  {progress.successCount} of {progress.totalProducts} uploaded
                  {progress.failedCount > 0
                    ? `, ${progress.failedCount} failed`
                    : ""}
                </p>
              )}
            </div>

            {progress && progress.queuedRows > 0 && (
              <div className="space-y-2">
                <Progress value={percent} />
                <p className="text-xs text-slate-500">
                  {progress.retryingFailedOnly ? (
                    <>
                      Row {progress.currentRow} · retrying {progress.queuedRows} failed
                      row{progress.queuedRows === 1 ? "" : "s"} of{" "}
                      {progress.totalProducts}
                    </>
                  ) : (
                    <>
                      Row {progress.currentRow} · {progress.processedRows} of{" "}
                      {progress.queuedRows} processed
                    </>
                  )}
                </p>
              </div>
            )}

            {progress && progress.recentNames.length > 0 && (
              <ul className="max-h-32 space-y-1 overflow-y-auto rounded-md bg-emerald-50 p-3 text-left text-xs text-emerald-800">
                {progress.recentNames.map((name, position) => (
                  <li key={`${name}-${position}`} className="flex items-start gap-1.5">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {name} uploaded
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-left text-xs text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                Please do not close this tab or go to another page. Products are
                uploaded one row at a time, so leaving now will stop the import
                part way through.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
