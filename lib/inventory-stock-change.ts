type NumericValue = number | string | null | undefined

export interface StockChangeTransaction {
  beforeStock?: NumericValue
  beforeQuantity?: NumericValue
  previousQuantity?: NumericValue
  afterStock?: NumericValue
  afterQuantity?: NumericValue
  currentQuantity?: NumericValue
  availableQuantityAfter?: NumericValue
  totalAvailableQuantity?: NumericValue
  changeQuantity?: NumericValue
  changedQuantity?: NumericValue
}

function firstFiniteNumber(...values: NumericValue[]): number | undefined {
  for (const value of values) {
    if (value === null || value === undefined || value === "") continue
    const number = Number(value)
    if (Number.isFinite(number)) return number
  }
  return undefined
}

export function getTransactionBeforeStock(
  transaction: StockChangeTransaction,
): number | undefined {
  const recordedBefore = firstFiniteNumber(
    transaction.beforeStock,
    transaction.beforeQuantity,
    transaction.previousQuantity,
  )
  if (recordedBefore !== undefined) return recordedBefore

  const afterStock = firstFiniteNumber(
    transaction.afterStock,
    transaction.afterQuantity,
    transaction.currentQuantity,
    transaction.availableQuantityAfter,
    transaction.totalAvailableQuantity,
  )
  const changeQuantity = firstFiniteNumber(
    transaction.changeQuantity,
    transaction.changedQuantity,
  )

  if (afterStock === undefined || changeQuantity === undefined) return undefined
  return afterStock - changeQuantity
}
