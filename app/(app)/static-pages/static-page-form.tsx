"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import {
  ArrowLeft,
  ImagePlus,
  Loader2,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { API_ROUTES } from "@/lib/api-routes";
import { apiFetch } from "@/lib/api-client";
import { uploadMediaFile } from "@/lib/media-upload";
import { useToast } from "@/hooks/use-toast"
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { Switch } from "@/components/ui/switch";

export type StaticPageImage = {
  id?: string;
  mediaId?: string;
  mobileMediaId?: string;
  publicUrl?: string | null;
  mobilePublicUrl?: string | null;
  altText: string;
  cta: string;
};
export type StaticPage = {
  id: string;
  pageName: string;
  slug: string;
  content: string;
  isActive: boolean;
  images: StaticPageImage[];
};

const emptyImage = (): StaticPageImage => ({ altText: "", cta: "" });

export function StaticPageForm({ page }: { page?: StaticPage }) {
  const editing = Boolean(page?.id);
  const { toast } = useToast();
  const router = useRouter();
  const [pageName, setPageName] = useState(page?.pageName || "");
  const [content, setContent] = useState(page?.content || "");
  const [isActive, setIsActive] = useState(page?.isActive ?? true);
  const [images, setImages] = useState<StaticPageImage[]>(page?.images || []);
  const [originalImageIds] = useState(() =>
    (page?.images || [])
      .map((image) => image.id)
      .filter((id): id is string => Boolean(id)),
  );
  const [saving, setSaving] = useState(false);
  const [uploadingImageKeys, setUploadingImageKeys] = useState<string[]>([]);
  const uploading = uploadingImageKeys.length;

  const updateImage = (index: number, patch: Partial<StaticPageImage>) =>
    setImages((current) =>
      current.map((image, imageIndex) =>
        imageIndex === index ? { ...image, ...patch } : image,
      ),
    );
  const uploadImage = async (
    index: number,
    kind: "desktop" | "mobile",
    file?: File,
  ) => {
    if (!file) return;
    const uploadKey = `${index}:${kind}`;
    setUploadingImageKeys((current) =>
      current.includes(uploadKey) ? current : [...current, uploadKey],
    );
    try {
      const uploaded = await uploadMediaFile(file);
      const preview = uploaded.publicUrl || URL.createObjectURL(uploaded.file);
      updateImage(
        index,
        kind === "desktop"
          ? { mediaId: uploaded.mediaId, publicUrl: preview }
          : { mobileMediaId: uploaded.mediaId, mobilePublicUrl: preview },
      );
    } catch (error) {
      toast({
        title: "Image upload failed",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setUploadingImageKeys((current) =>
        current.filter((key) => key !== uploadKey),
      );
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!pageName.trim() || !content.trim() || uploading) return;
    const newImages = images.filter((image) => !image.id);
    if (newImages.some((image) => !image.mediaId))
      return toast({
        title: "Image required",
        description: "Each new image entry needs an uploaded image.",
        variant: "destructive",
      });
    setSaving(true);
    try {
      const request = async (
        url: string,
        method: "POST" | "PATCH" | "DELETE",
        body?: unknown,
      ) => {
        const response = await apiFetch(url, {
          method,
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok)
          throw new Error(
            data?.message || data?.error || "Failed to save static page",
          );
      };
      const imagePayload = (image: StaticPageImage) => ({
        mediaId: image.mediaId,
        ...(image.mobileMediaId ? { mobileMediaId: image.mobileMediaId } : {}),
        ...(image.altText.trim() ? { altText: image.altText.trim() } : {}),
        ...(image.cta.trim() ? { cta: image.cta.trim() } : {}),
      });
      if (!editing) {
        await request(API_ROUTES.staticPages.base, "POST", {
          pageName: pageName.trim(),
          content,
          isActive,
          images: newImages.map(imagePayload),
        });
      } else {
        const base = `${API_ROUTES.staticPages.base}/${encodeURIComponent(page!.id)}`;
        await request(base, "PATCH", { content, isActive });
        const currentIds = images.map((image) => image.id).filter(Boolean);
        for (const imageId of originalImageIds.filter(
          (id) => !currentIds.includes(id),
        ))
          await request(
            `${base}/images/${encodeURIComponent(imageId)}`,
            "DELETE",
          );
        if (newImages.length)
          await request(`${base}/images`, "POST", {
            images: newImages.map(imagePayload),
          });
      }
      toast({ title: editing ? "Static page updated" : "Static page created" });
      router.push("/static-pages");
    } catch (error) {
      toast({
        title: "Unable to save static page",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="w-full space-y-5 pb-10">
      <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b bg-background/95 py-3 backdrop-blur">
        <div>
          <Button variant="ghost" size="sm" asChild className="-ml-3">
            <Link href="/static-pages">
              <ArrowLeft className="h-4 w-4" />
              Static Pages
            </Link>
          </Button>
          <h1 className="text-3xl font-bold">
            {editing ? "Edit Static Page" : "Create Static Page"}
          </h1>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link href="/static-pages">Cancel</Link>
          </Button>
          <Button type="submit" disabled={saving || uploading > 0}>
            {saving || uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {uploading ? "Uploading" : editing ? "Save Changes" : "Create Page"}
          </Button>
        </div>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Page Content</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-2">
            <Label>Page name *</Label>
            <Input
              value={pageName}
              disabled={editing}
              onChange={(event) =>
                setPageName(
                  event.target.value.replace(/[A-Za-z]/, (letter) =>
                    letter.toUpperCase(),
                  ),
                )
              }
            />
            {editing && (
              <p className="text-xs text-muted-foreground">
                Page name and slug cannot be changed after creation.
              </p>
            )}
          </div>
          <div className="grid gap-2">
            <Label>Content *</Label>
            <RichTextEditor
              value={content}
              onChange={setContent}
              editorClassName="min-h-80"
              aria-label="Static page content"
            />
          </div>
          <div className="flex items-center justify-between rounded-lg border p-4">
            <div>
              <Label>Active</Label>
              <p className="text-xs text-muted-foreground">
                Show this page on the customer Website.
              </p>
            </div>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Images</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                Each entry uses a required media image and an optional
                mobile-specific alternative.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => setImages((current) => [...current, emptyImage()])}
            >
              <Plus className="h-4 w-4" />
              Add Image
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {images.length ? (
            images.map((image, index) => (
              <div key={image.id || index} className="rounded-xl border p-4">
                <div className="mb-3 flex items-center justify-between">
                  <p className="font-semibold">Image {index + 1}</p>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() =>
                      setImages((current) =>
                        current.filter((_, imageIndex) => imageIndex !== index),
                      )
                    }
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
                <div className="grid gap-4 lg:grid-cols-2">
                  <ImagePicker
                    label="Image *"
                    url={image.publicUrl}
                    uploading={uploadingImageKeys.includes(`${index}:desktop`)}
                    disabled={Boolean(image.id) || uploadingImageKeys.includes(`${index}:desktop`)}
                    onSelect={(file) =>
                      void uploadImage(index, "desktop", file)
                    }
                    onClear={() =>
                      updateImage(index, {
                        mediaId: undefined,
                        publicUrl: null,
                      })
                    }
                  />
                  <ImagePicker
                    label="Mobile alternative (optional)"
                    url={image.mobilePublicUrl}
                    uploading={uploadingImageKeys.includes(`${index}:mobile`)}
                    disabled={Boolean(image.id) || uploadingImageKeys.includes(`${index}:mobile`)}
                    onSelect={(file) => void uploadImage(index, "mobile", file)}
                    onClear={() =>
                      updateImage(index, {
                        mobileMediaId: undefined,
                        mobilePublicUrl: null,
                      })
                    }
                  />
                </div>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div className="grid gap-2">
                    <Label>Alt text</Label>
                    <Input
                      value={image.altText || ""}
                      disabled={Boolean(image.id)}
                      onChange={(event) =>
                        updateImage(index, { altText: event.target.value })
                      }
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label>CTA</Label>
                    <Input
                      value={image.cta || ""}
                      disabled={Boolean(image.id)}
                      onChange={(event) =>
                        updateImage(index, { cta: event.target.value })
                      }
                    />
                  </div>
                </div>
                {image.id && (
                  <p className="mt-3 text-xs text-muted-foreground">
                    Existing image metadata is read-only. Remove and add a
                    replacement to change it.
                  </p>
                )}
              </div>
            ))
          ) : (
            <div className="py-12 text-center text-muted-foreground">
              <ImagePlus className="mx-auto mb-2 h-8 w-8" />
              No images added.
            </div>
          )}
        </CardContent>
      </Card>
    </form>
  );
}

function ImagePicker({
  label,
  url,
  uploading,
  disabled,
  onSelect,
  onClear,
}: {
  label: string;
  url?: string | null;
  uploading: boolean;
  disabled: boolean;
  onSelect: (file?: File) => void;
  onClear: () => void;
}) {
  return (
    <div className="grid gap-2">
      <Label>{label}</Label>
      <div className="relative flex h-52 items-center justify-center overflow-hidden rounded-lg border border-dashed bg-muted/20">
        {uploading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-background/80">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <span className="text-sm font-medium">Uploading...</span>
          </div>
        )}
        {url ? (
          <>
            <img
              src={url}
              alt={`${label} preview`}
              className="h-full w-full object-contain"
            />
            {!disabled && (
              <Button
                type="button"
                size="icon"
                variant="secondary"
                className="absolute right-2 top-2"
                onClick={onClear}
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </>
        ) : (
          <label
            className={`flex h-full w-full flex-col items-center justify-center gap-2 text-sm text-muted-foreground ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
          >
            <ImagePlus className="h-8 w-8" />
            <span>Select {label.toLowerCase()}</span>
            <span className="text-xs">PNG, JPEG or WebP</span>
            <input
              type="file"
              hidden
              disabled={disabled}
              accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
              onChange={(event) => {
                onSelect(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
        )}
      </div>
    </div>
  );
}
