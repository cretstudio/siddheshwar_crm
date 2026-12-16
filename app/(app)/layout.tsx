"use client"

import type React from "react"
import { useSession } from "@/hooks/use-auth"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import { SidebarProvider } from "@/components/ui/sidebar"
import { AppSidebar } from "@/components/app-sidebar"
import { Header } from "@/components/header"
import { Loader2 } from "lucide-react"
import Unauthorized from "@/components/unauthorized"
import { NotificationCenterProvider } from "@/components/notification-listener"
import { RouteHistoryTracker } from "@/components/route-history-tracker"
import { canAccessRouteByUser, getFirstAccessibleRoute } from "@/lib/navigation"

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { data: session, status } = useSession()
  const router = useRouter()
  const pathname = usePathname()
  const isImmersiveStockAudit = /^\/stock-audits\/[^/]+\/scan$/.test(pathname)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    if (status === "loading") return
    
    // Redirect to login if not authenticated
    if (!session) {
      router.replace(`/admin/login?reason=login-required&callbackUrl=${encodeURIComponent(pathname)}`)
      return
    }
    
    // Set loading to false once session is loaded
    setIsLoading(false)
  }, [pathname, session, status, router])

  const canAccessRoute = useMemo(
    () => canAccessRouteByUser(session?.user, pathname),
    [session, pathname],
  )

  const firstAccessibleRoute = useMemo(
    () => getFirstAccessibleRoute(session?.user),
    [session],
  )

  useEffect(() => {
    // Users without the "Dashboard" module are sent to their first accessible
    // module instead of the dashboard home.
    if (isLoading || status === "loading" || !session || canAccessRoute) return
    if (pathname === "/dashboard" && firstAccessibleRoute) {
      router.replace(firstAccessibleRoute)
    }
  }, [canAccessRoute, firstAccessibleRoute, isLoading, pathname, router, session, status])

  // Show loading state
  if (isLoading || status === "loading") {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-gray-50">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
        <p className="mt-4 text-lg font-medium text-gray-600">Loading your dashboard...</p>
      </div>
    )
  }

  // If no session (but not loading), show nothing (will redirect)
  if (!session) {
    return null
  }

  return (
    <NotificationCenterProvider>
      <SidebarProvider key={isImmersiveStockAudit ? "immersive" : "standard"} defaultOpen={!isImmersiveStockAudit}>
        <RouteHistoryTracker />
        <div className={isImmersiveStockAudit ? "flex h-dvh w-full overflow-hidden bg-white" : "flex min-h-screen w-full bg-white"}>
          <AppSidebar collapsible={isImmersiveStockAudit ? "offcanvas" : "icon"} />
          <div className="flex-1 flex flex-col overflow-hidden">
            {!isImmersiveStockAudit && <Header />}
            <main className={isImmersiveStockAudit ? "flex-1 overflow-hidden bg-white p-0" : "dashboard-content flex-1 overflow-auto bg-white px-4 py-4 md:px-8 md:py-6"}>
              {canAccessRoute ? children : <Unauthorized />}
            </main>
          </div>
        </div>
      </SidebarProvider>
    </NotificationCenterProvider>
  )
}
