"use client"

import { useParams } from "next/navigation"
import { Loader2 } from "lucide-react"
import { useApi } from "@/hooks/use-api"
import { API_ROUTES } from "@/lib/api-routes"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { HeaderNavigationForm } from "../../components/header-navigation-form"
import { HeaderNavigationDetailResponse } from "../../header-navigation-data"

export default function EditHeaderNavigation() {
  const params = useParams<{ id: string }>()
  const id = Array.isArray(params.id) ? params.id[0] : params.id
  const { data, loading, error, refetch } = useApi<HeaderNavigationDetailResponse>(
    `${API_ROUTES.headerNavigation.base}/${encodeURIComponent(id)}`,
  )
  const item = data?.navigationItem
  if (loading)
    return (
      <div className="flex min-h-96 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    )
  if (error || !item)
    return (
      <Card className="mx-auto mt-12 max-w-md">
        <CardContent className="p-8 text-center">
          <p>{error || "Navigation item not found."}</p>
          <Button className="mt-4" onClick={refetch}>
            Retry
          </Button>
        </CardContent>
      </Card>
    )
  return <HeaderNavigationForm item={item} />
}