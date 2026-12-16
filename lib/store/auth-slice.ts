import { createSlice, type PayloadAction } from "@reduxjs/toolkit"

export type AuthPermission = {
  accessElement: string
  canCreate?: boolean
  canView?: boolean
  canEdit?: boolean
  canDelete?: boolean
}

export type AuthRole = {
  name: string
  permissions?: AuthPermission[]
}

export type AuthUser = {
  id: string
  fullName?: string
  name?: string
  email?: string
  phone?: string
  userType?: string
  status?: string
  role?: string | AuthRole
  roleName?: string
  storeId?: string
  avatar?: string | null
}

type AuthState = {
  user: AuthUser | null
  isAuthenticated: boolean
  loading: boolean
  error: string | null
}

type SetAuthDataPayload = {
  user: AuthUser
}

export const getAuthRoleName = (user: AuthUser | null | undefined) => {
  if (!user?.role) return user?.roleName
  return typeof user.role === "string" ? user.role : user.role.name
}

export const getAuthUserType = (user: AuthUser | null | undefined) =>
  user?.userType || getAuthRoleName(user)

export const isSuperAdminUser = (user: AuthUser | null | undefined) =>
  getAuthUserType(user)?.trim().toLowerCase() === "superadmin"

export const getAuthPermissions = (user: AuthUser | null | undefined): AuthPermission[] => {
  if (!user?.role || typeof user.role === "string") return []
  return user.role.permissions || []
}

export const normalizeAuthUser = (user: AuthUser): AuthUser => {
  const roleName = getAuthRoleName(user)

  return {
    ...user,
    name: user.name || user.fullName,
    userType: user.userType,
    roleName,
  }
}

const initialState: AuthState = {
  user: null,
  isAuthenticated: false,
  loading: false,
  error: null,
}

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setAuthLoading(state) {
      state.loading = true
      state.error = null
    },
    setAuthError(state, action: PayloadAction<string>) {
      state.loading = false
      state.error = action.payload
    },
    setAuthData(state, action: PayloadAction<SetAuthDataPayload>) {
      state.user = normalizeAuthUser(action.payload.user)
      state.isAuthenticated = true
      state.loading = false
      state.error = null
    },
    clearAuthData(state) {
      state.user = null
      state.isAuthenticated = false
      state.loading = false
      state.error = null
    },
  },
})

export const { clearAuthData, setAuthData, setAuthError, setAuthLoading } = authSlice.actions
export const authReducer = authSlice.reducer
