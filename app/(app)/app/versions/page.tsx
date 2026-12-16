"use client"

import { useEffect, useMemo, useState, type ReactNode } from "react"
import { Edit, Eye, Loader2, Plus, RefreshCw, Smartphone, Trash2 } from "lucide-react"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { formatDisplayDateTime } from "@/lib/date"

type Platform = "ANDROID" | "IOS"

interface AppVersion {
  id: string
  platform: Platform
  latestVersion: string
  minimumVersion: string
  inAppUpdate: boolean
  updateTitle: string
  updateMessage: string
  playStoreUrl: string
  releaseNotes: string[]
  isActive: boolean
  createdAt: string
  updatedAt: string
}

interface VersionsResponse { data?: AppVersion[]; message?: string }
interface MutationResponse { data?: AppVersion; message?: string }

type VersionForm = {
  platform: Platform
  latestVersion: string
  minimumVersion: string
  inAppUpdate: boolean
  updateTitle: string
  updateMessage: string
  playStoreUrl: string
  releaseNotes: string
}

const emptyForm = (): VersionForm => ({
  platform: "ANDROID",
  latestVersion: "",
  minimumVersion: "",
  inAppUpdate: true,
  updateTitle: "",
  updateMessage: "",
  playStoreUrl: "",
  releaseNotes: "",
})

const toForm = (version: AppVersion): VersionForm => ({
  platform: version.platform,
  latestVersion: version.latestVersion,
  minimumVersion: version.minimumVersion,
  inAppUpdate: version.inAppUpdate,
  updateTitle: version.updateTitle,
  updateMessage: version.updateMessage,
  playStoreUrl: version.playStoreUrl,
  releaseNotes: version.releaseNotes.join("\n"),
})

const formatDate = (value: string) => formatDisplayDateTime(value)
const getErrorMessage = (data: unknown, fallback: string) => { const value = data as { message?: string; error?: string; errors?: Array<{ message?: string }> }; return value?.message || value?.error || value?.errors?.[0]?.message || fallback }

