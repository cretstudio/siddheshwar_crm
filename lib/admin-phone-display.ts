export function formatAdminPhone(value?: string | null, emptyLabel = "") {
  const phone = value?.trim() || ""
  if (!phone) return emptyLabel
  return phone === "0000000000" ? "-" : phone
}
