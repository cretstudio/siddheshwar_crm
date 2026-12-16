import { formatAdminPhone } from "./admin-phone-display.ts"
import { formatDisplayDateTime } from "./date.ts"

const normalized = (value: unknown) => value === null || value === undefined ? "" : String(value).trim()

export function formatCustomerPhone(
  countryCode?: string | null,
  phone?: string | null,
  mobileNumber?: string | null,
) {
  const number = normalized(phone) || normalized(mobileNumber)
  if (!number) return "No phone"
  if (formatAdminPhone(number) === "-") return "-"

  const code = normalized(countryCode)
  if (!code) return number

  const compactNumber = number.replace(/[\s()-]/g, "")
  const compactCode = code.replace(/[\s()-]/g, "")
  return compactNumber.startsWith(compactCode) ? number : `${code} ${number}`
}

export function formatCustomerDateTime(value?: string | null) {
  return formatDisplayDateTime(value, "-")
}

