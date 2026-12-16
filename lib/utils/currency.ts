export const formatCurrency = (amount: number, currency: string = 'INR'): string => {
  const currencySymbols: { [key: string]: string } = {
    INR: '₹',
    USD: '$',
    EUR: '€',
    GBP: '£',
    CAD: 'CA$'
  }

  const symbol = currencySymbols[currency] || currencySymbols['INR']
  return `${symbol}${amount.toFixed(2)}`
} 
