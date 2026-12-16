"use client"

import { useCallback, useState } from "react"

import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import {
  buildHeaderIndex,
  commitUrl,
  parseImportWorkbook,
  prepareUrl,
  failedRowsOf,
  rowNumberFor,
  rowToProduct,
  PRODUCT_SHEET,
  TEMPLATE_ID_SHEET,
  resolveQueue,
  type ImportResponse,
  type PrepareResponse,
  type RowFailure,
} from "@/lib/product-import"

export type ImportPhase =
  | "idle"
  | "reading"
  | "starting"
  | "uploading"
  | "finished"

export type ImportProgress = {
  fileName: string
  /** Returned by init and used for every row call. */
  importId: string
  /** Rows in the file, for context. */
  totalProducts: number
  /** Rows this run will attempt: either the failed ones or the remaining ones. */
  queuedRows: number
  /** How many of those have been attempted. */
  processedRows: number
  successCount: number
  failedCount: number
  /** True when only the rows init reported as failed are being retried. */
  retryingFailedOnly: boolean
  /** Row currently being prepared, 1 based. */
  currentRow: number
  /** Names of the most recent successful rows, newest last. */
  recentNames: string[]
}

export type ImportResult = {
  /** The session id from the init response. */
  importId: string
  /** The templateId!A2 value, sent to init as importKey. */
  importKey: string
  totalProducts: number
  /** Rows this run attempted. */
  attemptedRows: number
  successCount: number
  failedCount: number
  /** Rows that failed during this run. */
  failures: RowFailure[]
  /** Rows init reported as already failed, which this run retried. */
  priorFailures: RowFailure[]
  wasResume: boolean
  retryingFailedOnly: boolean
  /** True when init reported every product already imported. */
  alreadyComplete: boolean
  status?: string
  message?: string
}

const RECENT_NAMES_LIMIT = 4
const readMessage = (payload: any, fallback: string) =>
  payload?.message || payload?.error || fallback

/**
 * Drives the row by row product import: read the workbook, open the session with
 * the init call, then prepare and commit each row that still needs doing.
 *
 * init decides the queue. When it comes back FAILED it lists failedItems, and
 * only those rows are retried, because the rest are already committed and
 * re-sending them would either duplicate products or be rejected. Otherwise the
 * queue runs from nextProduct to the end of the sheet. Both counts at zero mean
 * this file has never been seen, so the whole sheet is queued.
 *
 * A row that fails here is recorded and the loop continues, since one bad row
 * should not strand the rest. Re-running against the same file is safe: init
 * reports what is left.
 */
