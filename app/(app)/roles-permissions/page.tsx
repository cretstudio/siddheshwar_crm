"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  AlertTriangle,
  BadgePercent,
  BarChart3,
  Bell,
  Calculator,
  CheckCircle2,
  Edit,
  Eye,
  GitBranch,
  Home,
  ImageIcon,
  Landmark,
  Loader2,
  Lock,
  MoreHorizontal,
  Package,
  PanelsTopLeft,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Trash2,
  Truck,
  Users,
  Warehouse,
  XCircle,
} from "lucide-react"

import { TablePagination } from "@/components/table-pagination"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import { formatDisplayDate } from "@/lib/date"

const modules = [
  "Dashboard",
  "Offline Sale",
  "Media Library",
  "Products",
  "Sales",
  "Lead Sources",
  "Inventory",
  "Customers",
  "Bank Accounts",
  "Expenses",
  "Marketing",
  "Operations",
  "Notifications",
  "Shipping",
  "Reports",
  "Page Builder",
  "App",
] as const

const assignableModules = modules
const defaultRolesPageSize = 10

const permissionTypes = ["view", "add", "edit", "delete"] as const

type ModuleName = (typeof modules)[number]
type PermissionType = (typeof permissionTypes)[number]
type PermissionMap = Record<ModuleName, Record<PermissionType, boolean>>
type RoleStatus = "active" | "inactive"

const moduleOptions: Record<
  ModuleName,
  { icon: typeof Home }
> = {
  Dashboard: { icon: Home },
  "Offline Sale": { icon: Calculator },
  "Media Library": { icon: ImageIcon },
  Products: { icon: Package },
  Sales: { icon: ShoppingCart },
  "Lead Sources": { icon: GitBranch },
  Inventory: { icon: Warehouse },
  Customers: { icon: Users },
  "Bank Accounts": { icon: Landmark },
  Expenses: { icon: Calculator },
  Marketing: { icon: BadgePercent },
  Operations: { icon: Truck },
  Notifications: { icon: Bell },
  Shipping: { icon: Truck },
  Reports: { icon: BarChart3 },
  "Page Builder": { icon: PanelsTopLeft },
  App: { icon: Smartphone },
}

type AssignedUser = {
  id?: string
  name: string
  userType?: string
  department?: string
  status?: RoleStatus
}

type AdminRole = {
  id: string
  name: string
  description: string
  usersAssigned: number
  status: RoleStatus
  lastUpdated: string
  isDefault: boolean
  isProtected?: boolean
  permissions: PermissionMap
  users: AssignedUser[]
}

type ApiRolePermission = {
  accessElement?: string | null
}

type ApiAssignedUser = {
  id?: string
  name?: string | null
  userType?: string | null
}

type ApiRole = {
  id?: string
  name?: string | null
  description?: string | null
  createdAt?: string | null
  updatedAt?: string | null
  status?: string | null
  permissions?: ApiRolePermission[]
  assignedUsersCount?: number | string | null
  totalAssignedUsers?: number | string | null
  assignedUsers?: ApiAssignedUser[]
}

type RolesResponse = {
  roles?: ApiRole[]
  total?: number | string
  totalAssignedUsers?: number | string
}

type RoleForm = {
  name: string
  description: string
  permissions: PermissionMap
}

const emptyPermissions = (): PermissionMap =>
  modules.reduce((acc, moduleName) => {
    acc[moduleName] = { view: false, add: false, edit: false, delete: false }
    return acc
  }, {} as PermissionMap)

const buildPermissions = (access: Partial<Record<ModuleName, PermissionType[]>>, fallback: PermissionType[] = []) => {
  const permissions = emptyPermissions()

  modules.forEach((moduleName) => {
    const modulePermissions = access[moduleName] ?? fallback
    modulePermissions.forEach((permission) => {
      permissions[moduleName][permission] = true
    })
  })

  return permissions
}

