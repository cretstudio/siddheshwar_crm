export type CancellationRequestsQuery = {
  page?: number
  itemPerPage?: number
  fromDate?: string
  toDate?: string
  search?: string
  order?: string
}

export type CancellationRequestRecord = Record<string, unknown> & { id?: string }

export type NormalizedCancellationRequestsResponse = {
  requests: CancellationRequestRecord[]
  total: number
  pages: number
  currentPage: number
  itemPerPage: number
}

const positiveNumber = (value: unknown, fallback: number) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback
}

export function buildCancellationRequestsQuery({
  page = 1,
  itemPerPage = 10,
  fromDate = "",
  toDate = "",
  search = "",
  order = "desc",
}: CancellationRequestsQuery) {
  if (!Number.isInteger(page) || page < 1) throw new Error("Page must be at least 1.")
  if (!Number.isInteger(itemPerPage) || itemPerPage < 1 || itemPerPage > 100) {
    throw new Error("Items per page must be between 1 and 100.")
  }
  if (Boolean(fromDate) !== Boolean(toDate)) {
    throw new Error("fromDate and toDate must be provided together.")
  }

  const normalizedSearch = search.trim()
  if (normalizedSearch.length > 200) throw new Error("Search must contain at most 200 characters.")
  if (order !== "asc" && order !== "desc") throw new Error("Order must be asc or desc.")

  const query = new URLSearchParams({
    page: String(page),
    itemPerPage: String(itemPerPage),
  })
  if (fromDate && toDate) {
    query.set("fromDate", fromDate)
    query.set("toDate", toDate)
  }
  if (normalizedSearch) query.set("search", normalizedSearch)
  query.set("order", order)
  return query
}

export function normalizeCancellationRequestsResponse(
  value: unknown,
  fallbackPage: number,
  fallbackItemPerPage: number,
): NormalizedCancellationRequestsResponse {
  const root = value && typeof value === "object" ? value as Record<string, unknown> : {}
  const nested = root.data && typeof root.data === "object" && !Array.isArray(root.data)
    ? root.data as Record<string, unknown>
    : {}
  const requests = [
    root.cancellationRequests,
    root.orders,
    root.data,
    nested.cancellationRequests,
    nested.orders,
    nested.data,
  ].find(Array.isArray) as CancellationRequestRecord[] | undefined

  const total = positiveNumber(
    root.total ?? root.totalCount ?? nested.total ?? nested.totalCount,
    requests?.length || 0,
  )
  const itemPerPage = positiveNumber(
    root.itemPerPage ?? root.limit ?? nested.itemPerPage ?? nested.limit,
    fallbackItemPerPage,
  )
  const pages = positiveNumber(
    root.pages ?? root.totalPages ?? nested.pages ?? nested.totalPages,
    Math.ceil(total / Math.max(1, itemPerPage)),
  )

  return {
    requests: requests || [],
    total,
    pages,
    currentPage: positiveNumber(root.currentPage ?? root.page ?? nested.currentPage ?? nested.page, fallbackPage),
    itemPerPage,
  }
}
