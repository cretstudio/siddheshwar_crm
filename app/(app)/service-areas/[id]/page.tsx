'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, Loader2, MapPin, Pencil } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useToast } from '@/components/ui/use-toast'
import { apiFetchDeduped } from '@/lib/api-client'
import { API_ROUTES } from '@/lib/api-routes'
import { formatDisplayDate } from '@/lib/date'

type ServiceArea = {
  id: string
  pincode: string
  createdAt?: string | null
  updatedAt?: string | null
  deletedAt?: string | null
  isDeleted?: boolean
}

type ServiceAreaDetailResponse = {
  message?: string
  serviceArea?: ServiceArea
}

const errorMessage = (data: any, fallback: string) =>
  data?.message || data?.error || data?.errors?.[0]?.message || fallback

const formatDate = (value?: string | null) => {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : formatDisplayDate(date, 'N/A')
}

export default function ServiceAreaDetailPage() {
  const params = useParams<{ id: string }>()
  const serviceAreaId = Array.isArray(params.id) ? params.id[0] : params.id
  const { toast } = useToast()
  const [serviceArea, setServiceArea] = useState<ServiceArea | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!serviceAreaId) return

    const controller = new AbortController()

    const load = async () => {
      try {
        const response = await apiFetchDeduped(`${API_ROUTES.serviceAreas.base}/${encodeURIComponent(serviceAreaId)}`, {
          signal: controller.signal,
        })
        const data: ServiceAreaDetailResponse = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(errorMessage(data, 'Could not find this service area'))
        setServiceArea(data.serviceArea || null)
      } catch (loadError) {
        if (controller.signal.aborted) return
        const message = loadError instanceof Error ? loadError.message : 'Could not find this service area'
        setError(message)
        toast({ title: 'Unable to load service area', description: message, variant: 'destructive' })
      }
    }

    void load()
    return () => controller.abort()
  }, [serviceAreaId, toast])

  if (error) {
    return (
      <div className="container mx-auto space-y-6 py-6">
        <Button asChild variant="outline" size="sm">
          <Link href="/service-areas"><ArrowLeft className="mr-2 h-4 w-4" />Back to service areas</Link>
        </Button>
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
            <MapPin className="h-8 w-8 text-muted-foreground" />
            <p className="font-medium">{error}</p>
            <p className="text-sm text-muted-foreground">The record may have been removed or the link is incorrect.</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="container mx-auto space-y-6 py-6">
      <div className="flex items-center justify-between gap-4">
        <Button asChild variant="outline" size="sm">
          <Link href="/service-areas"><ArrowLeft className="mr-2 h-4 w-4" />Back to service areas</Link>
        </Button>
        {serviceArea && (
          <Button asChild size="sm">
            <Link href={`/service-areas?edit=${encodeURIComponent(serviceArea.id)}`}>
              <Pencil className="mr-2 h-4 w-4" />Edit
            </Link>
          </Button>
        )}
      </div>

      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-md border bg-muted">
          <MapPin className="h-5 w-5 text-muted-foreground" />
        </span>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{serviceArea ? `Pincode ${serviceArea.pincode}` : 'Service area'}</h1>
          <p className="text-sm text-muted-foreground">Delivery serviceability record</p>
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle>Details</CardTitle></CardHeader>
        <CardContent>
          {!serviceArea ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
              <div><dt className="text-muted-foreground">Pincode</dt><dd className="mt-1 font-medium">{serviceArea.pincode}</dd></div>
              <div><dt className="text-muted-foreground">Status</dt><dd className="mt-1"><Badge variant={serviceArea.isDeleted ? 'secondary' : 'default'}>{serviceArea.isDeleted ? 'Deleted' : 'Active'}</Badge></dd></div>
              <div><dt className="text-muted-foreground">ID</dt><dd className="mt-1 font-mono text-xs">{serviceArea.id}</dd></div>
              <div><dt className="text-muted-foreground">Created</dt><dd className="mt-1">{formatDate(serviceArea.createdAt)}</dd></div>
              <div><dt className="text-muted-foreground">Last updated</dt><dd className="mt-1">{formatDate(serviceArea.updatedAt)}</dd></div>
            </dl>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