const defaultRoles: AdminRole[] = [
  {
    id: "super-admin",
    name: "Super Admin",
    description: "Full administrative access across all modules.",
    usersAssigned: 2,
    status: "active",
    lastUpdated: "2026-06-18",
    isDefault: true,
    isProtected: true,
    permissions: buildPermissions({}, ["view", "add", "edit", "delete"]),
    users: [
      { name: "Anita Sharma", department: "Management", status: "active" },
      { name: "Rahul Mehta", department: "Administration", status: "active" },
    ],
  },
  {
    id: "management",
    name: "Management",
    description: "Access to business reports, teams, and operational modules.",
    usersAssigned: 5,
    status: "active",
    lastUpdated: "2026-06-16",
    isDefault: true,
    permissions: buildPermissions({}, ["view", "add", "edit"]),
    users: [
      { name: "Neha Jain", department: "Management", status: "active" },
      { name: "Vikram Rao", department: "Reports", status: "active" },
      { name: "Priya Shah", department: "Operations", status: "inactive" },
    ],
  },
  {
    id: "sales-pos",
    name: "Sales / POS",
    description: "Point of sale, customer lookup, and order handling access.",
    usersAssigned: 12,
    status: "active",
    lastUpdated: "2026-06-14",
    isDefault: true,
    permissions: buildPermissions({
      Dashboard: ["view"],
      "Offline Sale": ["view", "add", "edit"],
      Sales: ["view", "add", "edit"],
      "Media Library": ["view"],
      Products: ["view"],
      Inventory: ["view"],
      Customers: ["view", "add", "edit"],
      Marketing: ["view"],
    }),
    users: [
      { name: "Sonal Kapoor", department: "Sales", status: "active" },
      { name: "Imran Khan", department: "POS", status: "active" },
    ],
  },
  {
    id: "inventory",
    name: "Inventory",
    description: "Manage stock, barcodes, product quantities, and inventory reports.",
    usersAssigned: 6,
    status: "active",
    lastUpdated: "2026-06-12",
    isDefault: true,
    permissions: buildPermissions({
      Dashboard: ["view"],
      Products: ["view", "add", "edit"],
      Inventory: ["view", "add", "edit", "delete"],
      Reports: ["view"],
      Operations: ["view"],
    }),
    users: [
      { name: "Karan Patel", department: "Inventory", status: "active" },
      { name: "Meera Nair", department: "Inventory", status: "active" },
    ],
  },
  {
    id: "order-management",
    name: "Order Management",
    description: "Manage orders from every sales source, shipping, and notifications.",
    usersAssigned: 8,
    status: "active",
    lastUpdated: "2026-06-10",
    isDefault: true,
    permissions: buildPermissions({
      Dashboard: ["view"],
      Products: ["view"],
      Sales: ["view", "add", "edit"],
      Customers: ["view"],
      Marketing: ["view", "add"],
      Operations: ["view", "add", "edit"],
      Reports: ["view"],
    }),
    users: [{ name: "Deepak Verma", department: "Operations", status: "active" }],
  },
  {
    id: "customer-support",
    name: "Customer Support",
    description: "Support customer queries, reviews, referrals, wallet, and consultations.",
    usersAssigned: 7,
    status: "active",
    lastUpdated: "2026-06-09",
    isDefault: true,
    permissions: buildPermissions({
      Dashboard: ["view"],
      Customers: ["view", "add", "edit"],
      Products: ["view", "add", "edit"],
      Marketing: ["view", "add", "edit"],
      Operations: ["view", "add", "edit"],
    }),
    users: [
      { name: "Asha Reddy", department: "Customer Support", status: "active" },
      { name: "Nitin Das", department: "Customer Support", status: "inactive" },
    ],
  },
]

const createBlankForm = (): RoleForm => ({
  name: "",
  description: "",
  permissions: emptyPermissions(),
})

const copyPermissions = (permissions: PermissionMap): PermissionMap =>
  modules.reduce((acc, moduleName) => {
    acc[moduleName] = { ...permissions[moduleName] }
    return acc
  }, {} as PermissionMap)

const toAccessElement = (moduleName: ModuleName) =>
  moduleName.trim()

