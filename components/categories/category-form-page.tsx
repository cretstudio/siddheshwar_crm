"use client"

import { type FormEvent, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { ArrowLeft, ImageIcon, Loader2, Plus, Trash2, Upload, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { apiFetch, apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { uploadMediaFile } from "@/lib/media-upload"
import { compressImageToWebP } from "@/lib/image-compression"
import { useToast } from "@/hooks/use-toast"

type SubCategoryForm = { id?: string; name: string; metaTitle: string; metaDescription: string; mediaId?: string; imageUrl?: string }
type CategoryForm = { name: string; description: string; metaTitle: string; metaDescription: string; mediaId: string; imageUrl: string; subCategories: SubCategoryForm[]; focusKeywords: string; removedSubCategoryIds: string[] }

const parseFocusKeywords = (value: string) =>
  Array.from(new Set(value.split(",").map((keyword) => keyword.trim()).filter(Boolean)))

const emptyForm = (): CategoryForm => ({ name: "", description: "", metaTitle: "", metaDescription: "", mediaId: "", imageUrl: "", subCategories: [], focusKeywords: "", removedSubCategoryIds: [] })

interface ImageUploadZoneProps {
  label: string
  imageUrl?: string
  uploading: boolean
  onUpload: (file: File) => void
  onRemove?: () => void
}

function ImageUploadZone({ label, imageUrl, uploading, onUpload, onRemove }: ImageUploadZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <div className="flex items-center gap-3 rounded-lg border border-dashed p-3 transition-colors hover:border-primary/50 hover:bg-muted/30">
      <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
        {imageUrl ? (
          <>
            <img src={imageUrl} alt={label} className="h-full w-full object-cover" />
            {onRemove && (
              <button
                type="button"
                onClick={onRemove}
                className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-destructive-foreground shadow-sm transition-transform hover:scale-110"
                aria-label={`Remove ${label}`}
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </>
        ) : (
          <ImageIcon className="h-5 w-5 text-muted-foreground/50" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <Button type="button" variant="outline" size="sm" asChild disabled={uploading}>
          <label htmlFor={`image-${label}`} className="cursor-pointer gap-1.5">
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            {uploading ? "Uploading..." : imageUrl ? "Replace image" : "Choose image"}
          </label>
        </Button>
        <input
          ref={inputRef}
          id={`image-${label}`}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          disabled={uploading}
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) onUpload(file)
            event.target.value = ""
          }}
        />
        <p className="mt-1 text-xs text-muted-foreground">JPG, PNG or WebP</p>
      </div>
    </div>
  )
}

export function CategoryFormPage({ mode }: { mode: "create" | "edit" }) {
  const router = useRouter()
  const params = useParams<{ id: string }>()
  const { toast } = useToast()
  const categoryId = Array.isArray(params.id) ? params.id[0] : params.id
  const [form, setForm] = useState<CategoryForm>(emptyForm)
  const [loading, setLoading] = useState(mode === "edit")
  const [saving, setSaving] = useState(false)
  const [uploadingCategoryImage, setUploadingCategoryImage] = useState(false)
  const [uploadingSubcategoryIndex, setUploadingSubcategoryIndex] = useState<number | null>(null)

  useEffect(() => {
    if (mode !== "edit" || !categoryId) return
    let active = true

    const loadCategory = async () => {
      try {
        const response = await apiFetchDeduped(`${API_ROUTES.categories.base}/${encodeURIComponent(categoryId)}`)
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data?.message || data?.error || "Failed to load category")
        const category = data.category || data.data || data
        if (!active) return
        setForm({
          name: category.name || "",
          description: category.description || "",
          metaTitle: category.metaTitle || "",
          metaDescription: category.metaDescription || "",
          mediaId: category.mediaId || "",
          imageUrl: category.imageUrl || category.mediaUrl || "",
          focusKeywords: Array.isArray(category.focusKeywords)
            ? category.focusKeywords.join(", ")
            : Array.isArray(category.seo?.focusKeywords)
              ? category.seo.focusKeywords.join(", ")
              : category.focusKeywords || category.seo?.focusKeywords || "",
          removedSubCategoryIds: [],
          subCategories: Array.isArray(category.subCategories)
            ? category.subCategories.map((sub: Record<string, unknown>) => ({
                id: sub.id as string | undefined,
                name: (sub.name as string) || "",
                metaTitle: (sub.metaTitle as string) || "",
                metaDescription: (sub.metaDescription as string) || "",
                mediaId: (sub.mediaId as string) || "",
                imageUrl: (sub.imageUrl as string) || (sub.mediaUrl as string) || "",
              }))
            : [],
        })
      } catch (error) {
        toast({ title: "Unable to load category", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" })
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadCategory()
    return () => { active = false }
  }, [categoryId, mode, toast])

  const uploadCategoryImage = async (file: File) => {
    setUploadingCategoryImage(true)
    try {
      const uploaded = await uploadMediaFile(await compressImageToWebP(file))
      setForm((current) => ({ ...current, mediaId: uploaded.mediaId, imageUrl: uploaded.publicUrl }))
      toast({ title: "Image uploaded", description: "Category image is ready." })
    } catch (error) {
      toast({ title: "Unable to upload image", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" })
    } finally {
      setUploadingCategoryImage(false)
    }
  }

  const uploadSubcategoryImage = async (index: number, file: File) => {
    setUploadingSubcategoryIndex(index)
    try {
      const uploaded = await uploadMediaFile(await compressImageToWebP(file))
      setForm((current) => ({
        ...current,
        subCategories: current.subCategories.map((item, i) => i === index ? { ...item, mediaId: uploaded.mediaId, imageUrl: uploaded.publicUrl } : item),
      }))
      toast({ title: "Image uploaded", description: "Subcategory image is ready." })
    } catch (error) {
      toast({ title: "Unable to upload image", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" })
    } finally {
      setUploadingSubcategoryIndex(null)
    }
  }

  const removeSubcategory = (index: number) => {
    setForm((current) => {
      const removed = current.subCategories[index]
      return {
        ...current,
        subCategories: current.subCategories.filter((_, i) => i !== index),
        removedSubCategoryIds: removed?.id && mode === "edit" && !current.removedSubCategoryIds.includes(removed.id)
          ? [...current.removedSubCategoryIds, removed.id]
          : current.removedSubCategoryIds,
      }
    })
  }

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!form.name.trim()) return

    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        metaTitle: form.metaTitle.trim(),
        metaDescription: form.metaDescription.trim(),
        focusKeywords: parseFocusKeywords(form.focusKeywords),
        mediaId: form.mediaId || undefined,
        subCategories: form.subCategories
          .filter((subcategory) => subcategory.name.trim())
          .map((subcategory) => ({
            ...(mode === "edit" && subcategory.id ? { id: subcategory.id } : {}),
            name: subcategory.name.trim(),
            metaTitle: subcategory.metaTitle.trim(),
            metaDescription: subcategory.metaDescription.trim(),
            mediaId: subcategory.mediaId || undefined,
          })),
        ...(mode === "edit" && form.removedSubCategoryIds.length ? { removedSubCategoryIds: form.removedSubCategoryIds } : {}),
      }
      const response = await apiFetch(
        mode === "edit" ? `${API_ROUTES.categories.base}/${encodeURIComponent(categoryId)}` : API_ROUTES.categories.base,
        { method: mode === "edit" ? "PATCH" : "POST", body: JSON.stringify(payload) },
      )
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data?.message || data?.error || "Failed to save category")

      toast({ title: "Success", description: mode === "edit" ? "Category updated successfully." : "Category created successfully." })
      router.push("/categories")
      router.refresh()
    } catch (error) {
      toast({ title: "Unable to save category", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" })
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="flex min-h-[420px] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>

  return (
    <div className="w-full">
      <form className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 pb-24" onSubmit={save}>
        <div className="flex items-center gap-3">
          <Button type="button" size="icon" variant="outline" asChild>
            <Link href="/categories" aria-label="Back to categories"><ArrowLeft className="h-4 w-4" /></Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{mode === "edit" ? "Edit Category" : "Add Category"}</h1>
            <p className="text-sm text-muted-foreground">Category details and subcategories.</p>
          </div>
        </div>

        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-5">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle>Category Details</CardTitle>
                <CardDescription>Name and description shown across category surfaces.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="category-name">Name *</Label>
                  <Input id="category-name" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="category-description">Description</Label>
                  <Textarea id="category-description" value={form.description} rows={4} className="min-h-28 resize-y" onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="category-meta-title">Meta Title</Label>
                  <Input id="category-meta-title" value={form.metaTitle} onChange={(event) => setForm((current) => ({ ...current, metaTitle: event.target.value }))} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="category-meta-description">Meta Description</Label>
                  <Textarea id="category-meta-description" value={form.metaDescription} rows={3} className="resize-y" onChange={(event) => setForm((current) => ({ ...current, metaDescription: event.target.value }))} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="category-focus-keywords">Focus Keywords</Label>
                  <Input
                    id="category-focus-keywords"
                    value={form.focusKeywords}
                    placeholder="e.g. pearl necklaces, bridal pearl jewellery"
                    onChange={(event) => setForm((current) => ({ ...current, focusKeywords: event.target.value }))}
                  />
                  <p className="text-xs text-muted-foreground">Separate keywords with commas.</p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle>Subcategories</CardTitle>
                    <CardDescription>Optional product grouping inside this category.</CardDescription>
                  </div>
                  <Button type="button" size="sm" variant="outline" onClick={() => setForm((current) => ({ ...current, subCategories: [...current.subCategories, { name: "", metaTitle: "", metaDescription: "", mediaId: "", imageUrl: "" }] }))}>
                    <Plus className="h-4 w-4" />Add subcategory
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {form.subCategories.length ? (
                  <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
                    {form.subCategories.map((subcategory, index) => (
                      <div key={subcategory.id || `new-subcategory-${index}`} className="space-y-3 rounded-lg border p-3">
                        <div className="flex items-center gap-2">
                          <Input
                            aria-label={`Subcategory ${index + 1} name`}
                            value={subcategory.name}
                            placeholder="Subcategory name"
                            onChange={(event) => setForm((current) => ({
                              ...current,
                              subCategories: current.subCategories.map((item, i) => i === index ? { ...item, name: event.target.value } : item),
                            }))}
                          />
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="shrink-0 text-destructive"
                            aria-label="Remove subcategory"
                            onClick={() => removeSubcategory(index)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                        <ImageUploadZone
                          label={`Subcategory ${index + 1}`}
                          imageUrl={subcategory.imageUrl}
                          uploading={uploadingSubcategoryIndex === index}
                          onUpload={(file) => uploadSubcategoryImage(index, file)}
                          onRemove={() => setForm((current) => ({
                            ...current,
                            subCategories: current.subCategories.map((item, i) => i === index ? { ...item, mediaId: "", imageUrl: "" } : item),
                          }))}
                        />
                        <Input
                          aria-label={`Subcategory ${index + 1} meta title`}
                          value={subcategory.metaTitle}
                          placeholder="Meta title"
                          onChange={(event) => setForm((current) => ({
                            ...current,
                            subCategories: current.subCategories.map((item, i) => i === index ? { ...item, metaTitle: event.target.value } : item),
                          }))}
                        />
                        <Input
                          aria-label={`Subcategory ${index + 1} meta description`}
                          value={subcategory.metaDescription}
                          placeholder="Meta description"
                          onChange={(event) => setForm((current) => ({
                            ...current,
                            subCategories: current.subCategories.map((item, i) => i === index ? { ...item, metaDescription: event.target.value } : item),
                          }))}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-md border border-dashed px-3 py-8 text-center text-sm text-muted-foreground">No subcategories added.</p>
                )}
              </CardContent>
            </Card>
          </div>

          <aside className="space-y-5">
            <Card className="xl:sticky xl:top-4">
              <CardHeader className="pb-3">
                <CardTitle>Category Image</CardTitle>
                <CardDescription>Use a clear image that represents this category.</CardDescription>
              </CardHeader>
              <CardContent>
                <ImageUploadZone
                  label="Category"
                  imageUrl={form.imageUrl}
                  uploading={uploadingCategoryImage}
                  onUpload={uploadCategoryImage}
                  onRemove={() => setForm((current) => ({ ...current, mediaId: "", imageUrl: "" }))}
                />
              </CardContent>
            </Card>
          </aside>
        </div>

        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 border-t bg-background/95 py-3 backdrop-blur">
          <Button type="button" size="sm" variant="outline" asChild><Link href="/categories">Cancel</Link></Button>
          <Button type="submit" size="sm" disabled={saving || uploadingCategoryImage || uploadingSubcategoryIndex !== null}>
            {saving ? <><Loader2 className="h-4 w-4 animate-spin" />Saving...</> : "Save"}
          </Button>
        </div>
      </form>
    </div>
  )
}
