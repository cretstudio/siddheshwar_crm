"use client"

import { FormEvent, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { AlertTriangle, ArrowLeft, Barcode, Check, Eye, FileText, Loader2, RotateCcw, ScanLine, Search } from "lucide-react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { TablePagination } from "@/components/table-pagination"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { apiCall, useApi } from "@/hooks/use-api"
import { useToast } from "@/hooks/use-toast"
import { API_ROUTES } from "@/lib/api-routes"
import { buildStockAuditScanPayload } from "@/lib/stock-audit-scan"

interface AuditScanMutationResponse {
  message?: string
  data?: { scan?: { barcodeSnapshot?: string | null } }
}

interface AuditScanHistoryItem {
  stockAuditProductId?: string
  productId?: string
  productName?: string | null
  barcodeMode?: "SHARED" | "UNIQUE" | "MIXED" | null
  totalProductAllVariantQuantity?: number
  totalProductScannedQuantity?: number
  remaining?: number
}

interface AuditScanHistoryResponse {
  data?: AuditScanHistoryItem[]
  overallRemainingTotalQuantity?: number
  total?: number
  pages?: number
  currentPage?: number
  itemPerPage?: number
}

interface AuditSummaryResponse {
  data?: {
    totalScannedQuantity?: number
    products?: Array<{
      variants?: Array<{
        barcodeModeSnapshot?: "SHARED" | "UNIQUE" | "MIXED" | null
        totalScannedQuantity?: number
        barcodes?: Array<{ barcodeSnapshot?: string | null }>
      }>
    }>
  }
}

interface AuditProductBarcode {
  id: string
  barcode: string
  scanId?: string | null
  barcodeMode: "SHARED" | "UNIQUE"
  status: "SCANNED" | "UNSCANNED"
}

interface AuditProductBarcodesResponse {
  data?: AuditProductBarcode[]
}

const defaultScanPageSize = 100

const findAuditBarcodeVariant = (response: AuditSummaryResponse | null, barcode: string) => {
  const target = barcode.trim()
  return response?.data?.products
    ?.flatMap((product) => product.variants || [])
    .find((variant) => variant.barcodes?.some((item) => item.barcodeSnapshot?.trim() === target))
}

export default function StockAuditScanPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const { toast } = useToast()
  const scanInputRef = useRef<HTMLInputElement>(null)
  const [scanValue, setScanValue] = useState("")
  const [quantityValue, setQuantityValue] = useState("1")
  const [searchInput, setSearchInput] = useState("")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(defaultScanPageSize)
  const [isScanning, setIsScanning] = useState(false)
  const [unscanningBarcode, setUnscanningBarcode] = useState<string | null>(null)
  const [isCompleting, setIsCompleting] = useState(false)
  const [isCancelling, setIsCancelling] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [selectedProduct, setSelectedProduct] = useState<AuditScanHistoryItem | null>(null)
  const [productBarcodes, setProductBarcodes] = useState<AuditProductBarcode[]>([])
  const [productBarcodesLoading, setProductBarcodesLoading] = useState(false)
  const [productBarcodesError, setProductBarcodesError] = useState<string | null>(null)
  const auditId = encodeURIComponent(params.id)
  const auditEndpoint = `${API_ROUTES.stockAudits.base}/${auditId}`

  const scanQuery = useMemo(() => {
    const query = new URLSearchParams({ page: String(page), itemPerPage: String(pageSize) })
    if (search) query.set("search", search)
    return query.toString()
  }, [page, pageSize, search])
  const {
    data: scanHistoryResponse,
    loading: scanHistoryLoading,
    error: scanHistoryError,
    refetch: refetchScanHistory,
  } = useApi<AuditScanHistoryResponse>(`${auditEndpoint}/scans?${scanQuery}`)
  const {
    data: auditSummaryResponse,
    refetch: refetchAuditSummary,
  } = useApi<AuditSummaryResponse>(auditEndpoint)

  const scanRows = scanHistoryResponse?.data || []
  const totalScannedQuantity = Number(auditSummaryResponse?.data?.totalScannedQuantity ?? 0)
  const totalRemainingQuantity = Number(scanHistoryResponse?.overallRemainingTotalQuantity ?? 0)

  const applySearch = () => {
    const nextSearch = searchInput.trim()
    setPage(1)
    if (nextSearch === search) refetchScanHistory()
    else setSearch(nextSearch)
  }

  const viewProductBarcodes = async (row: AuditScanHistoryItem) => {
    if (!row.productId) return
    setSelectedProduct(row)
    setProductBarcodes([])
    setProductBarcodesError(null)
    setProductBarcodesLoading(true)
    const { data, error } = await apiCall<AuditProductBarcodesResponse>(`${auditEndpoint}/${encodeURIComponent(row.productId)}/barcodes`)
    setProductBarcodesLoading(false)
    if (error) {
      setProductBarcodesError(error)
      return
    }
    setProductBarcodes(data?.data || [])
  }

  const handleScan = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const barcode = scanValue.trim()
    if (!barcode) return

    const quantity = Number(quantityValue.trim() || "1")
    if (!Number.isFinite(quantity) || quantity < 1) {
      toast({ title: "Invalid quantity", description: "Quantity must be at least 1.", variant: "destructive" })
      return
    }
    const barcodeVariant = findAuditBarcodeVariant(auditSummaryResponse, barcode)
    const payload = buildStockAuditScanPayload(barcode, quantity, barcodeVariant?.barcodeModeSnapshot, barcodeVariant?.totalScannedQuantity)

    setIsScanning(true)
    const { error } = await apiCall<AuditScanMutationResponse>(`${auditEndpoint}/scan`, {
      method: "POST",
      body: JSON.stringify(payload),
    })
    setIsScanning(false)
    if (error) {
      toast({ title: "Unable to scan barcode", description: error, variant: "destructive" })
      return
    }

    setScanValue("")
    setQuantityValue("1")
    void refetchScanHistory()
    void refetchAuditSummary()
    toast({ title: "Barcode scanned", description: "The scan table was refreshed." })
  }

  const unscanBarcode = async (item: AuditProductBarcode) => {
    if (!item.scanId || unscanningBarcode) return
    setUnscanningBarcode(item.barcode)
    const { error } = await apiCall(`${API_ROUTES.stockAudits.base}/scans/${encodeURIComponent(item.scanId)}/undo`, { method: "POST" })
    setUnscanningBarcode(null)
    if (error) {
      toast({ title: "Unable to unscan barcode", description: error, variant: "destructive" })
      return
    }

    setProductBarcodes((current) => current.map((currentItem) => currentItem.barcode === item.barcode ? { ...currentItem, status: "UNSCANNED", scanId: null } : currentItem))
    void refetchScanHistory()
    void refetchAuditSummary()
    toast({ title: "Barcode unscanned", description: "The audit item was refreshed." })
  }

  const completeAudit = async () => {
    setIsCompleting(true)
    const { error } = await apiCall(`${auditEndpoint}/complete`, { method: "POST" })
    setIsCompleting(false)
    if (error) {
      toast({ title: "Unable to complete audit", description: error, variant: "destructive" })
      return
    }
    router.push(`/stock-audits/${auditId}`)
  }

  const cancelAudit = async () => {
    setIsCancelling(true)
    const { error } = await apiCall(`${auditEndpoint}/cancel`, { method: "POST" })
    setIsCancelling(false)
    if (error) {
      toast({ title: "Unable to cancel audit", description: error, variant: "destructive" })
      return
    }
    router.push("/stock-audits")
  }

  const isFinalizing = isCompleting || isCancelling

  useEffect(() => {
    if (!isScanning && !isFinalizing) scanInputRef.current?.focus()
  }, [isScanning, isFinalizing])

  return (
    <div className="flex h-dvh flex-col gap-6 overflow-hidden p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <Button variant="outline" asChild>
            <Link href="/stock-audits">
              <ArrowLeft className="h-4 w-4" />
              Go back
            </Link>
          </Button>
          <div><h1 className="text-2xl font-bold tracking-tight">Continue Stock Audit</h1></div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setCancelOpen(true)} disabled={isFinalizing}>{isCancelling ? <Loader2 className="h-4 w-4 animate-spin" /> : null}Cancel Audit</Button>
          <Button onClick={() => setConfirmOpen(true)} disabled={isFinalizing}>{isCompleting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}Complete Audit</Button>
        </div>
      </header>

      <div className="grid gap-6 lg:min-h-0 lg:flex-1 lg:grid-cols-[360px_minmax(0,1fr)]">
      <aside className="space-y-4 lg:self-start">

      <Card className="rounded-xl border-slate-200 shadow-sm">
        <CardHeader><CardTitle className="flex items-center gap-2"><Barcode className="h-5 w-5" />Barcode scan</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleScan} className="space-y-3"><Input ref={scanInputRef} value={scanValue} onChange={(event) => setScanValue(event.target.value)} disabled={isScanning || isFinalizing} placeholder="Scan barcode" /><div className="flex gap-2"><Input value={quantityValue} onChange={(event) => setQuantityValue(event.target.value)} disabled={isScanning || isFinalizing} type="number" inputMode="decimal" step="any" min="1" placeholder="Quantity" className="min-w-0 flex-1" /><Button type="submit" className="w-28 bg-emerald-600 text-white hover:bg-emerald-700" disabled={isScanning || isFinalizing || !scanValue.trim()}>{isScanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanLine className="h-4 w-4" />}Scan</Button></div></form>
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2"><Card className="rounded-xl border-slate-200 shadow-sm"><CardContent className="flex items-center gap-3 p-4"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700"><ScanLine className="h-5 w-5" /></span><div><p className="text-xs font-medium text-muted-foreground">Scanned Qty</p><p className="text-xl font-bold">{totalScannedQuantity}</p></div></CardContent></Card><Card className="rounded-xl border-slate-200 shadow-sm"><CardContent className="flex items-center gap-3 p-4"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-orange-600"><FileText className="h-5 w-5" /></span><div><p className="text-xs font-medium text-muted-foreground">Remaining Qty</p><p className="text-xl font-bold">{totalRemainingQuantity}</p></div></CardContent></Card></div>
      </aside>

      <section className="min-w-0 lg:h-full lg:min-h-0" aria-labelledby="audit-items-title">
      <Card className="overflow-hidden rounded-xl border-slate-200 shadow-sm lg:flex lg:h-full lg:min-h-0 lg:flex-col">
        <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle id="audit-items-title">Audit Items</CardTitle>
          <form className="flex w-full gap-2 sm:w-auto" onSubmit={(event) => { event.preventDefault(); applySearch() }}><div className="relative min-w-0 flex-1 sm:w-72"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search barcode, SKU or product" className="pl-9" /></div><Button type="submit" variant="outline">Search</Button></form>
        </CardHeader>
        <div className="min-h-0 flex-1 overflow-hidden [&>div]:h-full [&>div]:overflow-auto"><Table><TableHeader className="sticky top-0 z-10"><TableRow><TableHead>Product</TableHead><TableHead>Barcode</TableHead><TableHead className="min-w-56">Scanned</TableHead><TableHead className="text-center">Remaining</TableHead><TableHead className="text-right">Action</TableHead></TableRow></TableHeader><TableBody>
          {scanHistoryLoading ? <TableRow><TableCell colSpan={5} className="py-14 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" /></TableCell></TableRow> : scanHistoryError ? <TableRow><TableCell colSpan={5} className="py-12 text-center text-destructive">{scanHistoryError}</TableCell></TableRow> : scanRows.length ? scanRows.map((row, index) => { const scanned = Number(row.totalProductScannedQuantity || 0); const expected = Number(row.totalProductAllVariantQuantity || 0); const progress = expected > 0 ? Math.min(100, Math.round((scanned / expected) * 100)) : 0; return <TableRow key={row.stockAuditProductId || row.productId || index}><TableCell className="font-medium">{row.productName || "-"}</TableCell><TableCell><span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">{row.barcodeMode === "UNIQUE" ? "Unique" : row.barcodeMode === "MIXED" ? "Mixed" : "Shared"}</span></TableCell><TableCell><div className="space-y-1.5"><p className="text-sm font-semibold">{scanned} / {expected}</p><div className="h-1.5 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-slate-700 transition-all" style={{ width: `${progress}%` }} /></div></div></TableCell><TableCell className="text-center font-semibold">{Number(row.remaining || 0)}</TableCell><TableCell className="text-right"><Button type="button" variant="outline" size="sm" onClick={() => void viewProductBarcodes(row)} disabled={!row.productId}><Eye className="h-4 w-4" />View items</Button></TableCell></TableRow> }) : <TableRow><TableCell colSpan={5} className="py-14 text-center text-muted-foreground">No audit items found.</TableCell></TableRow>}
        </TableBody></Table></div>
        {!scanHistoryLoading && Number(scanHistoryResponse?.total || 0) > 0 ? <TablePagination page={page} totalItems={Number(scanHistoryResponse?.total || 0)} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} itemLabel="items" /> : null}
      </Card>
      </section>
      </div>

      <Dialog open={Boolean(selectedProduct)} onOpenChange={(open) => !open && setSelectedProduct(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>{selectedProduct?.productName || "Product"} barcodes</DialogTitle><DialogDescription>Frozen barcodes for this audit product.</DialogDescription></DialogHeader>
          <div className="max-h-[55vh] overflow-y-auto rounded-md border"><Table><TableHeader><TableRow><TableHead>Barcode</TableHead><TableHead className="w-28 text-center">Status</TableHead><TableHead className="w-28 text-center">Action</TableHead></TableRow></TableHeader><TableBody>
             {productBarcodesLoading ? <TableRow><TableCell colSpan={3} className="py-10 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-primary" /></TableCell></TableRow> : productBarcodesError ? <TableRow><TableCell colSpan={3} className="py-10 text-center text-destructive">{productBarcodesError}</TableCell></TableRow> : productBarcodes.length ? productBarcodes.map((item) => <TableRow key={item.id}><TableCell className="font-mono text-sm">{item.barcode}</TableCell><TableCell className="text-center">{item.status === "SCANNED" ? <Check className="mx-auto h-5 w-5 text-emerald-600" aria-label="Scanned" /> : <span className="text-slate-500">-</span>}</TableCell><TableCell className="text-center">{item.status === "SCANNED" && item.scanId ? <Button type="button" size="icon" variant="outline" className="h-8 w-8 border-red-200 bg-red-50 text-red-600 hover:border-red-300 hover:bg-red-100 hover:text-red-700" aria-label={`Unscan ${item.barcode}`} title="Unscan barcode" disabled={isFinalizing || unscanningBarcode !== null} onClick={() => void unscanBarcode(item)}>{unscanningBarcode === item.barcode ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}</Button> : null}</TableCell></TableRow>) : <TableRow><TableCell colSpan={3} className="py-10 text-center text-muted-foreground">No frozen barcodes found.</TableCell></TableRow>}
          </TableBody></Table></div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Complete stock audit?</AlertDialogTitle><AlertDialogDescription>Completing the audit reconciles the scan records and closes further scanning.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={isCompleting}>Cancel</AlertDialogCancel><AlertDialogAction onClick={completeAudit} disabled={isCompleting}>{isCompleting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}Complete Audit</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
      <AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              Cancel stock audit?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. Inventory will not be changed, and no more items can be scanned for this audit.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isCancelling}>Keep Audit</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={cancelAudit} disabled={isCancelling}>
              {isCancelling ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Cancel Audit
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
