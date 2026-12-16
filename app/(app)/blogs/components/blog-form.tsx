"use client"

import { ChangeEvent, FormEvent, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, ImageIcon, Loader2, Save, X } from "lucide-react"

import { Blog, slugify } from "../blog-data"
import { BlogStatusBadge } from "./blog-status-badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { RichTextEditor } from "@/components/ui/rich-text-editor"
import { useToast } from "@/hooks/use-toast"
import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { uploadMediaFile } from "@/lib/media-upload"

const emptyBlog: Blog = {
  id: "",
  title: "",
  slug: "",
  shortDescription: "",
  metaTitle: "",
  metaDescription: "",
  coverImage: "",
  mediaIds: [],
  imageUrls: [],
  content: "",
  relatedProducts: [],
  publishDate: "",
  isActive: true,
}

export function BlogForm({ mode, blog }: { mode: "add" | "edit"; blog?: Blog }) {
  const router = useRouter()
  const { toast } = useToast()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [isUploadingImages, setIsUploadingImages] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [form, setForm] = useState<Blog>(blog || emptyBlog)

  const updateForm = <K extends keyof Blog>(key: K, value: Blog[K]) => {
    setForm((current) => ({
      ...current,
      [key]: value,
      ...(key === "title" ? { slug: slugify(String(value)) } : {}),
    }))
    setErrors((current) => ({ ...current, [key]: "" }))
  }

  const validate = () => {
    const nextErrors: Record<string, string> = {}
    if (!form.title.trim()) nextErrors.title = "Blog title is required."
    if (!form.coverImage.trim() || (mode === "add" && !form.mediaIds.length)) nextErrors.coverImage = "At least one blog image is required."
    if (!form.content.trim()) nextErrors.content = "Blog content is required."
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const uploadBlogImage = async (file: File) => {
    const uploaded = await uploadMediaFile(file)
    const imageUrl = uploaded.publicUrl || URL.createObjectURL(uploaded.file)
    setForm((current) => ({
      ...current,
      mediaIds: current.mediaIds.includes(uploaded.mediaId)
        ? current.mediaIds
        : [...current.mediaIds, uploaded.mediaId],
      imageUrls: [...current.imageUrls, imageUrl],
      coverImage: current.coverImage || imageUrl,
    }))
    return imageUrl
  }

  const handleCoverChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || [])
    if (!files.length) return
    setIsUploadingImages(true)
    try {
      for (const file of files) await uploadBlogImage(file)
    } catch (error) {
      toast({ title: "Image upload failed", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" })
    } finally {
      setIsUploadingImages(false)
      event.target.value = ""
    }
  }

  const uploadEditorImage = async (file: File) => {
    setIsUploadingImages(true)
    try {
      return await uploadBlogImage(file)
    } catch (error) {
      toast({ title: "Editor image upload failed", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" })
      throw error
    } finally {
      setIsUploadingImages(false)
    }
  }

  const removeBlogImage = (index: number) => {
    setForm((current) => {
      const imageUrls = current.imageUrls.filter((_, imageIndex) => imageIndex !== index)
      const mediaIds = current.mediaIds.filter((_, mediaIndex) => mediaIndex !== index)
      return {
        ...current,
        imageUrls,
        mediaIds,
        coverImage: imageUrls[0] || "",
      }
    })
  }

  const saveBlog = async () => {
    if (isUploadingImages) return
    if (!validate()) return
    setIsSaving(true)

    try {
      if (mode === "add") {
        const payload = {
          title: form.title.trim(),
          subtitle: form.shortDescription.trim(),
          ...(form.metaTitle.trim() ? { metaTitle: form.metaTitle.trim() } : {}),
          ...(form.metaDescription.trim() ? { metaDescription: form.metaDescription.trim() } : {}),
          ...(form.content.trim() ? { content: form.content } : {}),
          ...(form.mediaIds.length ? { mediaIds: form.mediaIds } : {}),
          isActive: true,
        }

        const response = await apiFetch(API_ROUTES.blogs.base, {
          method: "POST",
          body: JSON.stringify(payload),
        })
        const data = await response.json().catch(() => ({}))

        if (!response.ok) {
          throw new Error(data?.message || data?.error || "Failed to save blog")
        }
      } else {
        const payload = {
          ...(form.title !== blog?.title ? { title: form.title.trim() } : {}),
          ...(form.shortDescription !== blog?.shortDescription ? { subtitle: form.shortDescription.trim() } : {}),
          ...(form.metaTitle !== blog?.metaTitle ? { metaTitle: form.metaTitle.trim() || null } : {}),
          ...(form.metaDescription !== blog?.metaDescription ? { metaDescription: form.metaDescription.trim() || null } : {}),
          ...(form.content !== blog?.content && form.content.trim() ? { content: form.content } : {}),
          ...(form.mediaIds.join(",") !== (blog?.mediaIds || []).join(",") && form.mediaIds.length ? { mediaIds: form.mediaIds } : {}),
          ...(form.isActive !== blog?.isActive ? { isActive: form.isActive } : {}),
        }

        const response = await apiFetch(`${API_ROUTES.blogs.base}/${encodeURIComponent(form.id)}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        })
        const data = await response.json().catch(() => ({}))

        if (!response.ok) {
          throw new Error(data?.message || data?.error || "Failed to update blog")
        }
      }

      toast({
        title: "Success",
        description: "Blog saved successfully.",
      })
      router.push("/blogs")
    } catch (error) {
      toast({
        title: "Unable to save blog",
        description: error instanceof Error ? error.message : "Failed to save blog",
        variant: "destructive",
      })
    } finally {
      setIsSaving(false)
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    saveBlog()
  }

  const FieldError = ({ name }: { name: string }) =>
    errors[name] ? <p className="text-xs font-medium text-destructive">{errors[name]}</p> : null

  return (
    <form onSubmit={handleSubmit} className="min-h-[calc(100vh-7rem)] w-full space-y-6">
      <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b bg-background/95 pb-4 backdrop-blur">
        <div className="space-y-1">
          <Button asChild variant="ghost" size="sm" className="-ml-3">
            <Link href="/blogs">
              <ArrowLeft className="h-4 w-4" />
              Blog Management
            </Link>
          </Button>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold">{mode === "add" ? "Add Blog" : "Edit Blog"}</h1>
            {mode === "edit" && <BlogStatusBadge isActive={form.isActive} />}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline">
            <Link href="/blogs">Cancel</Link>
          </Button>
          <Button type="submit" disabled={isSaving || isUploadingImages}>
            {isSaving || isUploadingImages ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {isUploadingImages ? "Uploading image" : "Save Blog"}
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(320px,1fr)]">
        <div className="space-y-6">
          <Card className="rounded-xl border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle>Basic Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="title">Blog Title *</Label>
                <Input
                  id="title"
                  value={form.title}
                  onChange={(event) => updateForm("title", event.target.value)}
                  className={errors.title ? "border-destructive" : ""}
                />
                <FieldError name="title" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="shortDescription">Short Description</Label>
                <Textarea
                  id="shortDescription"
                  value={form.shortDescription}
                  onChange={(event) => updateForm("shortDescription", event.target.value)}
                  rows={3}
                  className={errors.shortDescription ? "border-destructive" : ""}
                />
                <FieldError name="shortDescription" />
              </div>
              <div className="space-y-2">
                <Label>Blog Content *</Label>
                <RichTextEditor
                  value={form.content}
                  onChange={(value) => updateForm("content", value)}
                  onImageUpload={uploadEditorImage}
                  editorClassName="min-h-[calc(100vh-25rem)]"
                  aria-label="Blog content"
                />
                <FieldError name="content" />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="rounded-xl border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle>Blog Images *</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <input ref={fileInputRef} type="file" multiple accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" className="hidden" disabled={isUploadingImages} onChange={(event) => void handleCoverChange(event)} />
              <div className="relative">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploadingImages}
                className={`flex aspect-[16/10] w-full items-center justify-center overflow-hidden rounded-xl border border-dashed bg-slate-50 ${
                  errors.coverImage ? "border-destructive" : "border-slate-300"
                }`}
              >
                {form.imageUrls[0] ? (
                  <img src={form.imageUrls[0]} alt="Blog image preview" className="h-full w-full object-cover" />
                ) : (
                  <div className="text-center text-sm text-muted-foreground">
                    {isUploadingImages ? <Loader2 className="mx-auto mb-2 h-8 w-8 animate-spin" /> : <ImageIcon className="mx-auto mb-2 h-8 w-8" />}
                    {isUploadingImages ? "Uploading images..." : "Upload blog images"}
                  </div>
                )}
              </button>
              {form.imageUrls[0] && <Button type="button" size="icon" variant="destructive" className="absolute right-2 top-2 h-8 w-8" aria-label="Remove first image" onClick={() => removeBlogImage(0)}><X className="h-4 w-4" /></Button>}
              </div>
              {form.imageUrls.length > 1 && <div className="grid grid-cols-3 gap-2">{form.imageUrls.slice(1).map((imageUrl, index) => <div key={`${imageUrl}-${index}`} className="relative aspect-square overflow-hidden rounded-md border"><img src={imageUrl} alt={`Blog image ${index + 2}`} className="h-full w-full object-cover" /><Button type="button" size="icon" variant="destructive" className="absolute right-1 top-1 h-6 w-6" aria-label={`Remove image ${index + 2}`} onClick={() => removeBlogImage(index + 1)}><X className="h-3.5 w-3.5" /></Button></div>)}</div>}
              <FieldError name="coverImage" />
            </CardContent>
          </Card>

          <Card className="rounded-xl border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle>Search Engine Optimization</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="metaTitle">Meta Title</Label>
                <Input
                  id="metaTitle"
                  value={form.metaTitle}
                  onChange={(event) => updateForm("metaTitle", event.target.value)}
                  placeholder="Title shown in search results"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="metaDescription">Meta Description</Label>
                <Textarea
                  id="metaDescription"
                  value={form.metaDescription}
                  onChange={(event) => updateForm("metaDescription", event.target.value)}
                  placeholder="Short description shown in search results"
                  rows={4}
                />
              </div>
            </CardContent>
          </Card>

          {mode === "edit" && (
            <Card className="rounded-xl border-slate-200 shadow-sm">
              <CardHeader>
                <CardTitle>Status</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <Label htmlFor="isActive">Active</Label>
                    <p className="text-xs text-muted-foreground">
                      {form.isActive
                        ? "This blog is active and visible to customers."
                        : "This blog is inactive and hidden from customers."}
                    </p>
                  </div>
                  <Switch
                    id="isActive"
                    checked={form.isActive}
                    onCheckedChange={(checked) => updateForm("isActive", checked === true)}
                  />
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </form>
  )
}
