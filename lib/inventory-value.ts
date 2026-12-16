type MoneyValue = string | number | null | undefined

type VariantValueSource = {
  potentialSalesValue?: MoneyValue
  inventoryValue?: MoneyValue
  availableQuantity?: MoneyValue
  sellingPrice?: MoneyValue
}

type ProductValueSource = {
  totalPotentialSalesValue?: MoneyValue
  totalInventoryValue?: MoneyValue
  sellingPrice?: MoneyValue
}

const number = (value: MoneyValue) => Number(value) || 0

export function getVariantPotentialSalesValue(
  variant: VariantValueSource,
  product?: ProductValueSource,
) {
  const explicitValue = variant.potentialSalesValue ?? variant.inventoryValue
  if (explicitValue !== null && explicitValue !== undefined) return number(explicitValue)

  return number(variant.availableQuantity) * number(variant.sellingPrice ?? product?.sellingPrice)
}

export function getProductPotentialSalesValue(
  product: ProductValueSource,
  variants: VariantValueSource[],
) {
  const explicitValue = product.totalPotentialSalesValue ?? product.totalInventoryValue
  if (explicitValue !== null && explicitValue !== undefined) return number(explicitValue)

  return variants.reduce((sum, variant) => sum + getVariantPotentialSalesValue(variant, product), 0)
}
