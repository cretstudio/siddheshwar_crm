export function buildShippingSearchHref(orderNumber: string): string {
  return `/shipping?search=${encodeURIComponent(orderNumber.trim())}`
}

export function getShippingSearchFromParams(
  searchParams: Pick<URLSearchParams, "get">,
): string {
  return searchParams.get("search")?.trim() ?? ""
}
