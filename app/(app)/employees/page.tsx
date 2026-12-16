"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Edit, Loader2, MoreHorizontal, Plus, Search, Trash2, UserRound, Users } from "lucide-react"

import { TablePagination } from "@/components/table-pagination"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useToast } from "@/hooks/use-toast"
import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { formatAdminPhone } from "@/lib/admin-phone-display"
import { formatDisplayDate } from "@/lib/date"

type EmployeeDepartment = "sales" | "billing" | "inventory" | "operations" | "management"
type EmployeeRole = string

type Employee = {
  _id: string
  name: string
  employeeCode: string
  phone: string
  department: EmployeeDepartment
  role: EmployeeRole
  roleId: string
  roleName: string
  isActive: boolean
  lastLogin?: string
  createdAt: string
}

type EmployeeForm = Pick<Employee, "name" | "employeeCode" | "phone" | "department" | "role" | "isActive"> & {
  roleId: string
}

type AdminRoleOption = {
  id: string
  name: string
}

type RolesResponse = {
  message?: string
  roles?: Array<{
    id?: string
    name?: string | null
  }>
}

type AdminUserResponse = {
  message?: string
  admins?: Array<{
    id?: string
    fullName?: string | null
    phone?: string | null
    status?: string | null
    roleId?: string | null
    employeeCode?: string | null
    createdAt?: string | null
    updatedAt?: string | null
    role?: {
      id?: string
      name?: string | null
    } | null
  }>
  total?: number | string
  activeEmployees?: number | string
}

const EMPTY_FORM: EmployeeForm = { name: "", employeeCode: "", phone: "", department: "sales", role: "sales_representative", roleId: "", isActive: true }
const defaultEmployeePageSize = 10

const isSuperAdminRoleName = (name: string) => {
  const normalizedName = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "")
  return normalizedName === "superadmin"
}

const toNumber = (value: number | string | undefined, fallback = 0) => {
  const numberValue = Number(value)
  return Number.isFinite(numberValue) ? numberValue : fallback
}

const normalizeAdminUser = (admin: NonNullable<AdminUserResponse["admins"]>[number], index: number): Employee => {
  const roleName = admin.role?.name?.trim() || "No Role"

  return {
    _id: admin.id || `admin-${index + 1}`,
    name: admin.fullName?.trim() || `Employee ${index + 1}`,
    employeeCode: admin.employeeCode?.trim() || "N/A",
    phone: admin.phone?.trim() || "N/A",
    department: "management",
    role: roleName,
    roleId: admin.roleId || admin.role?.id || "",
    roleName,
    isActive: admin.status === "ACTIVE",
    createdAt: admin.createdAt || admin.updatedAt || new Date().toISOString(),
  }
}

