"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, ExternalLink, ImageIcon, Loader2, Pencil } from "lucide-react"
import { useApi } from "@/hooks/use-api"
import { API_ROUTES } from "@/lib/api-routes"
import { formatDisplayDate } from "@/lib/date"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { HeaderNavigationDetailResponse, headerNavigationTypeLabel } from "../header-navigation-data"

export default function HeaderNavigationView() {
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
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button size="icon" variant="outline" asChild>
            <Link href="/page-builder/header-navigation">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-3xl font-bold">{item.resolvedLabel || item.label || "Untitled"}</h1>
              <Badge variant={item.isVisible ? "default" : "secondary"}>
                {item.isVisible ? "Visible" : "Hidden"}
              </Badge>
            </div>
            <p className="text-muted-foreground">{headerNavigationTypeLabel(item.type)}</p>
          </div>
        </div>
        <Button asChild>
          <Link href={`/page-builder/header-navigation/${item.id}/edit`}>
            <Pencil className="h-4 w-4" />
            Edit Item
          </Link>
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Link</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-5 md:grid-cols-2">
          <Info label="Label" value={item.resolvedLabel || item.label} />
          <Info label="Link" value={item.resolvedUrl || item.customUrl} link />
          <Info label="Display order" value={String(item.displayOrder)} />
          <Info label="Open in new tab" value={item.openInNewTab ? "Yes" : "No"} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Source</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-5 md:grid-cols-2">
          {item.type === "CATEGORY" && (
            <>
              <Info label="Category" value={item.category?.name} />
              <Info label="Category slug" value={item.category?.slug} />
            </>
          )}
          {item.type === "COLLECTION" && (
            <>
              <Info label="Collection" value={item.collection?.name} />
              <Info label="Collection slug" value={item.collection?.slug} />
            </>
          )}
          {item.type === "CUSTOM" && <Info label="Custom link" value={item.customUrl} link />}
          <Info label="Created by" value={item.createdBy?.fullName} />
          <Info label="Updated by" value={item.updatedBy?.fullName} />
          <Info label="Created" value={formatDate(item.createdAt)} />
          <Info label="Updated" value={formatDate(item.updatedAt)} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Image</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex h-72 items-center justify-center overflow-hidden rounded-lg border bg-muted/20">
            <img
              src={item.resolvedImageUrl || item.imageUrl || ""}
              alt={`${item.resolvedLabel || "Navigation item"} image`}
              className="h-full w-full object-contain"
              onError={(event) => {
                event.currentTarget.style.display = "none"
              }}
            />
            {!item.resolvedImageUrl && !item.imageUrl && (
              <ImageIcon className="h-9 w-9 text-muted-foreground" />
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function formatDate(value?: string) {
  return formatDisplayDate(value, "-")
}

function Info({ label, value, link }: { label: string; value?: string | null; link?: boolean }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase text-muted-foreground">{label}</p>
      {link && value ? (
        <a
          href={value}
          className="mt-1 inline-flex items-center gap-1 text-sm text-primary"
          target="_blank"
          rel="noreferrer"
        >
          <span className="break-all">{value}</span>
          <ExternalLink className="h-3 w-3 shrink-0" />
        </a>
      ) : (
        <p className="mt-1 break-all text-sm">{value || "-"}</p>
      )}
    </div>
  )
}
