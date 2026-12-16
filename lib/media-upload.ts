"use client"

import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"

const allowedTypes = ["image/jpeg", "image/png", "image/webp", "video/mp4"]

export type CompletedMediaUpload = {
  mediaId: string
  publicUrl: string
  file: File
}

export async function uploadMediaFile(file: File): Promise<CompletedMediaUpload> {
  if (!allowedTypes.includes(file.type)) throw new Error(`${file.name} must be JPG, JPEG, PNG, WebP, or MP4.`)
  const intentResponse = await apiFetch(`${API_ROUTES.media.base}/upload-intent`, {
    method: "POST",
    body: JSON.stringify({ filename: file.name, mimeType: file.type, size: file.size }),
  })
  const intent = await intentResponse.json().catch(() => ({}))
  if (!intentResponse.ok) throw new Error(intent?.message || intent?.error || "Failed to prepare media upload")
  const mediaId = intent.media?.id
  const uploadUrl = intent.upload?.url
  if (!mediaId || !uploadUrl) throw new Error("The media upload intent was incomplete")

  const putResponse = await fetch(uploadUrl, {
    method: intent.upload?.method || "PUT",
    headers: intent.upload?.headers || { "Content-Type": file.type },
    body: file,
  })
  if (!putResponse.ok) throw new Error(`Failed to upload ${file.name}`)

  const completeResponse = await apiFetch(`${API_ROUTES.media.base}/${encodeURIComponent(mediaId)}/complete`, { method: "POST" })
  const completed = await completeResponse.json().catch(() => ({}))
  if (!completeResponse.ok) throw new Error(completed?.message || completed?.error || "Failed to complete media upload")
  return {
    mediaId: completed.media?.id || mediaId,
    publicUrl: completed.media?.publicUrl || intent.media?.publicUrl || "",
    file,
  }
}