export function useProductImport() {
  const [phase, setPhase] = useState<ImportPhase>("idle")
  const [progress, setProgress] = useState<ImportProgress | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [error, setError] = useState("")

  const reset = useCallback(() => {
    setPhase("idle")
    setProgress(null)
    setResult(null)
    setError("")
  }, [])

  const run = useCallback(async (file: File) => {
    setError("")
    setResult(null)
    setPhase("reading")

    let headerIndex: Map<string, number>
    let rows: unknown[][]
    let totalProducts: number
    let importKey: string

    try {
      const buffer = await file.arrayBuffer()
      const parsed = parseImportWorkbook(buffer)
      if (parsed.error) {
        setPhase("idle")
        setError(parsed.error)
        return
      }
      headerIndex = buildHeaderIndex(parsed.headers)
      rows = parsed.rows
      totalProducts = parsed.totalProducts
      importKey = parsed.importKey
    } catch (cause) {
      setPhase("idle")
      setError(cause instanceof Error ? cause.message : "Could not read the file.")
      return
    }

    if (!totalProducts) {
      setPhase("idle")
      setError(`The ${PRODUCT_SHEET} sheet has no filled rows.`)
      return
    }

    // init requires this as the importKey, so a workbook without one cannot
    // start at all. The template always ships it in A2 of the first sheet.
    if (!importKey) {
      setPhase("idle")
      setError(
        `No import id in cell A2 of the ${TEMPLATE_ID_SHEET} sheet. Download a fresh template and move your rows into it.`,
      )
      return
    }

    setPhase("starting")
    setProgress({
      fileName: file.name,
      importId: importKey,
      totalProducts,
      queuedRows: 0,
      processedRows: 0,
      successCount: 0,
      failedCount: 0,
      retryingFailedOnly: false,
      currentRow: 0,
      recentNames: [],
    })

    let session: ImportResponse["data"]
    let initMessage = ""
    try {
      const response = await apiFetch(API_ROUTES.productImport.init, {
        method: "POST",
        body: JSON.stringify({
          fileName: file.name,
          importKey,
          totalProducts,
        }),
      })
      const payload: ImportResponse = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(readMessage(payload, "Could not start the import."))
      }
      session = payload.data
      initMessage = payload.message || ""
    } catch (cause) {
      setPhase("idle")
      setError(cause instanceof Error ? cause.message : "Could not start the import.")
      return
    }

    // Row calls key on the id the init response returns, not on the sheet
    // value, which only identifies the file being imported.
    const importId = session?.importId || importKey || ""
    if (!importId) {
      setPhase("idle")
      setError("The import did not return an importId.")
      return
    }

    const successCount = Number(session?.successCount) || 0
    const failedCount = Number(session?.failedCount) || 0
    const total = Number(session?.totalProducts) || totalProducts
    // init owns the queue. A FAILED session lists the rows to retry and
    // nothing else; otherwise it is nextProduct to the end of the sheet.
    const { queue, retryingFailedOnly, alreadyComplete } = resolveQueue(
      session,
      totalProducts,
    )
    const priorFailures = retryingFailedOnly ? failedRowsOf(session) : []
    const firstAttempt =
      successCount === 0 && failedCount === 0 && !retryingFailedOnly && queue[0] === 1

    // Every product in the file is already on the server, so there is nothing
    // to send. Stop here: no loader, no prepare, no commit. The page clears the
    // file on this finish and asks for a different one.
    if (alreadyComplete) {
      setPhase("finished")
      setResult({
        importId,
        importKey,
        totalProducts: total,
        attemptedRows: 0,
        successCount,
        failedCount,
        failures: [],
        priorFailures,
        wasResume: true,
        retryingFailedOnly: false,
        alreadyComplete: true,
        status: session?.status,
        message: initMessage,
      })
      return
    }

    setPhase("uploading")
    setProgress({
      fileName: file.name,
      importId,
      totalProducts: total,
      queuedRows: queue.length,
      processedRows: 0,
      successCount,
      failedCount,
      retryingFailedOnly,
      currentRow: queue[0] ?? 0,
      recentNames: [],
    })

    const failures: RowFailure[] = []
    let localSuccess = successCount
    let localFailed = failedCount
    let processed = 0

    // Product 1 sits on sheet row 2, so product number N is rows[N - 1].
    for (const ordinal of queue) {
      const row = rows[ordinal - 1]
      const product = row ? rowToProduct(row, headerIndex) : null
      if (!product || !product.name) {
        // A blank row is skipped rather than sent. The number comes from the
        // sheet, so nothing downstream shifts.
        continue
      }

      // slNo from the file, falling back to the product's position.
      const rowNumber = rowNumberFor(row, headerIndex, ordinal)

      processed += 1
      setProgress((current) =>
        current
          ? { ...current, processedRows: processed, currentRow: rowNumber }
          : current,
      )

      let importItemId: string
      try {
        const response = await apiFetch(prepareUrl(importId), {
          method: "POST",
          body: JSON.stringify({ rowNumber, product }),
        })
        const payload: PrepareResponse = await response.json().catch(() => ({}))
        if (!response.ok) {
          throw new Error(readMessage(payload, `Row ${rowNumber} could not be prepared.`))
        }
        importItemId = payload.data?.importItemId ?? ""
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : "Prepare failed."
        failures.push({ rowNumber, name: product.name, message })
        localFailed += 1
        setProgress((current) =>
          current ? { ...current, failedCount: localFailed } : current,
        )
        continue
      }

      if (!importItemId) {
        failures.push({
          rowNumber,
          name: product.name,
          message: "The prepare response had no importItemId.",
        })
        localFailed += 1
        setProgress((current) =>
          current ? { ...current, failedCount: localFailed } : current,
        )
        continue
      }

      try {
        // Commit carries no body: both ids are already in the path.
        const response = await apiFetch(commitUrl(importId, importItemId), {
          method: "POST",
        })
        const payload: any = await response.json().catch(() => ({}))
        if (!response.ok) {
          throw new Error(readMessage(payload, `Row ${rowNumber} could not be committed.`))
        }
        localSuccess += 1
        setProgress((current) =>
          current
            ? {
                ...current,
                successCount: localSuccess,
                recentNames: [...current.recentNames, product.name].slice(
                  -RECENT_NAMES_LIMIT,
                ),
              }
            : current,
        )
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : "Commit failed."
        failures.push({ rowNumber, name: product.name, message })
        localFailed += 1
        setProgress((current) =>
          current ? { ...current, failedCount: localFailed } : current,
        )
      }
    }

    setPhase("finished")
    setResult({
      importId,
      importKey,
      totalProducts: total,
      attemptedRows: queue.length,
      successCount: localSuccess,
      failedCount: localFailed,
      failures,
      priorFailures,
      wasResume: !firstAttempt,
      retryingFailedOnly,
      alreadyComplete,
      status: session?.status,
      message: initMessage,
    })
  }, [])

  return { phase, progress, result, error, run, reset }
}