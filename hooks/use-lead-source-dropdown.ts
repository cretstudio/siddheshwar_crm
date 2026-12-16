"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { fetchAllPages } from "@/lib/fetch-all-pages"
import { excludeAdminLeadSources, normalizeLeadSources, type LeadSourceOption } from "@/lib/lead-source"

type DropdownResponse = {
  data?: unknown[]
  message?: string
  pagination?: {
    totalPages?: number
    hasNextPage?: boolean
  }
}

export function useLeadSourceDropdown(enabled = true, includeAdmin = false) {
  const [data, setData] = useState<LeadSourceOption[]>([])
  const [loading, setLoading] = useState(enabled)
  const [error, setError] = useState<string | null>(null)
  const requestId = useRef(0)

  const refetch = useCallback(async () => {
    if (!enabled) return
    const currentRequest = ++requestId.current
    setLoading(true)
    setError(null)
    try {
      const sources = await fetchAllPages<LeadSourceOption>(async (page) => {
        const response = await apiFetchDeduped(API_ROUTES.leadSources.dropdown(page), { cache: "no-store" })
        const payload: DropdownResponse = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(payload.message || "Unable to load lead sources.")
        const totalPages = Math.max(1, Number(payload.pagination?.totalPages) || (payload.pagination?.hasNextPage ? page + 1 : page))
        const items = includeAdmin ? normalizeLeadSources(payload) : excludeAdminLeadSources(normalizeLeadSources(payload))
        return { items, pages: totalPages }
      })
      if (requestId.current === currentRequest) setData(sources)
    } catch (cause) {
      if (requestId.current === currentRequest) {
        setData([])
        setError(cause instanceof Error ? cause.message : "Unable to load lead sources.")
      }
    } finally {
      if (requestId.current === currentRequest) setLoading(false)
    }
  }, [enabled, includeAdmin])

  useEffect(() => {
    if (!enabled) {
      requestId.current += 1
      setLoading(false)
      setError(null)
      return
    }
    void refetch()
  }, [enabled, refetch])

  return { data, loading, error, refetch }
}
