"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { FormEvent, useEffect, useState } from "react"
import { ArrowLeft, ImagePlus, Loader2, Save, X } from "lucide-react"
import { API_ROUTES } from "@/lib/api-routes"
import { apiFetch, apiFetchDeduped } from "@/lib/api-client"
import { fetchAllPages } from "@/lib/fetch-all-pages"
import { uploadMediaFile } from "@/lib/media-upload"
import { useToast } from "@/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  HEADER_NAVIGATION_TYPE_OPTIONS,
  HeaderNavigationItem,
  HeaderNavigationType,
} from "../header-navigation-data"

type Option = { id: string; name: string }

export function HeaderNavigationForm({ item }: { item?: HeaderNavigationItem }) {
  const editing = Boolean(item?.id)
  const { toast } = useToast()
  const router = useRouter()
  const [type, setType] = useState<HeaderNavigationType>(item?.type || "CATEGORY")
  const [categoryId, setCategoryId] = useState(item?.categoryId || "")
  const [collectionId, setCollectionId] = useState(item?.collectionId || "")
  const [label, setLabel] = useState(item?.label || "")
  const [customUrl, setCustomUrl] = useState(item?.customUrl || "")
  const [imageUrl, setImageUrl] = useState(item?.imageUrl || "")
  const [isVisible, setIsVisible] = useState(item?.isVisible ?? true)
  const [openInNewTab, setOpenInNewTab] = useState(item?.openInNewTab ?? false)
  const [categoryOptions, setCategoryOptions] = useState<Option[]>([])
  const [collectionOptions, setCollectionOptions] = useState<Option[]>([])
  const [optionsLoading, setOptionsLoading] = useState(true)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    let active = true
    const loadOptions = async () => {
      setOptionsLoading(true)
      try {
        const [allCategoryOptions, allCollectionOptions] = await Promise.all([
          fetchAllPages<Option>(async (page) => {
            const response = await apiFetchDeduped(
              `${API_ROUTES.categories.base}?${new URLSearchParams({
                page: String(page),
                itemPerPage: "100",
                sortBy: "createdAt",
                order: "desc",
              })}`,
            )
            const data = await response.json().catch(() => ({}))
            if (!response.ok) throw new Error("Failed to load categories")
            return {
              items: (Array.isArray(data.categories) ? data.categories : [])
                .filter((option: { id?: string }) => Boolean(option.id))
                .map((option: { id: string; name?: string }) => ({ id: option.id, name: option.name || "Unnamed category" })),
              pages: Math.max(1, Number(data.pages) || 1),
            }
          }),
          fetchAllPages<Option>(async (page) => {
            const response = await apiFetchDeduped(
              `${API_ROUTES.collections.base}/list?${new URLSearchParams({
                page: String(page),
                limit: "100",
                sortBy: "a_to_z",
                status: "active",
              })}`,
            )
            const data = await response.json().catch(() => ({}))
            if (!response.ok) throw new Error("Failed to load categories or collections")
            return {
              items: (Array.isArray(data.collections) ? data.collections : [])
                .filter((option: { id?: string }) => Boolean(option.id))
                .map((option: { id: string; name?: string }) => ({
                  id: option.id,
                  name: option.name || "Unnamed collection",
                })),
              pages: Math.max(1, Number(data.pagination?.totalPages ?? data.pages) || 1),
            }
          }),
        ])
        if (active) {
          setCategoryOptions(Array.from(new Map(allCategoryOptions.map((option) => [option.id, option])).values()))
          setCollectionOptions(
            Array.from(new Map(allCollectionOptions.map((option) => [option.id, option])).values()),
          )
        }
      } catch (error) {
        if (active)
          toast({
            title: "Unable to load options",
            description: error instanceof Error ? error.message : "Please try again.",
            variant: "destructive",
          })
      } finally {
        if (active) setOptionsLoading(false)
      }
    }
    void loadOptions()
    return () => {
      active = false
    }
  }, [toast])

  const updateType = (nextType: HeaderNavigationType) => {
    setType(nextType)
    if (nextType === "CATEGORY") setCollectionId("")
    if (nextType === "COLLECTION") setCategoryId("")
    if (nextType === "CUSTOM") {
      setCategoryId("")
      setCollectionId("")
    }
  }

  const uploadImage = async (file?: File) => {
    if (!file) return
    setUploadingImage(true)
    try {
      const uploaded = await uploadMediaFile(file)
      setImageUrl(uploaded.publicUrl)
    } catch (error) {
      toast({
        title: "Image upload failed",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setUploadingImage(false)
    }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    if (type === "CATEGORY" && !categoryId) nextErrors.categoryId = "Select a category"
    if (type === "COLLECTION" && !collectionId) nextErrors.collectionId = "Select a collection"
    if (type === "CUSTOM") {
      if (!label.trim()) nextErrors.label = "Label is required for custom items"
      if (!customUrl.trim()) nextErrors.customUrl = "Link is required for custom items"
      else if (!customUrl.trim().startsWith("/") && !/^https?:\/\//i.test(customUrl.trim()))
        nextErrors.customUrl = "Link must start with / or http(s)://"
    }
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    // displayOrder is intentionally omitted: position is owned by the drag and
    // drop reorder dialog, and the API appends new items to the end.
    const base: Record<string, unknown> = {
      type,
      isVisible,
      openInNewTab,
      ...(imageUrl ? { imageUrl } : { imageUrl: null }),
    }
    if (type === "CATEGORY") {
      base.categoryId = categoryId
      base.label = label.trim() || null
    } else if (type === "COLLECTION") {
      base.collectionId = collectionId
      base.label = label.trim() || null
    } else {
      base.label = label.trim()
      base.customUrl = customUrl.trim()
    }

    setSaving(true)
    try {
      const url = editing
        ? `${API_ROUTES.headerNavigation.base}/${encodeURIComponent(item!.id)}`
        : API_ROUTES.headerNavigation.base
      const response = await apiFetch(url, {
        method: editing ? "PATCH" : "POST",
        body: JSON.stringify(base),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok)
        throw new Error(data?.message || data?.error || "Failed to save navigation item")
      toast({
        title: editing ? "Navigation item updated" : "Navigation item created",
      })
      router.push("/page-builder/header-navigation")
    } catch (error) {
      toast({
        title: "Unable to save navigation item",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="w-full space-y-5 pb-10">
      <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b bg-background/95 py-3 backdrop-blur">
        <div>
          <Button variant="ghost" size="sm" asChild className="-ml-3">
            <Link href="/page-builder/header-navigation">
              <ArrowLeft className="h-4 w-4" />
              Header Navigation
            </Link>
          </Button>
          <h1 className="text-3xl font-bold">
            {editing ? "Edit Navigation Item" : "Add Navigation Item"}
          </h1>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link href="/page-builder/header-navigation">Cancel</Link>
          </Button>
          <Button type="submit" disabled={saving || uploadingImage || optionsLoading}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {editing ? "Save Changes" : "Create Item"}
          </Button>
        </div>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Navigation Item</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-2">
            <Label>Type *</Label>
            <Select value={type} onValueChange={(value) => updateType(value as HeaderNavigationType)}>
              <SelectTrigger className="md:max-w-sm">
                <SelectValue placeholder="Select type" />
              </SelectTrigger>
              <SelectContent>
                {HEADER_NAVIGATION_TYPE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {type === "CATEGORY" && (
            <div className="grid gap-2">
              <Label>Category *</Label>
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger className="md:max-w-sm">
                  <SelectValue placeholder={optionsLoading ? "Loading categories..." : "Select a category"} />
                </SelectTrigger>
                <SelectContent>
                  {categoryOptions.map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.categoryId && <p className="text-xs text-destructive">{errors.categoryId}</p>}
            </div>
          )}

          {type === "COLLECTION" && (
            <div className="grid gap-2">
              <Label>Collection *</Label>
              <Select value={collectionId} onValueChange={setCollectionId}>
                <SelectTrigger className="md:max-w-sm">
                  <SelectValue placeholder={optionsLoading ? "Loading collections..." : "Select a collection"} />
                </SelectTrigger>
                <SelectContent>
                  {collectionOptions.map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.collectionId && <p className="text-xs text-destructive">{errors.collectionId}</p>}
            </div>
          )}

          <div className="grid gap-2">
            <Label>
              {type === "CATEGORY" || type === "COLLECTION" ? "Label override" : "Label *"}
            </Label>
            <Input
              value={label}
              placeholder={type === "CUSTOM" ? "New Arrivals" : "Leaf blank to use the source name"}
              onChange={(event) => setLabel(event.target.value)}
            />
            {type === "CATEGORY" || type === "COLLECTION" ? (
              <p className="text-xs text-muted-foreground">
                Optional override. Leave empty to show the {type === "CATEGORY" ? "category" : "collection"} name.
              </p>
            ) : null}
            {errors.label && <p className="text-xs text-destructive">{errors.label}</p>}
          </div>

          {type === "CUSTOM" && (
            <div className="grid gap-2">
              <Label>Link *</Label>
              <Input
                value={customUrl}
                placeholder="/new-arrivals or https://example.com"
                onChange={(event) => setCustomUrl(event.target.value)}
              />
              {errors.customUrl && <p className="text-xs text-destructive">{errors.customUrl}</p>}
            </div>
          )}

          <div className="grid gap-2">
            <Label>Image override</Label>
            <div className="flex items-center gap-3 rounded-lg border border-dashed p-3">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
                {imageUrl ? (
                  <img src={imageUrl} alt="Navigation item preview" className="h-full w-full object-cover" />
                ) : (
                  <ImagePlus className="h-5 w-5 text-muted-foreground" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <Button type="button" size="sm" variant="outline" asChild disabled={uploadingImage}>
                  <label htmlFor="header-navigation-image" className="cursor-pointer gap-1.5">
                    {uploadingImage ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
                    {uploadingImage ? "Uploading..." : imageUrl ? "Replace image" : "Choose image"}
                  </label>
                </Button>
                <input
                  id="header-navigation-image"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  disabled={uploadingImage}
                  onChange={(event) => {
                    void uploadImage(event.target.files?.[0])
                    event.target.value = ""
                  }}
                />
              </div>
              {imageUrl && (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={() => setImageUrl("")}
                  aria-label="Remove navigation image"
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Optional. Leave empty to use the source&apos;s image on the customer Website.
            </p>
          </div>

          <div className="grid gap-2">
            <Label>Position in header</Label>
            <p className="text-sm text-muted-foreground">
              {editing
                ? "Set from the Reorder dialog on the Header Navigation list, not here."
                : "New items are added to the end. Use Reorder on the Header Navigation list to change the sequence."}
            </p>
          </div>

          <div className="flex items-center justify-between rounded-lg border p-4">
            <div>
              <Label>Visible</Label>
              <p className="text-xs text-muted-foreground">
                Show this item in the Website header navigation.
              </p>
            </div>
            <Switch checked={isVisible} onCheckedChange={setIsVisible} />
          </div>

          <div className="flex items-center justify-between rounded-lg border p-4">
            <div>
              <Label>Open in new tab</Label>
              <p className="text-xs text-muted-foreground">
                Open the link in a new browser tab.
              </p>
            </div>
            <Switch checked={openInNewTab} onCheckedChange={setOpenInNewTab} />
          </div>
        </CardContent>
      </Card>
    </form>
  )
}
