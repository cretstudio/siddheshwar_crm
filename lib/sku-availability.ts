export async function checkSkuAvailability(
  sku: string,
  request: (body: { sku: string }) => Promise<Response>,
  currentVariantId?: string,
): Promise<string> {
  if (!sku.trim()) return "SKU is required."
  try {
    const response = await request({ sku: sku.trim() })
    const data = await response.json()
    if (!response.ok || typeof data?.available !== "boolean") throw new Error("Invalid availability response")
    if (data.available || (currentVariantId && data.variantId === currentVariantId)) return ""
    const owner = typeof data.productName === "string" && data.productName.trim() ? ` for ${data.productName.trim()}` : ""
    return `This SKU already exists${owner}. Please enter a unique SKU.`
  } catch {
    return "Unable to check SKU availability. Leave the field again to retry."
  }
}