export default function EmployeesPage() {
  const { toast } = useToast()
  const [employees, setEmployees] = useState<Employee[]>([])
  const [employeeStats, setEmployeeStats] = useState({ total: 0, active: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const route = "/employees"
  const [search, setSearch] = useFilterPrefs(route, "search", "")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Employee | null>(null)
  const [form, setForm] = useState<EmployeeForm>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [roleOptions, setRoleOptions] = useState<AdminRoleOption[]>([])
  const [rolesLoading, setRolesLoading] = useState(false)
  const [rolesError, setRolesError] = useState("")
  const [employeeToDelete, setEmployeeToDelete] = useState<Employee | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [currentPage, setCurrentPage] = useFilterPrefs(route, "currentPage", 1)
  const [pageSize, setPageSize] = useFilterPrefs(route, "pageSize", defaultEmployeePageSize)

  const loadEmployees = useCallback(async () => {
    setLoading(true)
    setError("")

    try {
      const params = new URLSearchParams({
        page: String(currentPage),
        itemPerPage: String(pageSize),
        sortBy: "createdAt",
        order: "desc",
      })
      const normalizedSearch = search.trim()

      if (normalizedSearch) {
        params.set("search", normalizedSearch)
      }

      const response = await apiFetch(`${API_ROUTES.users.base}/admins?${params.toString()}`)
      const data: AdminUserResponse = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(data.message || "Unable to load employees")
      }

      const nextEmployees = (data.admins || []).map(normalizeAdminUser)

      setEmployees(nextEmployees)
      setEmployeeStats({
        total: toNumber(data.total, nextEmployees.length),
        active: toNumber(data.activeEmployees, nextEmployees.filter((employee) => employee.isActive).length),
      })
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to load employees")
      setEmployees([])
      setEmployeeStats({ total: 0, active: 0 })
    } finally {
      setLoading(false)
    }
  }, [currentPage, pageSize, search])

  useEffect(() => {
    setCurrentPage(1)
  }, [pageSize, search])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadEmployees()
    }, 300)

    return () => window.clearTimeout(timer)
  }, [loadEmployees])

  const filteredEmployees = useMemo(() => employees, [employees])

  const loadRoleOptions = async () => {
    setRolesLoading(true)
    setRolesError("")

    try {
      const params = new URLSearchParams({ page: "1", itemPerPage: "100", sortBy: "createdAt", order: "desc" })
      const response = await apiFetch(`${API_ROUTES.roles.base}?${params.toString()}`)
      const data: RolesResponse = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(data && "message" in data ? String(data.message) : "Unable to load roles")
      }

      setRoleOptions(
        (data.roles || [])
          .filter((role): role is { id: string; name?: string | null } => Boolean(role.id))
          .map((role) => ({ id: role.id, name: role.name?.trim() || "Unnamed Role" }))
          .filter((role) => !isSuperAdminRoleName(role.name))
      )
    } catch (error) {
      setRolesError(error instanceof Error ? error.message : "Unable to load roles")
      setRoleOptions([])
    } finally {
      setRolesLoading(false)
    }
  }

  useEffect(() => {
    if (dialogOpen) {
      void loadRoleOptions()
    }
  }, [dialogOpen])

  const openAdd = () => { setEditing(null); setForm(EMPTY_FORM); setDialogOpen(true) }
  const openEdit = (employee: Employee) => { setEditing(employee); setForm({ name: employee.name, employeeCode: employee.employeeCode, phone: employee.phone, department: employee.department, role: employee.role, roleId: employee.roleId, isActive: employee.isActive }); setDialogOpen(true) }
  const closeDialog = () => { if (!saving) { setDialogOpen(false); setEditing(null); setForm(EMPTY_FORM) } }

  const saveEmployee = async () => {
    if (!form.name.trim() || !form.employeeCode.trim() || !form.phone.trim() || !form.roleId) return toast({ title: "Required fields missing", description: "Complete all required employee fields.", variant: "destructive" })
    setSaving(true)
    if (editing) {
      try {
        const response = await apiFetch(`${API_ROUTES.users.base}/admins/${encodeURIComponent(editing._id)}`, {
          method: "PATCH",
          body: JSON.stringify({
            fullName: form.name.trim(),
            phone: form.phone.trim(),
            employeeCode: form.employeeCode.trim().toUpperCase(),
            roleId: form.roleId,
          }),
        })
        const data = await response.json().catch(() => ({}))

        if (!response.ok) {
          throw new Error(data?.message || data?.error || "Unable to save employee")
        }

        toast({ title: "Employee updated", description: data?.message })
        closeDialog()
        void loadEmployees()
      } catch (error) {
        toast({ title: "Unable to save employee", description: error instanceof Error ? error.message : "Unable to save employee", variant: "destructive" })
      } finally {
        setSaving(false)
      }
      return
    }

    try {
      const response = await apiFetch(`${API_ROUTES.auth.base}/admin/signup`, {
        method: "POST",
        body: JSON.stringify({
          fullName: form.name.trim(),
          phone: form.phone.trim(),
          roleId: form.roleId,
          employeeCode: form.employeeCode.trim().toUpperCase(),
        }),
      })
      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(data?.message || data?.error || "Unable to save employee")
      }

      toast({ title: "Employee created", description: data?.message })
      closeDialog(); loadEmployees()
    } catch (error) {
      toast({ title: "Unable to save employee", description: error instanceof Error ? error.message : "Unable to save employee", variant: "destructive" })
    } finally {
      setSaving(false)
    }
  }

  const deleteEmployee = async () => {
    if (!employeeToDelete) return

    setDeleting(true)

    try {
      const response = await apiFetch(`${API_ROUTES.users.base}/admins/${encodeURIComponent(employeeToDelete._id)}`, {
        method: "DELETE",
      })
      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(data?.message || data?.error || "Unable to delete employee")
      }

      toast({ title: "Employee deleted", description: data?.message })
      setEmployeeToDelete(null)
      void loadEmployees()
    } catch (error) {
      toast({ title: "Unable to delete employee", description: error instanceof Error ? error.message : "Unable to delete employee", variant: "destructive" })
    } finally {
      setDeleting(false)
    }
  }

  return <div className="space-y-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-3xl font-bold tracking-tight">Employee Management</h1><p className="mt-1 text-muted-foreground">Maintain one employee master across sales, billing, inventory, and operations.</p></div><Button onClick={openAdd}><Plus className="mr-2 h-4 w-4" /> Add Employee</Button></div>

    <div className="grid gap-4 sm:grid-cols-2"><SummaryCard label="Total Employees" value={employeeStats.total} icon={Users} /><SummaryCard label="Active Employees" value={employeeStats.active} icon={UserRound} /></div>

    <Card><CardHeader><CardTitle>Employee Directory</CardTitle><CardDescription>All employees, departments, roles, and account statuses.</CardDescription></CardHeader><CardContent>
      <div className="mb-6"><div className="relative max-w-xl"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={search} onChange={(event) => setSearch(event.target.value)} className="pl-9" /></div></div>
      {loading ? <div className="flex min-h-52 items-center justify-center text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading employees...</div> : error ? <div className="flex min-h-52 flex-col items-center justify-center gap-3"><p className="text-sm text-destructive">{error}</p><Button variant="outline" onClick={loadEmployees}>Try Again</Button></div> : !filteredEmployees.length ? <div className="flex min-h-52 flex-col items-center justify-center text-center"><Users className="mb-3 h-9 w-9 text-muted-foreground" /><p className="font-medium">No employees found</p></div> : <><div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Employee</TableHead><TableHead>Employee Code</TableHead><TableHead>Role</TableHead><TableHead>Phone Number</TableHead><TableHead>Status</TableHead><TableHead>Joined</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader><TableBody>{filteredEmployees.map((employee) => <TableRow key={employee._id}><TableCell><p className="font-medium">{employee.name}</p><p className="text-xs text-muted-foreground">Joined {formatDisplayDate(employee.createdAt)}</p></TableCell><TableCell className="font-mono text-sm">{employee.employeeCode}</TableCell><TableCell><Badge variant="outline">{employee.roleName}</Badge></TableCell><TableCell>{formatAdminPhone(employee.phone, "-")}</TableCell><TableCell><Badge variant={employee.isActive ? "default" : "secondary"}>{employee.isActive ? "Active" : "Inactive"}</Badge></TableCell><TableCell>{formatDisplayDate(employee.createdAt)}</TableCell><TableCell className="text-right"><DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Actions for ${employee.name}`}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onClick={() => openEdit(employee)}><Edit className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem><DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setEmployeeToDelete(employee)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem></DropdownMenuContent></DropdownMenu></TableCell></TableRow>)}</TableBody></Table></div><TablePagination page={currentPage} totalItems={employeeStats.total} pageSize={pageSize} onPageChange={setCurrentPage} onPageSizeChange={setPageSize} itemLabel="employees" /></>}
    </CardContent></Card>

    <EmployeeDialog
      open={dialogOpen}
      editing={editing}
      form={form}
      saving={saving}
      roles={roleOptions}
      rolesLoading={rolesLoading}
      rolesError={rolesError}
      onReloadRoles={loadRoleOptions}
      onForm={setForm}
      onClose={closeDialog}
      onSave={saveEmployee}
    />

    <AlertDialog open={Boolean(employeeToDelete)} onOpenChange={(open) => !open && !deleting && setEmployeeToDelete(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete employee?</AlertDialogTitle>
          <AlertDialogDescription>
            {employeeToDelete ? `${employeeToDelete.name} will be permanently deleted. This action cannot be undone.` : "This employee will be permanently deleted."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={(event) => { event.preventDefault(); void deleteEmployee() }} disabled={deleting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
            {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Delete Employee
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
}

function SummaryCard({ label, value, icon: Icon }: { label: string; value: number; icon: typeof Users }) { return <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle><Icon className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><p className="text-2xl font-bold">{value}</p></CardContent></Card> }

function EmployeeDialog({
  open,
  editing,
  form,
  saving,
  roles,
  rolesLoading,
  rolesError,
  onReloadRoles,
  onForm,
  onClose,
  onSave,
}: {
  open: boolean
  editing: Employee | null
  form: EmployeeForm
  saving: boolean
  roles: AdminRoleOption[]
  rolesLoading: boolean
  rolesError: string
  onReloadRoles: () => void
  onForm: (form: EmployeeForm) => void
  onClose: () => void
  onSave: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit Employee" : "Add Employee"}</DialogTitle>
          <DialogDescription>
            {editing ? "Update employee details and access classification." : "Create an employee in the shared staff master."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-2 sm:grid-cols-2">
          <Field label="Full Name *">
            <Input value={form.name} onChange={(event) => onForm({ ...form, name: event.target.value })} />
          </Field>
          <Field label="Employee Code *">
            <Input value={form.employeeCode} onChange={(event) => onForm({ ...form, employeeCode: event.target.value })} />
          </Field>
          <Field label="Phone Number *">
            <Input type="tel" value={form.phone} onChange={(event) => onForm({ ...form, phone: event.target.value })} />
          </Field>
          <Field label="Role *">
            <Select value={form.roleId} onValueChange={(value) => onForm({ ...form, roleId: value })} disabled={rolesLoading}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {roles.map((role) => (
                  <SelectItem key={role.id} value={role.id}>{role.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {rolesError ? (
              <div className="flex items-center justify-between gap-3 text-xs text-destructive">
                <span>{rolesError}</span>
                <Button type="button" variant="ghost" size="sm" className="h-7 px-2" onClick={onReloadRoles}>
                  Retry
                </Button>
              </div>
            ) : null}
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={onSave} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {editing ? "Save Changes" : "Add Employee"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <div className="space-y-2"><Label>{label}</Label>{children}</div> }
