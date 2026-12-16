import { useSession } from "@/hooks/use-auth"

type UserRole = 'admin' | 'manager' | 'cashier' | 'inventory_manager'

export const usePermissions = () => {
  const { data: session } = useSession()
  
  const hasPermission = (requiredRole: UserRole | UserRole[]) => {
    if (!session?.user?.role) return false
    
    const userRole = session.user.role as UserRole
    const requiredRoles = Array.isArray(requiredRole) ? requiredRole : [requiredRole]
    
    // Admin has all permissions
    if (userRole === 'admin') return true
    
    // Check if user's role is in the required roles
    return requiredRoles.includes(userRole)
  }
  
  const isAdmin = session?.user?.role === 'admin'
  const isManager = session?.user?.role === 'manager'
  const isCashier = session?.user?.role === 'cashier'
  const isInventoryManager = session?.user?.role === 'inventory_manager'
  
  return {
    hasPermission,
    isAdmin,
    isManager,
    isCashier,
    isInventoryManager,
    userRole: session?.user?.role as UserRole | undefined,
  }
}
