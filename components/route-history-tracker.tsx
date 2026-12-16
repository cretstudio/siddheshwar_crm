"use client"

import { usePathname } from "next/navigation"
import { navigationState, normalizeRoutePath } from "@/lib/table-filter-cache"

/**
 * Keeps a module-level record of the previous and current dashboard pathname.
 * Rendered before the routed page so that a freshly mounted list page can
 * decide whether it was reached fresh (default filters) or by returning from
 * one of its own sub-pages (restore filters).
 */
export function RouteHistoryTracker() {
  const pathname = usePathname()
  const current = normalizeRoutePath(pathname)
  if (current !== navigationState.current) {
    navigationState.previous = navigationState.current
    navigationState.current = current
  }
  return null
}