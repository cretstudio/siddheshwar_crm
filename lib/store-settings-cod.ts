export const isValidCodMaxOrderAmount = (value: string) => value === "" || /^[0-9]{1,10}(\.[0-9]{1,2})?$/.test(value)

export const codMaxOrderAmountValue = (value: string): string | null => value === "" ? null : value
