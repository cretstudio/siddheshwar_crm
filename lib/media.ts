const VIDEO_EXTENSION_PATTERN = /\.(mp4|webm|mov|ogv|ogg|m4v)$/i

export function isVideoMedia(url?: string | null, mediaType?: string | null) {
  const normalizedType = mediaType?.trim().toLowerCase() || ""
  if (normalizedType.includes("video") || ["mp4", "webm", "mov", "ogv", "ogg", "m4v"].includes(normalizedType.replace(/^\./, ""))) {
    return true
  }

  if (!url) return false

  const path = url.split(/[?#]/, 1)[0]
  try {
    return VIDEO_EXTENSION_PATTERN.test(decodeURIComponent(path))
  } catch {
    return VIDEO_EXTENSION_PATTERN.test(path)
  }
}
