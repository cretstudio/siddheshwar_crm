'use client'

import { useState } from 'react'
import { useSession } from '@/hooks/use-auth'
import { isSuperAdminUser } from '@/lib/store/auth-slice'
import { Card, CardContent } from '@/components/ui/card'
import { StoreSettingsForm } from '@/components/settings/StoreSettingsForm'
import { ArchivePasscodeSettings } from '@/components/settings/ArchivePasscodeSettings'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { AlertCircle, Store, Building2, MapPin, Globe, Printer, ArrowLeft } from 'lucide-react'
import Link from 'next/link'

export default function StoreSettingsPage() {
  const { data: session } = useSession()
  const [error, setError] = useState<string | null>(null)

  return (
    <div className="min-h-full bg-background">
      {/* Header Section */}
      <div className="border-b bg-background">
        <div className="px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button asChild variant="outline" size="sm">
                <Link href="/dashboard"><ArrowLeft className="h-4 w-4" />Back</Link>
              </Button>
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-primary p-2">
                  <Store className="h-6 w-6 text-white" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-foreground">
                    Store Settings
                  </h1>
                  <p className="text-sm text-gray-600">
                    Configure your business identity and system preferences
                  </p>
                </div>
              </div>
            </div>
            <Badge variant="secondary" className="bg-green-100 text-green-700 border-green-200">
              Admin Access
            </Badge>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="px-6 py-6">
        <div className="space-y-6">
          {/* Quick Stats Cards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <Card className="border-slate-200 bg-card shadow-none">
              <CardContent className="p-5">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-blue-100 rounded-lg">
                    <Building2 className="h-5 w-5 text-blue-600" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-600">Store Status</p>
                    <p className="text-lg font-bold text-gray-900">Active</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="border-slate-200 bg-card shadow-none">
              <CardContent className="p-5">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-green-100 rounded-lg">
                    <MapPin className="h-5 w-5 text-green-600" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-600">Location</p>
                    <p className="text-lg font-bold text-gray-900">India</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="border-slate-200 bg-card shadow-none">
              <CardContent className="p-5">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-purple-100 rounded-lg">
                    <Printer className="h-5 w-5 text-purple-600" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-600">Printers</p>
                    <p className="text-lg font-bold text-gray-900">1 Active</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="border-slate-200 bg-card shadow-none">
              <CardContent className="p-5">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-orange-100 rounded-lg">
                    <Globe className="h-5 w-5 text-orange-600" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-600">Currency</p>
                    <p className="text-lg font-bold text-gray-900">INR</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Error Alert */}
          {error && (
            <Alert variant="destructive" className="border-red-200 bg-red-50">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Configuration Error</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {/* Settings Sections */}
          <StoreSettingsForm onError={(error) => setError(error)} />
          {isSuperAdminUser(session?.user) && <ArchivePasscodeSettings />}
        </div>
      </div>
    </div>
  )
}
