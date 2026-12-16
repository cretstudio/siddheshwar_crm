'use client'

import { ReactNode, useEffect, useState } from 'react'
import { useSession } from '@/hooks/use-auth'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import Unauthorized from '@/components/unauthorized'
import { getAuthRoleName, isSuperAdminUser } from '@/lib/store/auth-slice'

type Role = 'admin' | 'manager' | 'cashier' | 'inventory_manager' | 'superAdmin'

interface RoleBasedLayoutProps {
  children: ReactNode
  requiredRole?: Role | Role[]
  loadingComponent?: ReactNode
}

export function RoleBasedLayout({
  children,
  requiredRole,
  loadingComponent
}: RoleBasedLayoutProps) {
  const { data: session, status } = useSession()
  const router = useRouter()
  const [isAuthorized, setIsAuthorized] = useState(false)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    if (status === 'loading') return
    
    // If no role is required, grant access
    if (!requiredRole) {
      setIsAuthorized(true)
      setIsLoading(false)
      return
    }
    
    // Check if user has the required role
    const hasRequiredRole = () => {
      if (!session?.user?.role) return false
      
      const userRole = getAuthRoleName(session.user) as Role | undefined
      const requiredRoles = Array.isArray(requiredRole) ? requiredRole : [requiredRole]
      
      // Super admin has access to everything
      if (isSuperAdminUser(session.user)) return true
      
      return !!userRole && requiredRoles.includes(userRole)
    }
    
    if (hasRequiredRole()) {
      setIsAuthorized(true)
    } else {
      // If not authorized, redirect to dashboard
      router.push('/dashboard')
    }
    
    setIsLoading(false)
  }, [session, status, requiredRole, router])

  // Show loading state
  if (isLoading || status === 'loading') {
    return loadingComponent || (
      <div className="flex flex-col items-center justify-center min-h-[60vh] bg-gray-50">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
        <p className="mt-4 text-lg font-medium text-gray-600">Loading...</p>
      </div>
    )
  }

  // If not authorized, show unauthorized component
  if (!isAuthorized) {
    return <Unauthorized />
  }

  return <>{children}</>
}

export function withRoleBasedLayout(
  Component: React.ComponentType<any>,
  options?: {
    requiredRole?: Role | Role[]
    loadingComponent?: ReactNode
  }
) {
  return function WithRoleBasedLayout(props: any) {
    return (
      <RoleBasedLayout 
        requiredRole={options?.requiredRole}
        loadingComponent={options?.loadingComponent}
      >
        <Component {...props} />
      </RoleBasedLayout>
    )
  }
}
