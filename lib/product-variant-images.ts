type VariantMediaSnapshot = {
  id: string
  mediaIds: readonly string[]
}

export type VariantImageDeletion = {
  variantId: string
  mediaIds: string[]
}

export function buildVariantImagesEndpoint(base: string, productId: string, variantId: string) {
  return `${base.replace(/\/+$/, "")}/${encodeURIComponent(productId)}/variants/${encodeURIComponent(variantId)}/images`
}

export function getVariantImageDeletions(
  originalVariants: readonly VariantMediaSnapshot[],
  currentVariants: readonly VariantMediaSnapshot[],
): VariantImageDeletion[] {
  const currentById = new Map(currentVariants.map((variant) => [variant.id, variant]))

  return originalVariants.flatMap((original) => {
    const current = currentById.get(original.id)
    if (!current) return []

    const currentMediaIds = new Set(current.mediaIds.filter(Boolean))
    const mediaIds = Array.from(new Set(original.mediaIds.filter((mediaId) => mediaId && !currentMediaIds.has(mediaId))))

    return mediaIds.length ? [{ variantId: original.id, mediaIds }] : []
  })
}

export async function deleteVariantImages({
  base,
  productId,
  deletions,
  send,
}: {
  base: string
  productId: string
  deletions: readonly VariantImageDeletion[]
  send: (url: string, method: "DELETE", body: { mediaIds: string[] }) => Promise<unknown>
}) {
  for (const deletion of deletions) {
    await send(
      buildVariantImagesEndpoint(base, productId, deletion.variantId),
      "DELETE",
      { mediaIds: deletion.mediaIds },
    )
  }
}