const normalizeAccessElement = (accessElement: string) =>
  accessElement
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

const isSuperAdminRoleName = (roleName: string) => {
  const normalizedName = normalizeAccessElement(roleName)
  return normalizedName === "super-admin" || normalizedName === "superadmin"
}

const buildPermissionsFromApi = (apiPermissions: ApiRolePermission[] = []) => {
  const accessElements = apiPermissions
    .map((permission) => permission.accessElement)
    .filter((accessElement): accessElement is string => Boolean(accessElement))
    .map(normalizeAccessElement)

  if (accessElements.includes("all-administrator-access")) {
    return buildPermissions({}, ["view", "add", "edit", "delete"])
  }

  const access = modules.reduce((acc, moduleName) => {
    const moduleAccessElements = moduleName === "Page Builder"
      ? [normalizeAccessElement(toAccessElement(moduleName)), "cms"]
      : moduleName === "Offline Sale"
        ? [normalizeAccessElement(toAccessElement(moduleName)), "pos-billing"]
        : [normalizeAccessElement(toAccessElement(moduleName))]
    if (moduleAccessElements.some((accessElement) => accessElements.includes(accessElement))) {
      acc[moduleName] = ["view", "add", "edit", "delete"]
    }

    return acc
  }, {} as Partial<Record<ModuleName, PermissionType[]>>)

  return buildPermissions(access)
}

const toNumber = (value: number | string | null | undefined, fallback = 0) => {
  const numberValue = Number(value)
  return Number.isFinite(numberValue) ? numberValue : fallback
}

const normalizeRole = (role: ApiRole, index: number): AdminRole => {
  const updatedAt = role.updatedAt || role.createdAt || new Date().toISOString()
  const roleName = role.name?.trim() || `Role ${index + 1}`
  const assignedUsers = role.assignedUsers || []

  return {
    id: role.id || `role-${index + 1}`,
    name: roleName,
    description: role.description?.trim() || "No description",
    usersAssigned: toNumber(role.totalAssignedUsers, toNumber(role.assignedUsersCount, assignedUsers.length)),
    status: role.status?.toLowerCase?.() === "inactive" ? "inactive" : "active",
    lastUpdated: updatedAt,
    isDefault: false,
    isProtected: isSuperAdminRoleName(roleName),
    permissions: buildPermissionsFromApi(role.permissions),
    users: assignedUsers.map((user, userIndex) => ({
      id: user.id || `${role.id || roleName}-user-${userIndex + 1}`,
      name: user.name?.trim() || `User ${userIndex + 1}`,
      userType: user.userType || undefined,
    })),
  }
}

const normalizeRoleDetail = (role: ApiRole, fallbackRole: AdminRole) => ({
  ...normalizeRole({ ...role, id: role.id || fallbackRole.id, name: role.name || fallbackRole.name }, 0),
  isDefault: fallbackRole.isDefault,
  isProtected: fallbackRole.isProtected,
})

const getSelectedModuleNames = (permissions: PermissionMap) =>
  modules.filter((moduleName) => permissionTypes.every((permission) => permissions[moduleName][permission]))

let rolesListRequest: Promise<{ roles: AdminRole[]; stats: { total: number; assigned: number } }> | null = null

const fetchRolesList = () => {
  if (!rolesListRequest) {
    rolesListRequest = (async () => {
      const params = new URLSearchParams({
        page: "1",
        itemPerPage: "100",
        sortBy: "createdAt",
        order: "desc",
      })
      const response = await apiFetch(`${API_ROUTES.roles.base}?${params.toString()}`)
      const data: RolesResponse = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(getApiErrorMessage(data, "Unable to load roles"))
      }

      const nextRoles = (data.roles || []).map(normalizeRole)

      return {
        roles: nextRoles,
        stats: {
          total: toNumber(data.total, nextRoles.length),
          assigned: toNumber(
            data.totalAssignedUsers,
            nextRoles.reduce((sum, role) => sum + role.usersAssigned, 0)
          ),
        },
      }
    })().finally(() => {
      rolesListRequest = null
    })
  }

  return rolesListRequest
}

