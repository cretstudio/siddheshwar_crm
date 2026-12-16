export const formatCurrency = (value: number): string => {
  return `₹${value.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export const formatCurrencyForPdf = (value: number): string => {
  return `₹${value.toFixed(2)}`
}
