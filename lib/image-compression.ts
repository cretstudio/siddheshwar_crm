export const IMAGE_COMPRESSION_QUALITY = 0.5

export function isCompressionEligible(file: File) {
  return Boolean(file?.type?.startsWith("image/")) && file.type !== "image/svg+xml"
}

export async function compressImageToWebP(file: File, quality: number = IMAGE_COMPRESSION_QUALITY): Promise<File> {
  if (!isCompressionEligible(file)) return file

  const baseName = file.name.replace(/\.[^/.]+$/, "") || "image"
  const toWebp = (blob: Blob) => new File([blob], `${baseName}.webp`, { type: "image/webp" })

  try {
    const bitmap = await createImageBitmap(file)
    const canvas = document.createElement("canvas")
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const context = canvas.getContext("2d")
    if (!context) {
      bitmap.close()
      return file
    }
    context.drawImage(bitmap, 0, 0)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality))
    if (!blob || file.size === 0) return file
    return blob.size < file.size ? toWebp(blob) : file
  } catch {
    return file
  }
}