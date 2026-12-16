// Accept the settings API's list, detail, and data envelopes. Only a boolean
// true enables manual discounts; missing or malformed settings keep them hidden.
export function readDiscountEnabled(value: unknown): boolean {
  if (!value || typeof value !== "object") return false
  if (Array.isArray(value)) return readDiscountEnabled(value[0])
  const record = value as Record<string, unknown>
  if ("isDiscountEnabled" in record) return record.isDiscountEnabled === true
  return readDiscountEnabled(record.settings ?? record.setting ?? record.data)
}
