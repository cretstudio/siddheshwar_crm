"use client"

import { useEffect, useState } from "react"
import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { readDiscountEnabled } from "@/lib/discount-settings"

export function useDiscountEnabled() {
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    let active = true
    let revision = 0
    const refresh = async () => {
      const request = ++revision
      try {
        const response = await apiFetch(API_ROUTES.settings.base)
        const data: unknown = response.ok ? await response.json() : null
        if (active && request === revision) setEnabled(readDiscountEnabled(data))
      } catch {
        if (active && request === revision) setEnabled(false)
      }
    }
    void refresh()
    window.addEventListener("focus", refresh)
    return () => { active = false; window.removeEventListener("focus", refresh) }
  }, [])

  return enabled
}