export default function AppVersionsPage() {
  const { toast } = useToast()
  const [platformFilter, setPlatformFilter] = useState<"ALL" | Platform>("ALL")
  const [versions, setVersions] = useState<AppVersion[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [detailVersion, setDetailVersion] = useState<AppVersion | null>(null)
  const [editingVersion, setEditingVersion] = useState<AppVersion | null>(null)
  const [form, setForm] = useState<VersionForm>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<AppVersion | null>(null)
  const [deleting, setDeleting] = useState(false)

  const loadVersions = async () => {
    setLoading(true)
    setError("")
    try {
      const query = platformFilter === "ALL" ? "" : `?platform=${platformFilter}`
      const response = await apiFetch(`${API_ROUTES.appVersions.base}${query}`)
      const data: VersionsResponse = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(getErrorMessage(data, "Unable to load app versions"))
      setVersions(Array.isArray(data.data) ? data.data : [])
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to load app versions")
      setVersions([])
    } finally { setLoading(false) }
  }

  useEffect(() => { void loadVersions() }, [platformFilter])

  const summary = useMemo(() => ({
    total: versions.length,
    android: versions.filter((version) => version.platform === "ANDROID").length,
    ios: versions.filter((version) => version.platform === "IOS").length,
    active: versions.filter((version) => version.isActive).length,
  }), [versions])

  const openCreate = () => { setEditingVersion(null); setForm(emptyForm()); setDialogOpen(true) }
  const openEdit = (version: AppVersion) => { setEditingVersion(version); setForm(toForm(version)); setDialogOpen(true) }
  const updateField = <K extends keyof VersionForm>(field: K, value: VersionForm[K]) => setForm((current) => ({ ...current, [field]: value }))

  const saveVersion = async () => {
    const releaseNotes = form.releaseNotes.split("\n").map((note) => note.trim()).filter(Boolean)
    if (!form.latestVersion.trim() || !form.minimumVersion.trim() || !form.updateTitle.trim() || !form.updateMessage.trim() || !form.playStoreUrl.trim() || !releaseNotes.length) {
      toast({ title: "Required fields missing", description: "Complete all fields and add at least one release note.", variant: "destructive" })
      return
    }
    try { new URL(form.playStoreUrl) } catch { toast({ title: "Invalid store URL", description: "Enter an absolute app store URL.", variant: "destructive" }); return }

    setSaving(true)
    try {
      const payload = { latestVersion: form.latestVersion.trim(), minimumVersion: form.minimumVersion.trim(), inAppUpdate: form.inAppUpdate, updateTitle: form.updateTitle.trim(), updateMessage: form.updateMessage.trim(), playStoreUrl: form.playStoreUrl.trim(), releaseNotes }
      const isEdit = Boolean(editingVersion)
      const response = await apiFetch(isEdit ? `${API_ROUTES.appVersions.base}/${encodeURIComponent(editingVersion!.id)}` : API_ROUTES.appVersions.base, {
        method: isEdit ? "PATCH" : "POST",
        body: JSON.stringify(isEdit ? payload : { ...payload, platform: form.platform }),
      })
      const data: MutationResponse = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(getErrorMessage(data, "Unable to save app version"))
      setDialogOpen(false)
      toast({ title: isEdit ? "Version updated" : "Version activated", description: data.message || "App version saved successfully." })
      await loadVersions()
    } catch (requestError) {
      toast({ title: "Unable to save app version", description: requestError instanceof Error ? requestError.message : "Please try again.", variant: "destructive" })
    } finally { setSaving(false) }
  }

  const deleteVersion = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const response = await apiFetch(`${API_ROUTES.appVersions.base}/${encodeURIComponent(deleteTarget.id)}`, { method: "DELETE" })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(getErrorMessage(data, "Unable to delete app version"))
      setDeleteTarget(null)
      toast({ title: "Version deleted", description: getErrorMessage(data, "App version deleted successfully.") })
      await loadVersions()
    } catch (requestError) {
      toast({ title: "Unable to delete app version", description: requestError instanceof Error ? requestError.message : "Please try again.", variant: "destructive" })
    } finally { setDeleting(false) }
  }

  return <div className="space-y-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"><div><h1 className="text-3xl font-bold tracking-tight">App Versions</h1><p className="mt-1 text-muted-foreground">Manage Android and iOS update requirements and release history.</p></div><Button onClick={openCreate}><Plus className="mr-2 h-4 w-4" />Create version</Button></div>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Version records" value={summary.total} /><Stat label="Android history" value={summary.android} /><Stat label="iOS history" value={summary.ios} /><Stat label="Active versions" value={summary.active} /></div>
    <Card><CardHeader><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><CardTitle>Release history</CardTitle><CardDescription>Creating a version activates it and deactivates the previous active version for that platform.</CardDescription></div><div className="flex gap-2"><Select value={platformFilter} onValueChange={(value) => setPlatformFilter(value as "ALL" | Platform)}><SelectTrigger className="w-36"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ALL">All platforms</SelectItem><SelectItem value="ANDROID">Android</SelectItem><SelectItem value="IOS">iOS</SelectItem></SelectContent></Select><Button variant="outline" size="icon" onClick={() => void loadVersions()} aria-label="Refresh app versions"><RefreshCw className="h-4 w-4" /></Button></div></div></CardHeader><CardContent>
      {loading ? <div className="flex min-h-64 items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div> : error ? <div className="py-12 text-center"><p className="text-sm text-destructive">{error}</p><Button className="mt-4" variant="outline" onClick={() => void loadVersions()}>Retry</Button></div> : versions.length === 0 ? <div className="py-14 text-center"><Smartphone className="mx-auto h-10 w-10 text-muted-foreground" /><h2 className="mt-3 font-semibold">No app versions found</h2><p className="mt-1 text-sm text-muted-foreground">Create the first active version for Android or iOS.</p></div> : <div className="overflow-x-auto rounded-xl border"><Table><TableHeader><TableRow><TableHead>Platform</TableHead><TableHead>Latest / Minimum</TableHead><TableHead>Update</TableHead><TableHead>Release notes</TableHead><TableHead>Updated</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader><TableBody>{versions.map((version) => <TableRow key={version.id}><TableCell><div className="flex items-center gap-2"><Smartphone className="h-4 w-4 text-muted-foreground" /><span className="font-medium">{version.platform === "ANDROID" ? "Android" : "iOS"}</span>{version.isActive && <Badge>Active</Badge>}</div></TableCell><TableCell><p className="font-medium">{version.latestVersion}</p><p className="text-xs text-muted-foreground">Minimum {version.minimumVersion}</p></TableCell><TableCell><p className="font-medium">{version.updateTitle}</p><p className="max-w-xs truncate text-xs text-muted-foreground" title={version.updateMessage}>{version.inAppUpdate ? "In-app update" : "Store update"} · {version.updateMessage}</p></TableCell><TableCell>{version.releaseNotes.length} note{version.releaseNotes.length === 1 ? "" : "s"}</TableCell><TableCell className="whitespace-nowrap text-sm">{formatDate(version.updatedAt)}</TableCell><TableCell><div className="flex justify-end gap-1"><Button variant="ghost" size="icon" onClick={() => setDetailVersion(version)} aria-label="View version"><Eye className="h-4 w-4" /></Button><Button variant="ghost" size="icon" onClick={() => openEdit(version)} aria-label="Edit version"><Edit className="h-4 w-4" /></Button><Button variant="ghost" size="icon" className="text-destructive" onClick={() => setDeleteTarget(version)} aria-label="Delete version"><Trash2 className="h-4 w-4" /></Button></div></TableCell></TableRow>)}</TableBody></Table></div>}
    </CardContent></Card>
    <Dialog open={dialogOpen} onOpenChange={(open) => !saving && setDialogOpen(open)}><DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto"><DialogHeader><DialogTitle>{editingVersion ? "Update app version" : "Create app version"}</DialogTitle><DialogDescription>{editingVersion ? "Platform and active state are fixed after creation; update only release content." : "Saving makes this version active for its platform and deactivates the previous active record."}</DialogDescription></DialogHeader><div className="grid gap-4 sm:grid-cols-2">{!editingVersion && <Field label="Platform *"><Select value={form.platform} onValueChange={(value) => updateField("platform", value as Platform)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ANDROID">Android</SelectItem><SelectItem value="IOS">iOS</SelectItem></SelectContent></Select></Field>}<Field label="Latest Version *"><Input placeholder="1.5.0" value={form.latestVersion} onChange={(event) => updateField("latestVersion", event.target.value)} /></Field><Field label="Minimum Version *"><Input placeholder="1.4.0" value={form.minimumVersion} onChange={(event) => updateField("minimumVersion", event.target.value)} /></Field><Field label="Store URL *" className={editingVersion ? "sm:col-span-2" : ""}><Input type="url" value={form.playStoreUrl} onChange={(event) => updateField("playStoreUrl", event.target.value)} /></Field><Field label="Update Title *" className="sm:col-span-2"><Input value={form.updateTitle} onChange={(event) => updateField("updateTitle", event.target.value)} /></Field><Field label="Update Message *" className="sm:col-span-2"><Textarea rows={3} value={form.updateMessage} onChange={(event) => updateField("updateMessage", event.target.value)} /></Field><Field label="Release Notes * (one per line)" className="sm:col-span-2"><Textarea rows={5} value={form.releaseNotes} onChange={(event) => updateField("releaseNotes", event.target.value)} placeholder={"Bug fixes\nPerformance improvements"} /></Field><div className="flex items-center justify-between rounded-lg border p-3 sm:col-span-2"><div><Label htmlFor="in-app-update">In-app update</Label><p className="mt-1 text-xs text-muted-foreground">Enable the in-app update prompt for this active version.</p></div><Switch id="in-app-update" checked={form.inAppUpdate} onCheckedChange={(checked) => updateField("inAppUpdate", checked)} /></div></div><DialogFooter><Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>Cancel</Button><Button onClick={() => void saveVersion()} disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{editingVersion ? "Save changes" : "Create & activate"}</Button></DialogFooter></DialogContent></Dialog>
    <Dialog open={!!detailVersion} onOpenChange={(open) => !open && setDetailVersion(null)}><DialogContent className="max-w-2xl">{detailVersion && <><DialogHeader><DialogTitle>{detailVersion.platform === "ANDROID" ? "Android" : "iOS"} {detailVersion.latestVersion}</DialogTitle><DialogDescription>{detailVersion.isActive ? "Currently active" : "Inactive version history"}</DialogDescription></DialogHeader><div className="grid gap-4 sm:grid-cols-2"><Detail label="Minimum version" value={detailVersion.minimumVersion} /><Detail label="Update type" value={detailVersion.inAppUpdate ? "In-app update" : "Store update"} /><Detail label="Update title" value={detailVersion.updateTitle} /><Detail label="Last updated" value={formatDate(detailVersion.updatedAt)} /></div><Detail label="Store URL" value={detailVersion.playStoreUrl} /><Detail label="Update message" value={detailVersion.updateMessage} /><div><p className="mb-2 text-sm font-medium">Release notes</p><ul className="space-y-2 rounded-xl border p-4 text-sm">{detailVersion.releaseNotes.map((note, index) => <li key={`${note}-${index}`} className="flex gap-2"><span>•</span><span>{note}</span></li>)}</ul></div></>}</DialogContent></Dialog>
    <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && !deleting && setDeleteTarget(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete app version?</AlertDialogTitle><AlertDialogDescription>{deleteTarget ? `Delete ${deleteTarget.platform === "ANDROID" ? "Android" : "iOS"} ${deleteTarget.latestVersion}? This will not reactivate older version history.` : ""}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={deleting} onClick={(event) => { event.preventDefault(); void deleteVersion() }}>{deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Delete version</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>
}

function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) { return <div className={`space-y-2 ${className}`}><Label>{label}</Label>{children}</div> }
function Stat({ label, value }: { label: string; value: number }) { return <Card><CardContent className="p-5"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-bold">{value}</p></CardContent></Card> }
function Detail({ label, value }: { label: string; value: string }) { return <div className="rounded-xl border p-3"><p className="text-xs font-medium uppercase text-muted-foreground">{label}</p><p className="mt-1 break-words text-sm">{value}</p></div> }
