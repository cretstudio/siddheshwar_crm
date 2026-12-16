"use client"

import { useEffect } from "react"

const FALLBACK_IMAGE = "/image-placeholder.svg"

export function ImageErrorFallback() {
  useEffect(() => {
    const handleImageError = (event: Event) => {
      const image = event.target

      if (!(image instanceof HTMLImageElement) || image.dataset.fallbackApplied) return

      image.dataset.fallbackApplied = "true"
      image.src = FALLBACK_IMAGE
    }

    document.addEventListener("error", handleImageError, true)
    return () => document.removeEventListener("error", handleImageError, true)
  }, [])

  return null
}
