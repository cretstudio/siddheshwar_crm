"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Eye,
  FileImage,
  ImageIcon,
  LayoutGrid,
  Loader2,
  List,
  Play,
  Search,
  Trash2,
  Upload,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { TablePagination } from "@/components/table-pagination"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useToast } from "@/components/ui/use-toast"
import { cn } from "@/lib/utils"
import { apiFetch, apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { formatDisplayDate } from "@/lib/date"
import { formatAdminPhone } from "@/lib/admin-phone-display"
import { DateRangeFilter } from "@/components/date-range-filter"
import { isVideoMedia } from "@/lib/media"

type MediaType = "jpg" | "jpeg" | "png" | "webp" | "svg" | "mp4" | "webm" | "mov" | "ogv" | "ogg" | "m4v"
type UploadStatus = "uploading" | "uploaded" | "failed"
type ViewMode = "list" | "grid"

type MediaItem = {
  id: string
  fileName: string
  fileSize: number | null
  fileType: MediaType
  uploadedAt: string
  url: string
  mediaType?: string
  altText?: string
  status?: string
  context?: string | null
  storageProvider?: string
  uploadedBy?: { fullName?: string; phone?: string } | null
  deletedBy?: { fullName?: string; phone?: string } | null
}

type UploadItem = {
  id: string
  fileName: string
  status: UploadStatus
  message: string
}

const allowedExtensions: MediaType[] = ["jpg", "png", "webp"]
const defaultMediaPageSize = 10

const formatDate = (value: string) => formatDisplayDate(value, "N/A")

const formatBytes = (bytes: number | null) => {
  if (bytes === null || !Number.isFinite(bytes)) return "-"
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const createId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `media-${Date.now()}-${Math.random().toString(36).slice(2)}`

const CONTEXT_UNATTACHED = "Unattached"

const isUnattachedContext = (context?: string | null) => {
  const value = (context || "").trim()
  if (!value) return true
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "") === "UNATTACHED"
}

const displayContext = (context?: string | null) =>
  isUnattachedContext(context) ? CONTEXT_UNATTACHED : (context || "").trim().replaceAll("_", " ")

function MediaContextBadge({ context, className }: { context?: string | null; className?: string }) {
  if (isUnattachedContext(context)) {
    return <span className={cn("text-muted-foreground", className)}>{CONTEXT_UNATTACHED}</span>
  }

  return <Badge variant="secondary" className={className}>{(context || "").trim().replaceAll("_", " ")}</Badge>
}

function MediaThumbnail({ item, className }: { item: MediaItem; className: string }) {
  if (!isVideoMedia(item.url, item.mediaType || item.fileType)) {
    return <img src={item.url} alt={item.altText || item.fileName} className={className} />
  }

  return <div className={cn("relative overflow-hidden", className)}><video src={item.url} aria-label={`${item.fileName} video`} className="h-full w-full object-cover" muted playsInline preload="metadata" /><span className="pointer-events-none absolute bottom-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white shadow-sm"><Play className="h-4 w-4 fill-current" /></span></div>
}

const getFileType = (file: File): MediaType | null => {
  const extension = file.name.split(".").pop()?.toLowerCase()
  if (extension === "jpeg") return "jpg"
  if (extension && allowedExtensions.includes(extension as MediaType)) return extension as MediaType
  if (file.type === "image/jpeg") return "jpg"
  if (file.type === "image/png") return "png"
  if (file.type === "image/webp") return "webp"
  return null
}

export default function MediaLibraryPage() {
  const { toast } = useToast()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const route = "/media"
  const [activeTab, setActiveTab] = useFilterPrefs(route, "activeTab", "all")
  const [media, setMedia] = useState<MediaItem[]>([])
  const [search, setSearch] = useFilterPrefs(route, "search", "")
  const [contextFilter, setContextFilter] = useFilterPrefs(route, "contextFilter", "all")
  const [statusFilter, setStatusFilter] = useFilterPrefs(route, "statusFilter", "all")
  const [startDate, setStartDate] = useFilterPrefs(route, "startDate", "")
  const [endDate, setEndDate] = useFilterPrefs(route, "endDate", "")
  const [sortBy, setSortBy] = useFilterPrefs(route, "sortBy", "all")
  const [selectedMedia, setSelectedMedia] = useState<MediaItem | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<MediaItem | null>(null)
  const [altText, setAltText] = useState("")
  const [uploads, setUploads] = useState<UploadItem[]>([])
  const [dragActive, setDragActive] = useState(false)
  const [viewMode, setViewMode] = useState<ViewMode>("list")
  const [page, setPage] = useFilterPrefs(route, "page", 1)
  const [pageSize, setPageSize] = useFilterPrefs(route, "pageSize", defaultMediaPageSize)
  const [totalItems, setTotalItems] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [isLoading, setIsLoading] = useState(true)
  const [isDeleting, setIsDeleting] = useState(false)

  const loadMedia = useCallback(async () => {
    setIsLoading(true)
    try {
      const query = new URLSearchParams({ page: String(page), limit: String(pageSize) })
      if (search.trim()) query.set("search", search.trim())
      if (contextFilter !== "all") query.set("context", contextFilter)
      if (statusFilter !== "all") query.set("status", statusFilter)
      if (startDate) query.set("startDate", startDate)
      if (endDate) query.set("endDate", endDate)
      if (sortBy !== "all") query.set("sortBy", sortBy)
      const response = await apiFetchDeduped(`${API_ROUTES.media.base}/list?${query}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data?.message || data?.error || "Failed to load media")
      const list = Array.isArray(data.media) ? data.media : []
      setMedia(list.map((item: any) => ({
        id: item.id,
        fileName: item.filename || item.originalName || "Unnamed media",
        fileSize: item.size === null || item.size === undefined ? null : Number(item.size),
        fileType: String(item.extension || "").toLowerCase() as MediaType,
        uploadedAt: item.uploadedAt || item.createdAt || "",
        url: item.publicUrl || "",
        mediaType: item.mimeType || item.mediaType || item.type,
        altText: item.originalName || item.filename,
        status: item.status,
        context: item.context,
        storageProvider: item.storageProvider,
        uploadedBy: item.uploadedBy,
        deletedBy: item.deletedBy,
      })))
      setTotalItems(Number(data.pagination?.totalItems) || list.length)
      setTotalPages(Math.max(1, Number(data.pagination?.totalPages) || 1))
    } catch (error) {
      setMedia([])
      setTotalItems(0)
      toast({ title: "Unable to load media", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" })
    } finally {
      setIsLoading(false)
    }
  }, [contextFilter, endDate, page, pageSize, search, sortBy, startDate, statusFilter, toast])

  useEffect(() => {
    setPage(1)
  }, [contextFilter, endDate, pageSize, search, sortBy, startDate, statusFilter])

  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  useEffect(() => {
    const timer = window.setTimeout(() => void loadMedia(), 300)
    return () => window.clearTimeout(timer)
  }, [loadMedia])

  const copyUrl = async (item: MediaItem) => {
    try {
      await navigator.clipboard.writeText(item.url)
      toast({ title: "URL copied", description: `${item.fileName} URL copied to clipboard.` })
    } catch {
      toast({ title: "Copy failed", description: "The media URL could not be copied.", variant: "destructive" })
    }
  }

  const deleteMedia = async () => {
    if (!deleteTarget || isDeleting) return

    setIsDeleting(true)
    try {
      const response = await apiFetch(`${API_ROUTES.media.base}/${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data?.message || data?.error || "Failed to delete media")

      toast({ title: "Media deleted", description: `${deleteTarget.fileName} removed from the library.` })
      if (selectedMedia?.id === deleteTarget.id) setSelectedMedia(null)
      setDeleteTarget(null)
      await loadMedia()
    } catch (error) {
      toast({
        title: "Unable to delete media",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setIsDeleting(false)
    }
  }

  const queueFiles = (files: FileList | File[]) => {
    Array.from(files).forEach((file) => {
      const detectedType = getFileType(file)
      const id = createId()

      if (!detectedType) {
        setUploads((current) => [
          {
            id,
            fileName: file.name,
            status: "failed",
            message: "Only JPG, PNG, and WebP files are allowed.",
          },
          ...current,
        ])
        return
      }

      setUploads((current) => [
        {
          id,
          fileName: file.name,
          status: "uploading",
          message: "Uploading",
        },
        ...current,
      ])

      window.setTimeout(() => {
        const newMedia: MediaItem = {
          id,
          fileName: file.name,
          fileSize: file.size,
          fileType: detectedType,
          uploadedAt: new Date().toISOString(),
          url: URL.createObjectURL(file),
          altText: altText.trim() || undefined,
        }

        setMedia((current) => [newMedia, ...current])
        setUploads((current) =>
          current.map((item) =>
            item.id === id
              ? { ...item, status: "uploaded", message: "Uploaded" }
              : item
          )
        )
        toast({ title: "Media uploaded", description: `${file.name} added to the library.` })
      }, 700)
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Media Library</h1>
          <p className="text-sm text-muted-foreground">
            Reuse uploaded images across products, categories, and blogs.
          </p>
        </div>
      </div>

      {activeTab === "all" ? (
        <div className="space-y-4">
          <Card>
            <CardContent className="p-4">
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_180px_180px_260px_170px_auto]">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    className="pl-9"
                  />
                </div>
                <Select value={contextFilter} onValueChange={setContextFilter}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">ALL Modules</SelectItem>
                    <SelectItem value="PRODUCT">Products</SelectItem>
                    <SelectItem value="PRODUCT_VARIANT">Product Variants</SelectItem>
                    <SelectItem value="COLLECTION">Collections</SelectItem>
                    <SelectItem value="CATEGORY">Categories</SelectItem>
                    <SelectItem value="BLOG">Blogs</SelectItem>
                    <SelectItem value="REVIEW">Reviews</SelectItem>
                  </SelectContent>
                </Select>
                {/* <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">ALL Statuses</SelectItem>
                    <SelectItem value="PENDING">Pending</SelectItem>
                    <SelectItem value="UPLOADED">Uploaded</SelectItem>
                    <SelectItem value="ATTACHED">Attached</SelectItem>
                    <SelectItem value="FAILED">Failed</SelectItem>
                    <SelectItem value="EXPIRED">Expired</SelectItem>
                    <SelectItem value="DELETED">Deleted</SelectItem>
                  </SelectContent>
                </Select> */}
                <DateRangeFilter from={startDate} to={endDate} onChange={(from, to) => { setStartDate(from); setEndDate(to) }} />
                <Select value={sortBy} onValueChange={setSortBy}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {/* <SelectItem value="all">De</SelectItem> */}
                    <SelectItem value="all">Newest first</SelectItem>
                    <SelectItem value="old_to_new">Oldest first</SelectItem>
                  </SelectContent>
                </Select>
                <ToggleGroup
                  type="single"
                  value={viewMode}
                  onValueChange={(value) => value && setViewMode(value as ViewMode)}
                  className="justify-start rounded-md border bg-background p-1 xl:justify-center"
                  aria-label="Media view"
                >
                  <ToggleGroupItem value="list" size="sm" aria-label="List view" title="List view">
                    <List className="h-4 w-4" />
                  </ToggleGroupItem>
                  <ToggleGroupItem value="grid" size="sm" aria-label="Grid view" title="Grid view">
                    <LayoutGrid className="h-4 w-4" />
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>
            </CardContent>
          </Card>

          {!isLoading && media.length === 0 ? (
            <Card>
              <CardContent className="flex min-h-72 flex-col items-center justify-center p-8 text-center">
                <ImageIcon className="h-10 w-10 text-muted-foreground" />
                <h2 className="mt-4 font-semibold">No media found</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                    Try a different search, status, or context filter.
                </p>
              </CardContent>
            </Card>
          ) : (
            <Card>
              {viewMode === "list" ? (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40 hover:bg-muted/40">
                        <TableHead className="w-20">Preview</TableHead>
                        <TableHead>File Name</TableHead>
                        <TableHead>File Type</TableHead>
                        <TableHead>File Size</TableHead>
                        {/* <TableHead>Status</TableHead> */}
                        <TableHead>Context</TableHead>
                        <TableHead>Uploaded Date</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {isLoading ? <TableRow><TableCell colSpan={8} className="h-40 text-center"><Loader2 className="mx-auto h-7 w-7 animate-spin text-primary" /><span className="sr-only">Loading media</span></TableCell></TableRow> : media.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell>
                            {item.url ? <MediaThumbnail item={item} className="h-12 w-12 rounded-md border object-cover" /> : <div className="flex h-12 w-12 items-center justify-center rounded-md border bg-muted"><ImageIcon className="h-5 w-5 text-muted-foreground" /></div>}
                          </TableCell>
                          <TableCell className="font-medium">{item.fileName}</TableCell>
                          <TableCell>
                            <Badge variant="outline">{item.fileType.toUpperCase()}</Badge>
                          </TableCell>
                          <TableCell>{formatBytes(item.fileSize)}</TableCell>
                          {/* <TableCell><MediaStatusBadge status={item.status} /></TableCell> */}
                          <TableCell><MediaContextBadge context={item.context} /></TableCell>
                          <TableCell>{formatDate(item.uploadedAt)}</TableCell>
                          <TableCell>
                            <div className="flex justify-end gap-2">
                              <Button variant="ghost" size="icon" onClick={() => setSelectedMedia(item)} aria-label="View media">
                                <Eye className="h-4 w-4" />
                              </Button>
                              <Button variant="ghost" size="icon" onClick={() => copyUrl(item)} aria-label="Copy media URL">
                                <Copy className="h-4 w-4" />
                              </Button>
                              <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" onClick={() => setDeleteTarget(item)} aria-label="Delete media">
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="p-4">
                  {isLoading ? (
                    <div className="flex h-64 items-center justify-center">
                      <Loader2 className="h-7 w-7 animate-spin text-primary" />
                      <span className="sr-only">Loading media</span>
                    </div>
                  ) : (
                    <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
                      {media.map((item) => (
                        <div key={item.id} className="overflow-hidden rounded-md border bg-background">
                          <button
                            type="button"
                            className="group relative block aspect-square w-full overflow-hidden bg-muted text-left"
                            onClick={() => setSelectedMedia(item)}
                            aria-label={`View ${item.fileName}`}
                          >
                            {item.url ? (
                              <MediaThumbnail item={item} className="h-full w-full object-cover transition-transform group-hover:scale-[1.02]" />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center">
                                <ImageIcon className="h-10 w-10 text-muted-foreground" />
                              </div>
                            )}
                            <div className="absolute left-3 top-3 flex flex-wrap gap-2">
                              <Badge variant="outline" className="bg-background/90 backdrop-blur">
                                {item.fileType.toUpperCase()}
                              </Badge>
                              <MediaStatusBadge status={item.status} />
                            </div>
                          </button>
                          <div className="space-y-2 p-2">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium" title={item.fileName}>{item.fileName}</p>
                              <p className="text-[11px] text-muted-foreground">{formatBytes(item.fileSize)} - {formatDate(item.uploadedAt)}</p>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <MediaContextBadge context={item.context} className="max-w-[calc(100%-88px)] truncate" />
                              <div className="flex shrink-0 gap-1">
                                <Button variant="ghost" size="icon" onClick={() => setSelectedMedia(item)} aria-label="View media">
                                  <Eye className="h-4 w-4" />
                                </Button>
                                <Button variant="ghost" size="icon" onClick={() => copyUrl(item)} aria-label="Copy media URL">
                                  <Copy className="h-4 w-4" />
                                </Button>
                                <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" onClick={() => setDeleteTarget(item)} aria-label="Delete media">
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <TablePagination page={page} totalItems={totalItems} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} itemLabel="media" />
            </Card>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle>Upload Media</CardTitle>
              <Button type="button" variant="outline" size="sm" onClick={() => setActiveTab("all")}>
                Back to Gallery
              </Button>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="altText">Alt Text</Label>
                <Textarea
                  id="altText"
                  value={altText}
                  onChange={(event) => setAltText(event.target.value)}
                  rows={3}
                />
              </div>

              <div
                className={cn(
                  "flex min-h-64 flex-col items-center justify-center rounded-lg border border-dashed p-8 text-center transition-colors",
                  dragActive ? "border-primary bg-primary/5" : "border-border bg-muted/20"
                )}
                onDragEnter={(event) => {
                  event.preventDefault()
                  setDragActive(true)
                }}
                onDragOver={(event) => {
                  event.preventDefault()
                  setDragActive(true)
                }}
                onDragLeave={(event) => {
                  event.preventDefault()
                  setDragActive(false)
                }}
                onDrop={(event) => {
                  event.preventDefault()
                  setDragActive(false)
                  queueFiles(event.dataTransfer.files)
                }}
              >
                <FileImage className="h-12 w-12 text-muted-foreground" />
                <h2 className="mt-4 text-base font-semibold">Drag and drop images here</h2>
                <p className="mt-1 text-sm text-muted-foreground">JPG, PNG, and WebP files are allowed.</p>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(event) => {
                    if (event.target.files) queueFiles(event.target.files)
                    event.currentTarget.value = ""
                  }}
                />
                <Button type="button" className="mt-5" onClick={() => fileInputRef.current?.click()}>
                  <Upload className="h-4 w-4" />
                  Choose Files
                </Button>
              </div>
            </CardContent>
          </Card>

          {uploads.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Upload Status</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {uploads.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{item.fileName}</p>
                      <p className="text-sm text-muted-foreground">{item.message}</p>
                    </div>
                    <StatusBadge status={item.status} />
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      <Dialog open={!!selectedMedia} onOpenChange={(open) => !open && setSelectedMedia(null)}>
        <DialogContent className="sm:max-w-2xl">
          {selectedMedia && (
            <>
              <DialogHeader>
                <DialogTitle>{selectedMedia.fileName}</DialogTitle>
                <DialogDescription>
                  {formatBytes(selectedMedia.fileSize)} · Uploaded {formatDate(selectedMedia.uploadedAt)}
                </DialogDescription>
              </DialogHeader>
              <div className="overflow-hidden rounded-lg border bg-muted">
                {isVideoMedia(selectedMedia.url, selectedMedia.mediaType || selectedMedia.fileType) ? <video src={selectedMedia.url} aria-label={`${selectedMedia.fileName} video preview`} controls autoPlay={false} className="max-h-[55vh] w-full object-contain" preload="metadata" /> : <img src={selectedMedia.url} alt={selectedMedia.altText || selectedMedia.fileName} className="max-h-[55vh] w-full object-contain" />}
              </div>
              <div className="space-y-2 rounded-md border p-3">
                <Label>Media URL</Label>
                <p className="break-all font-mono text-xs text-muted-foreground">{selectedMedia.url || "-"}</p>
              </div>
              <div className="grid gap-3 rounded-md border p-3 sm:grid-cols-2 lg:grid-cols-5">
                <div><p className="text-xs text-muted-foreground">Status</p><div className="mt-1"><MediaStatusBadge status={selectedMedia.status} /></div></div>
                <div><p className="text-xs text-muted-foreground">Context</p><p className="mt-1 text-sm">{displayContext(selectedMedia.context)}</p></div>
                <div><p className="text-xs text-muted-foreground">Uploaded by</p><p className="mt-1 text-sm">{selectedMedia.uploadedBy?.fullName || "-"}</p></div>
                <div><p className="text-xs text-muted-foreground">Mobile number</p><p className="mt-1 text-sm">{formatAdminPhone(selectedMedia.uploadedBy?.phone, "-")}</p></div>
                <div><p className="text-xs text-muted-foreground">Deleted by</p><p className="mt-1 text-sm">{selectedMedia.deletedBy?.fullName || "-"}</p></div>
              </div>
              <DialogFooter>
                <Button variant="destructive" onClick={() => setDeleteTarget(selectedMedia)}>
                  <Trash2 className="h-4 w-4" />
                  Delete
                </Button>
                <Button variant="outline" onClick={() => copyUrl(selectedMedia)}>
                  <Copy className="h-4 w-4" />
                  Copy URL
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && !isDeleting && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete media?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget ? `${deleteTarget.fileName} will be removed from the media library.` : "This media item will be removed from the library."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isDeleting}
              onClick={(event) => {
                event.preventDefault()
                void deleteMedia()
              }}
            >
              {isDeleting && <Loader2 className="h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function MediaStatusBadge({ status }: { status?: string }) {
  if (!status) return <span className="text-muted-foreground">-</span>
  const normalized = status
  const className = normalized === "ATTACHED" || normalized === "UPLOADED"
    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
    : normalized === "FAILED" || normalized === "EXPIRED" || normalized === "DELETED"
      ? "border-destructive/30 bg-destructive/10 text-destructive"
      : ""
  return <Badge variant="outline" className={className}>{normalized}</Badge>
}

function StatusBadge({ status }: { status: UploadStatus }) {
  if (status === "uploading") {
    return (
      <Badge variant="outline" className="w-fit gap-1">
        <Loader2 className="h-3 w-3 animate-spin" />
        Uploading
      </Badge>
    )
  }

  if (status === "uploaded") {
    return (
      <Badge variant="outline" className="w-fit gap-1 border-emerald-200 bg-emerald-50 text-emerald-700">
        <CheckCircle2 className="h-3 w-3" />
        Uploaded
      </Badge>
    )
  }

  return (
    <Badge variant="outline" className="w-fit gap-1 border-destructive/30 bg-destructive/10 text-destructive">
      <AlertCircle className="h-3 w-3" />
      Failed
    </Badge>
  )
}
