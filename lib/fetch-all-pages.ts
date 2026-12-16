export type PageResult<T> = {
  items: T[]
  pages: number
}

export async function fetchAllPages<T>(loadPage: (page: number) => Promise<PageResult<T>>) {
  const first = await loadPage(1)
  const totalPages = Math.max(1, Math.trunc(first.pages) || 1)
  if (totalPages === 1) return first.items

  const remaining = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, index) => loadPage(index + 2)),
  )
  return [first, ...remaining].flatMap((page) => page.items)
}
