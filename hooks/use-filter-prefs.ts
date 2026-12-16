"use client"

import { Dispatch, SetStateAction, useEffect, useState } from "react"
import {
  clearTableFiltersByPrefix,
  isDescendantRoute,
  navigationState,
  normalizeRoutePath,
  readTableFilter,
  writeTableFilter,
} from "@/lib/table-filter-cache"

/**
 * Drop-in replacement for `useState` for table filter state (search terms,
 * status/type selects, page and page size).
 *
 * The value is kept in an in-memory cache keyed by route + field, so it
 * survives client-side navigations within the session. When the user returns
 * to the list from a sub-page of the same module (detail, add or edit page)
 * the last filters are restored. When the list is visited fresh (sidebar
 * link, direct route or a full page load) the filters reset to defaults.
 */
export function useFilterPrefs<T>(
  moduleRoute: string,
  key: string,
  initialValue: T,
): [T, Dispatch<SetStateAction<T>>] {
  const prefix = `${normalizeRoutePath(moduleRoute)}::`
  const filterKey = `${prefix}${key}`

  const [value, setValue] = useState<T>(() => {
    const returning = isDescendantRoute(moduleRoute, navigationState.previous)
    if (!returning) clearTableFiltersByPrefix(prefix)
    if (!returning) return initialValue
    const cached = readTableFilter<T>(filterKey)
    return cached === undefined ? initialValue : cached
  })

  useEffect(() => {
    writeTableFilter(filterKey, value)
  }, [filterKey, value])

  return [value, setValue]
}