type ProductTag = { name?: string | null }

type VariantUnit = {
  unit?: string | null
  unitType?: string | null
}

type VariantDimensions = {
  length?: string | number | null
  width?: string | number | null
  height?: string | number | null
}

function normalizedValue(value?: string | number | null) {
  if (value === null || value === undefined) return ""
  return String(value).trim()
}

export function formatProductTags(tags?: readonly ProductTag[] | null) {
  return Array.from(new Set((tags || []).map((tag) => normalizedValue(tag.name)).filter(Boolean)))
}

export function formatVariantUnit(variant: VariantUnit) {
  const unit = normalizedValue(variant.unit)
  const unitType = normalizedValue(variant.unitType)

  if (unit && unitType) return `${unit} (${unitType})`
  return unit || unitType || "N/A"
}

export function formatVariantDimensions(variant: VariantDimensions) {
  const dimensions = [
    ["L", variant.length],
    ["W", variant.width],
    ["H", variant.height],
  ].flatMap(([label, value]) => {
    const normalized = normalizedValue(value)
    return normalized ? [`${label} ${normalized}`] : []
  })

  return dimensions.join(" × ") || "N/A"
}

export function formatVariantWeight(weight?: string | number | null) {
  return normalizedValue(weight) || "N/A"
}
