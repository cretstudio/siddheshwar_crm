let navigationState: { current?: string; previous?: string } = {}

const cache = new Map<string, unknown>()

export const readTableFilter = <T>(key: string): T | undefined =>
  cache.get(key) as T | undefined

export const writeTableFilter = (key: string, value: unknown): void => {
  cache.set(key, value)
}

export const clearTableFiltersByPrefix = (prefix: string): void => {
  for (const key of cache.keys()) {
    if (key.startsWith(prefix)) cache.delete(key)
  }
}

export const normalizeRoutePath = (path: string) => {
  let normalized = path.trim()
  if (!normalized.startsWith("/")) normalized = `/${normalized}`
  if (normalized.length > 1) normalized = normalized.replace(/\/+$/, "")
  return normalized
}

export const isDescendantRoute = (moduleRoute: string, previous?: string) => {
  if (!previous) return false
  const base = normalizeRoutePath(moduleRoute)
  const prev = normalizeRoutePath(previous)
  if (prev === base) return false
  return prev.startsWith(`${base}/`)
}

export { navigationState }