'use client'

import { useSession } from '@/hooks/use-auth'
import { useRouter } from 'next/navigation'
import { useEffect, ReactNode } from 'react'
import Unauthorized from '@/components/unauthorized'
import { getAuthRoleName, isSuperAdminUser } from '@/lib/store/auth-slice'

type Role = 'admin' | 'manager' | 'cashier' | 'inventory_manager' | 'superAdmin'

interface WithAuthProps {
  children: ReactNode
  requiredRole?: Role | Role[]
}

export function WithAuth({ children, requiredRole }: WithAuthProps) {
  const { data: session, status } = useSession()
  const router = useRouter()

  useEffect(() => {
    if (status === 'loading') return
    
    // If no session, redirect to signin
    if (!session) {
      router.replace(`/admin/login?callbackUrl=${encodeURIComponent(window.location.pathname)}`)
    }
  }, [session, status, router])

  // Show loading state
  if (status === 'loading' || !session) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
      </div>
    )
  }

  // Check if user has required role
  const hasRequiredRole = () => {
    if (!requiredRole) return true
    
    const userRole = getAuthRoleName(session.user) as Role | undefined
    if (!userRole) return false
    
    // Super admin has access to everything
    if (isSuperAdminUser(session.user)) return true
    
    // Check if user's role is in the required roles
    const requiredRoles = Array.isArray(requiredRole) ? requiredRole : [requiredRole]
    return requiredRoles.includes(userRole)
  }

  // If user doesn't have required role, show unauthorized
  if (!hasRequiredRole()) {
    return <Unauthorized />
  }

  return <>{children}</>
}

// Helper HOCs for specific roles
export const withAdminAuth = (Component: React.ComponentType) => {
  return function WithAdminAuth(props: any) {
    return (
      <WithAuth requiredRole="admin">
        <Component {...props} />
      </WithAuth>
    )
  }
}

export const withManagerAuth = (Component: React.ComponentType) => {
  return function WithManagerAuth(props: any) {
    return (
      <WithAuth requiredRole={['admin', 'manager']}>
        <Component {...props} />
      </WithAuth>
    )
  }
}

export const withCashierAuth = (Component: React.ComponentType) => {
  return function WithCashierAuth(props: any) {
    return (
      <WithAuth requiredRole={['admin', 'cashier']}>
        <Component {...props} />
      </WithAuth>
    )
  }
}
