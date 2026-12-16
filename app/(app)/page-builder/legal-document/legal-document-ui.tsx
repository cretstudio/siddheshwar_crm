"use client"

import { Loader2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { sanitizeRichTextHtml } from "@/components/ui/rich-text-editor"
import type { LegalDocumentImage } from "@/lib/legal-documents"

export function PublicationStatus({ isPublic }: { isPublic: boolean }) {
  return <Badge variant={isPublic ? "default" : "secondary"}>{isPublic ? "Published" : "Unpublished"}</Badge>
}

export function LegalLoading() {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-4 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" /> Loading…
    </div>
  )
}

export function LegalReadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="space-y-3 py-4 text-center">
      <p role="alert" className="text-sm text-destructive">{message}</p>
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>Retry</Button>
    </div>
  )
}

const legalTextTags = new Set(["article", "section", "dl", "dt", "dd", "small", "sup", "sub"])
const safeImageUrl = (url: string) => /^https:\/\//i.test(url) || /^\/(?![\\/])/.test(url)

export function LegalHtml({ content, images = [] }: { content: string; images?: LegalDocumentImage[] }) {
  const parsed = new DOMParser().parseFromString(sanitizeRichTextHtml(content, legalTextTags), "text/html")
  for (const link of parsed.querySelectorAll("a")) {
    link.setAttribute("rel", "noopener noreferrer")
  }
  const embeddedSources = new Set<string>()
  for (const image of parsed.querySelectorAll("img")) {
    const src = image.getAttribute("src") ?? ""
    if (safeImageUrl(src)) embeddedSources.add(src)
    else image.remove()
  }
  return (
    <>
      <div
        className="overflow-x-auto break-words text-sm leading-6 [&_a]:text-primary [&_a]:underline [&_blockquote]:my-3 [&_blockquote]:border-l-4 [&_blockquote]:pl-4 [&_h1]:my-3 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:my-3 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:my-3 [&_h3]:text-lg [&_h3]:font-semibold [&_h4]:font-semibold [&_h5]:font-semibold [&_h6]:font-semibold [&_img]:max-w-full [&_li]:my-1 [&_ol]:ml-6 [&_ol]:list-decimal [&_p]:my-2 [&_pre]:overflow-auto [&_table]:my-3 [&_table]:border-collapse [&_td]:border [&_td]:p-2 [&_th]:border [&_th]:p-2 [&_ul]:ml-6 [&_ul]:list-disc"
        dangerouslySetInnerHTML={{ __html: parsed.body.innerHTML }}
      />
      {images.map(({ publicUrl, mobilePublicUrl, altText }, index) =>
        safeImageUrl(publicUrl) && !embeddedSources.has(publicUrl) && (
          <picture key={`${publicUrl}-${index}`} className="block">
            {mobilePublicUrl && safeImageUrl(mobilePublicUrl) && (
              <source media="(max-width: 640px)" srcSet={mobilePublicUrl} />
            )}
            <img className="max-w-full rounded-md" src={publicUrl} alt={altText ?? ""} loading="lazy" />
          </picture>
        ),
      )}
    </>
  )
}