const toCreateRolePayload = (form: RoleForm) => ({
  name: form.name.trim(),
  description: form.description.trim() || undefined,
  permissions: assignableModules
    .filter((moduleName) => permissionTypes.every((permission) => form.permissions[moduleName][permission]))
    .map((moduleName) => ({ accessElement: toAccessElement(moduleName) })),
})

const getApiErrorMessage = (data: any, fallback: string) =>
  data?.message || data?.error || data?.errors?.[0]?.message || fallback

export default function RolesPermissionsPage() {
  const [roles, setRoles] = useState<AdminRole[]>([])
  const [roleStats, setRoleStats] = useState({ total: 0, assigned: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const route = "/roles-permissions"
  const [searchTerm, setSearchTerm] = useFilterPrefs(route, "searchTerm", "")
  const [roleDialogOpen, setRoleDialogOpen] = useState(false)
  const [detailsRole, setDetailsRole] = useState<AdminRole | null>(null)
  const [detailsLoading, setDetailsLoading] = useState(false)
  const [detailsError, setDetailsError] = useState("")
  const [editingRole, setEditingRole] = useState<AdminRole | null>(null)
  const [roleForm, setRoleForm] = useState<RoleForm>(createBlankForm)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmAction, setConfirmAction] = useState<{
    type: "delete"
    role: AdminRole
  } | null>(null)
  const [page, setPage] = useFilterPrefs(route, "page", 1)
  const [pageSize, setPageSize] = useFilterPrefs(route, "pageSize", defaultRolesPageSize)
  const { toast } = useToast()

  const loadRoles = useCallback(async (shouldApply: () => boolean = () => true) => {
    setLoading(true)
    setError("")

    try {
      const data = await fetchRolesList()

      if (!shouldApply()) {
        return
      }

      setRoles(data.roles)
      setRoleStats(data.stats)
    } catch (error) {
      if (!shouldApply()) {
        return
      }

      setError(error instanceof Error ? error.message : "Unable to load roles")
      setRoles([])
      setRoleStats({ total: 0, assigned: 0 })
    } finally {
      if (shouldApply()) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    let active = true

    loadRoles(() => active)

    return () => {
      active = false
    }
  }, [loadRoles])

  const filteredRoles = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase()

    return roles.filter((role) => {
      const matchesSearch =
        !normalizedSearch ||
        role.name.toLowerCase().includes(normalizedSearch) ||
        role.description.toLowerCase().includes(normalizedSearch)

      return matchesSearch
    })
  }, [roles, searchTerm])

  const totalPages = Math.max(1, Math.ceil(filteredRoles.length / pageSize))
  const paginatedRoles = filteredRoles.slice((page - 1) * pageSize, page * pageSize)

  useEffect(() => {
    setPage(1)
  }, [pageSize, searchTerm])

  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  const openAddRole = () => {
    setEditingRole(null)
    setRoleForm(createBlankForm())
    setRoleDialogOpen(true)
  }

  const openEditRole = (role: AdminRole) => {
    setEditingRole(role)
    setRoleForm({
      name: role.name,
      description: role.description,
      permissions: copyPermissions(role.permissions),
    })
    setRoleDialogOpen(true)
  }

  const openRoleDetails = async (role: AdminRole) => {
    setDetailsRole(role)
    setDetailsLoading(true)
    setDetailsError("")

    try {
      const response = await apiFetch(`${API_ROUTES.roles.base}/${role.id}`)
      const data: ApiRole = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(getApiErrorMessage(data, "Unable to load role details"))
      }

      setDetailsRole(normalizeRoleDetail(data, role))
    } catch (error) {
      setDetailsError(error instanceof Error ? error.message : "Unable to load role details")
    } finally {
      setDetailsLoading(false)
    }
  }

  const setModulePermissions = (moduleName: ModuleName, checked: boolean) => {
    setRoleForm((current) => ({
      ...current,
      permissions: {
        ...current.permissions,
        [moduleName]: {
          view: checked,
          add: checked,
          edit: checked,
          delete: checked,
        },
      },
    }))
  }

  const handleSaveRole = async () => {
    if (!roleForm.name.trim()) {
      toast({
        title: "Role name required",
        description: "Enter a role name before saving.",
        variant: "destructive",
      })
      return
    }

    if (isSuperAdminRoleName(roleForm.name)) {
      toast({
        title: "Reserved role name",
        description: "Super admin access cannot be created or edited from this screen.",
        variant: "destructive",
      })
      return
    }

    const createRolePayload = toCreateRolePayload(roleForm)
    if (!editingRole && createRolePayload.permissions.length === 0) {
      toast({
        title: "Module access required",
        description: "Select at least one module before creating the role.",
        variant: "destructive",
      })
      return
    }

    if (
      assignableModules.every((moduleName) =>
        permissionTypes.every((permission) => roleForm.permissions[moduleName][permission]),
      )
    ) {
      toast({
        title: "Full access restricted",
        description: "Access to every available module cannot be assigned from this screen.",
        variant: "destructive",
      })
      return
    }

    setSaving(true)

    try {
      if (editingRole) {
        const response = await apiFetch(`${API_ROUTES.roles.base}/${editingRole.id}`, {
          method: "PATCH",
          body: JSON.stringify(createRolePayload),
        })

        const data = await response.json().catch(() => ({}))

        if (!response.ok) {
          throw new Error(getApiErrorMessage(data, "Role not updated"))
        }

        const updatedRole = data.data || data.role || data
        const nextRole: AdminRole = updatedRole.id
          ? normalizeRoleDetail(updatedRole, editingRole)
          : {
              ...editingRole,
              name: roleForm.name.trim(),
              description: roleForm.description.trim() || "No description",
              permissions: copyPermissions(roleForm.permissions),
              lastUpdated: new Date().toISOString(),
            }

        setRoles((currentRoles) =>
          currentRoles.map((role) => (role.id === editingRole.id ? { ...nextRole, users: role.users } : role))
        )
        toast({
          title: "Role updated",
          description: data.message || `${roleForm.name.trim()} permissions have been saved.`,
        })
      } else {
        const response = await apiFetch(API_ROUTES.roles.base, {
          method: "POST",
          body: JSON.stringify(createRolePayload),
        })

        const data = await response.json().catch(() => ({}))

        if (!response.ok) {
          throw new Error(getApiErrorMessage(data, "Role not created"))
        }

        const roleName = createRolePayload.name
        const createdRole = data.data || data.role || data

        const nextRole: AdminRole = {
          id: createdRole.id || `${roleName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`,
          name: createdRole.name || roleName,
          description: createdRole.description || createRolePayload.description || "Custom admin role.",
          usersAssigned: toNumber(createdRole.assignedUsersCount),
          status: createdRole.status?.toLowerCase?.() === "inactive" ? "inactive" : "active",
          lastUpdated: (createdRole.updatedAt || createdRole.createdAt || new Date().toISOString()).slice(0, 10),
          isDefault: false,
          permissions: copyPermissions(roleForm.permissions),
          users: [],
        }

        setRoles((currentRoles) => [nextRole, ...currentRoles])
        setRoleStats((currentStats) => ({
          total: currentStats.total + 1,
          assigned: currentStats.assigned + nextRole.usersAssigned,
        }))
        toast({
          title: "Role created",
          description: data.message || "Role created successfully",
        })
      }

      setRoleDialogOpen(false)
    } catch (error) {
      toast({
        title: "Role not created",
        description: error instanceof Error ? error.message : "Role not created",
        variant: "destructive",
      })
    } finally {
      setSaving(false)
    }
  }

  const handleConfirmAction = async () => {
    if (!confirmAction) return

    if (confirmAction.type === "delete") {
      if (confirmAction.role.isProtected) {
        toast({
          title: "Protected role",
          description: "Super admin roles cannot be deleted.",
          variant: "destructive",
        })
        setConfirmAction(null)
        return
      }

      setDeleting(true)

      try {
        const response = await apiFetch(`${API_ROUTES.roles.base}/${confirmAction.role.id}`, {
          method: "DELETE",
        })
        const data = await response.json().catch(() => ({}))

        if (!response.ok) {
          throw new Error(getApiErrorMessage(data, "Role not deleted"))
        }

        setRoles((currentRoles) => currentRoles.filter((role) => role.id !== confirmAction.role.id))
        setRoleStats((currentStats) => ({
          total: Math.max(0, currentStats.total - 1),
          assigned: Math.max(0, currentStats.assigned - confirmAction.role.usersAssigned),
        }))
        toast({
          title: "Role deleted",
          description: data.message || `${confirmAction.role.name} has been removed.`,
        })
        setConfirmAction(null)
      } catch (error) {
        toast({
          title: "Role not deleted",
          description: error instanceof Error ? error.message : "Role not deleted",
          variant: "destructive",
        })
      } finally {
        setDeleting(false)
      }
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <Skeleton className="h-9 w-64" />
            <Skeleton className="h-5 w-80 max-w-full" />
          </div>
          <Skeleton className="h-10 w-32" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 2 }).map((_, index) => (
            <Skeleton key={index} className="h-28 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-[420px] rounded-xl" />
      </div>
    )
  }

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>Unable to load roles</AlertTitle>
        <AlertDescription className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <span>{error}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadRoles()}
          >
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-normal">Roles & Permissions</h1>
          <p className="text-muted-foreground">Manage admin roles and module access</p>
        </div>
        <Button onClick={openAddRole} className="w-full sm:w-auto">
          <Plus className="h-4 w-4" />
          Add Role
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <KpiCard title="Total Roles" value={roleStats.total} icon={ShieldCheck} />
        <KpiCard title="Total Assigned Roles" value={roleStats.assigned} icon={Users} />
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <CardTitle>Roles</CardTitle>
              <p className="text-sm text-muted-foreground">Default and custom admin access profiles</p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative sm:w-72">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  className="pl-9"
                />
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  setSearchTerm("")
                }}
              >
                <RotateCcw className="h-4 w-4" />
                Reset Filters
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {filteredRoles.length === 0 ? (
            <div className="flex min-h-[280px] flex-col items-center justify-center rounded-xl border border-dashed text-center">
              <ShieldCheck className="h-10 w-10 text-muted-foreground" />
              <h2 className="mt-3 text-base font-semibold">No roles found</h2>
              <p className="mt-1 text-sm text-muted-foreground">Reset filters or add a custom role.</p>
              <Button variant="outline" className="mt-4" onClick={openAddRole}>
                <Plus className="h-4 w-4" />
                Add Role
              </Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Role Name</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Users Assigned</TableHead>
                  <TableHead>Last Updated</TableHead>
                  <TableHead className="w-16 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedRoles.map((role) => (
                  <TableRow key={role.id} className={cn(role.isProtected && "bg-slate-50/80 hover:bg-slate-50")}>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{role.name}</span>
                        {role.isProtected ? (
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
                            <Lock className="h-3.5 w-3.5" />
                            <span className="sr-only">Protected role</span>
                          </span>
                        ) : (
                          null
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-[360px] text-muted-foreground">{role.description}</TableCell>
                    <TableCell>{role.usersAssigned}</TableCell>
                    <TableCell>{formatDisplayDate(role.lastUpdated)}</TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" aria-label={`Actions for ${role.name}`}>
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => openRoleDetails(role)}>
                            <Eye className="mr-2 h-4 w-4" />
                            View Role
                          </DropdownMenuItem>
                          {!role.isProtected && (
                            <DropdownMenuItem onClick={() => openEditRole(role)}>
                              <Edit className="mr-2 h-4 w-4" />
                              Edit Role
                            </DropdownMenuItem>
                          )}
                          {!role.isDefault && !role.isProtected && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-red-600 focus:text-red-600"
                                onClick={() => setConfirmAction({ type: "delete", role })}
                              >
                                <Trash2 className="mr-2 h-4 w-4" />
                                Delete Role
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {filteredRoles.length > 0 && (
            <TablePagination page={page} totalItems={filteredRoles.length} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} itemLabel="roles" />
          )}
        </CardContent>
      </Card>

      <RoleFormDialog
        open={roleDialogOpen}
        onOpenChange={setRoleDialogOpen}
        editingRole={editingRole}
        roleForm={roleForm}
        setRoleForm={setRoleForm}
        saving={saving}
        setModulePermissions={setModulePermissions}
        onSave={handleSaveRole}
      />

      <RoleDetailsDrawer
        role={detailsRole}
        loading={detailsLoading}
        error={detailsError}
        onRetry={() => detailsRole && openRoleDetails(detailsRole)}
        onOpenChange={(open) => {
          if (!open) {
            setDetailsRole(null)
            setDetailsError("")
          }
        }}
      />

      <AlertDialog open={!!confirmAction} onOpenChange={(open) => !open && setConfirmAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete role?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction ? `This removes ${confirmAction.role.name}. This action cannot be undone.` : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault()
                void handleConfirmAction()
              }}
              disabled={deleting}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {deleting ? "Deleting..." : "Confirm"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function KpiCard({
  title,
  value,
  icon: Icon,
}: {
  title: string
  value: number
  icon: React.ComponentType<{ className?: string }>
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
      </CardContent>
    </Card>
  )
}

function StatusBadge({ status }: { status: RoleStatus }) {
  return status === "active" ? (
    <Badge className="gap-1">
      <CheckCircle2 className="h-3 w-3" />
      Active
    </Badge>
  ) : (
    <Badge variant="outline" className="gap-1 text-muted-foreground">
      <XCircle className="h-3 w-3" />
      Inactive
    </Badge>
  )
}

function RoleFormDialog({
  open,
  onOpenChange,
  editingRole,
  roleForm,
  setRoleForm,
  saving,
  setModulePermissions,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  editingRole: AdminRole | null
  roleForm: RoleForm
  setRoleForm: React.Dispatch<React.SetStateAction<RoleForm>>
  saving: boolean
  setModulePermissions: (moduleName: ModuleName, checked: boolean) => void
  onSave: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] max-w-3xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b px-5 py-3.5">
          <DialogTitle>{editingRole ? "Edit Role" : "Add Role"}</DialogTitle>
          <DialogDescription>
            {editingRole ? "Update role information and module permissions." : "Create a custom admin role with module access."}
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="max-h-[calc(100dvh-11rem)]">
          <div className="space-y-5 p-5">
            <section className="grid gap-4 md:grid-cols-[200px_1fr]">
              <div>
                <h2 className="text-sm font-semibold">Basic Information</h2>
                <p className="text-sm text-muted-foreground">Name the role and describe its operational purpose.</p>
              </div>
              <div className="grid gap-4">
                <div className="space-y-2">
                  <Label htmlFor="role-name">Role Name *</Label>
                  <Input
                    id="role-name"
                    value={roleForm.name}
                    onChange={(event) => setRoleForm((current) => ({ ...current, name: event.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="role-description">Description</Label>
                  <Textarea
                    id="role-description"
                    value={roleForm.description}
                    onChange={(event) =>
                      setRoleForm((current) => ({ ...current, description: event.target.value }))
                    }
                    rows={3}
                  />
                </div>
              </div>
            </section>

            <Separator />

            <section className="space-y-3">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <h2 className="text-sm font-semibold">Module Access</h2>
                  <p className="text-sm text-muted-foreground">Select one or more sidebar modules for this role.</p>
                </div>
              </div>
              <div>
                <PermissionMatrix
                  permissions={roleForm.permissions}
                  editable
                  onModuleChange={setModulePermissions}
                />
              </div>
            </section>
          </div>
        </ScrollArea>

        <div className="z-10 flex shrink-0 flex-col-reverse gap-2 border-t bg-white px-5 py-3 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={onSave} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {saving ? (editingRole ? "Saving..." : "Creating...") : editingRole ? "Save Role" : "Create Role"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function PermissionMatrix({
  permissions,
  editable = false,
  onModuleChange,
}: {
  permissions: PermissionMap
  editable?: boolean
  onModuleChange?: (moduleName: ModuleName, checked: boolean) => void
}) {
  const visibleModules = editable ? assignableModules : modules

  return (
    <div className="flex flex-wrap gap-2">
      {visibleModules.map((moduleName) => {
        const Icon = moduleOptions[moduleName].icon
        const moduleSelected = permissionTypes.every((permission) => permissions[moduleName][permission])

        return (
          <Button
            key={moduleName}
            type="button"
            variant={moduleSelected ? "default" : "outline"}
            className={cn(
              "h-10 gap-2 rounded-full px-3",
              !editable && "cursor-default",
            )}
            onClick={() => onModuleChange?.(moduleName, !moduleSelected)}
            disabled={!editable}
            aria-pressed={moduleSelected}
          >
            <Icon className="h-4 w-4" />
            {moduleName}
            {moduleSelected && <CheckCircle2 className="h-3.5 w-3.5" />}
          </Button>
        )
      })}
    </div>
  )
}

function RoleDetailsDrawer({
  role,
  loading,
  error,
  onRetry,
  onOpenChange,
}: {
  role: AdminRole | null
  loading: boolean
  error: string
  onRetry: () => void
  onOpenChange: (open: boolean) => void
}) {
  const selectedModules = role ? getSelectedModuleNames(role.permissions) : []

  return (
    <Sheet open={!!role} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-3xl">
        {role && (
          <>
            <SheetHeader className="border-b px-5 py-4">
              <SheetTitle>{role.name}</SheetTitle>
              <SheetDescription>Role information, permissions, and assigned users.</SheetDescription>
            </SheetHeader>
            <ScrollArea className="min-h-0 flex-1">
              <div className="space-y-6 p-5">
                {loading && (
                  <div className="flex items-center gap-2 rounded-lg border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading role details...
                  </div>
                )}

                {error && (
                  <Alert variant="destructive">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertTitle>Unable to load role details</AlertTitle>
                    <AlertDescription className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <span>{error}</span>
                      <Button variant="outline" size="sm" onClick={onRetry}>
                        Retry
                      </Button>
                    </AlertDescription>
                  </Alert>
                )}

                <section className="space-y-3">
                  <h2 className="text-sm font-semibold">Role Information</h2>
                  <div className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2">
                    <InfoItem label="Role Name" value={role.name} />
                    <InfoItem label="Last Updated" value={formatDisplayDate(role.lastUpdated)} />
                    <InfoItem label="Assigned Users" value={role.usersAssigned} />
                    <div className="sm:col-span-2">
                      <InfoItem label="Description" value={role.description} />
                    </div>
                  </div>
                </section>

                <section className="space-y-3">
                  <h2 className="text-sm font-semibold">Permissions</h2>
                  {selectedModules.length > 0 ? (
                    <div className="flex flex-wrap gap-2 rounded-xl border p-4">
                      {selectedModules.map((moduleName) => (
                        <Badge key={moduleName} variant="outline" className="px-3 py-1 text-sm font-medium">
                          {moduleName}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                      No permissions assigned
                    </div>
                  )}
                </section>

                <section className="space-y-3">
                  <h2 className="text-sm font-semibold">Users Assigned</h2>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {role.users.length > 0 ? (
                        role.users.map((user) => (
                          <TableRow key={user.id || user.name}>
                            <TableCell className="font-medium">{user.name}</TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell className="py-8 text-center text-muted-foreground">
                            No users assigned
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </section>
              </div>
            </ScrollArea>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

function InfoItem({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium uppercase text-muted-foreground">{label}</p>
      <div className="text-sm font-medium">{value}</div>
    </div>
  )
}
