"use client"

import React, { createContext, useContext, useEffect, useMemo, useState } from "react"
import { usePathname } from "next/navigation"
import {
  apiFetch,
  clearAccessTokenRefreshState,
  getApiUrl,
  initializeAccessTokenRefreshLifecycle,
  refreshAccessToken,
  scheduleAccessTokenRefresh,
} from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { clearAuthData, normalizeAuthUser, setAuthData, type AuthUser } from "@/lib/store/auth-slice"
import { useAppDispatch } from "@/hooks/use-redux"
import { useToast } from "@/components/ui/use-toast"

type User = AuthUser

type AuthContextValue = {
  user: User | null
  status: "loading" | "authenticated" | "unauthenticated"
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>
  requestLoginOtp: (phone: string) => Promise<{ ok: boolean; otpToken?: string; otp?: string; error?: string }>
  resendLoginOtp: (phone: string, otpToken: string, retryType: "text" | "voice") => Promise<{ ok: boolean; otpToken?: string; otp?: string; error?: string }>
  verifyLoginOtp: (phone: string, otp: string, otpToken: string) => Promise<{ ok: boolean; error?: string }>
  updateProfile: (updates: Partial<Pick<User, "name" | "fullName" | "phone" | "avatar">>) => void
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)
const LEGACY_TOKEN_KEYS = ["accessToken", "accessTokenExpiresAt", "refreshToken", "refreshTokenExpiresAt"]

// The rendered user profile is only a same-tab UI cache. It lives in
// sessionStorage (never localStorage, never a cookie) so it is not sent with
// any API request. Tokens themselves stay in HttpOnly cookies.
const AUTH_USER_SESSION_KEY = "ln-auth-user"

const readStoredUser = () => {
  if (typeof window === "undefined") return null
  const raw = window.sessionStorage.getItem(AUTH_USER_SESSION_KEY)
  if (!raw) return null
  try {
    return normalizeAuthUser(JSON.parse(raw) as AuthUser)
  } catch {
    window.sessionStorage.removeItem(AUTH_USER_SESSION_KEY)
    return null
  }
}

const writeStoredUser = (user: User) => {
  if (typeof window === "undefined") return user
  const nextUser = normalizeAuthUser(user)
  // Keep the cache small (sessionStorage mirrors a cookie-sized payload).
  const stored = { ...nextUser } as User
  if (stored.role && typeof stored.role !== "string") {
    stored.role = {
      ...stored.role,
      permissions: (stored.role.permissions || []).map((permission) => ({
        accessElement: permission.accessElement,
      })),
    }
  }
  window.sessionStorage.setItem(AUTH_USER_SESSION_KEY, JSON.stringify(stored))
  return nextUser
}

const clearStoredUser = () => {
  if (typeof window !== "undefined") window.sessionStorage.removeItem(AUTH_USER_SESSION_KEY)
}

// The OTP challenge is a transient login artifact. It lives in sessionStorage
// (kept across the login -> verify-otp redirect, cleared when the tab closes),
// never in localStorage.
const OTP_STORAGE = {
  get: (key: string) => window.sessionStorage.getItem(key),
  set: (key: string, value: string) => window.sessionStorage.setItem(key, value),
  remove: (key: string) => window.sessionStorage.removeItem(key),
}
const OTP_TOKEN_KEY = "admin_otp_token"
const OTP_CONTACT_KEY = "admin_otp_contact"
const OTP_CODE_KEY = "admin_otp_code"

const fallbackAdminUser = (phone?: string): User => ({
  id: phone ? `admin-${phone}` : "admin-user",
  name: "Admin",
  role: "admin",
  roleName: "admin",
})

const getErrorMessage = (data: any, fallback: string) =>
  data?.message || data?.error || data?.errors?.[0]?.message || fallback

const getNestedValue = (data: any, keys: string[]) => {
  for (const key of keys) {
    const value = key.split(".").reduce<any>((current, part) => current?.[part], data)
    if (value) return value
  }
  return null
}

// Older devices/apps set JS-readable auth cookies (`accessToken`, `refreshToken`,
// `ln-*`, `lp_*`) at `path=/`. Purge them so `/v1/*` requests only ever carry
// the single HttpOnly access-token cookie written by the proxy. HttpOnly
// cookies are immune to this (the server clears those separately).
const LEGACY_AUTH_COOKIE_NAMES = [
  "accessToken",
  "refreshToken",
  "accessTokenExpiresAt",
  "refreshTokenExpiresAt",
  "ln-access",
  "ln-refresh",
  "ln-auth-user",
  "lp_access_token_expires_at",
  "lp_refresh_token_expires_at",
  "__Host-accessToken",
  "__Host-refreshToken",
  "__Host-ln-access",
  "__Host-ln-refresh",
]

const purgeLegacyAuthCookies = () => {
  if (typeof document === "undefined") return
  for (const name of LEGACY_AUTH_COOKIE_NAMES) {
    for (const path of ["/", "/v1", "/v1/auth/token/refresh"]) {
      for (const secure of ["", "; secure"]) {
        try {
          document.cookie = `${name}=; path=${path}; max-age=0; sameSite=lax${secure}`
        } catch {
          // Ignore; HttpOnly cookies reject client-side removal and must be
          // cleared by the proxy instead.
        }
      }
    }
  }
}

const clearStoredAuth = ({ preserveOtpChallenge = false } = {}) => {
  // Remove any tokens/state that a previous implementation may have written to
  // localStorage. Nothing auth-related is added there anymore.
  LEGACY_TOKEN_KEYS.forEach((key) => window.localStorage.removeItem(key))
  window.localStorage.removeItem("authUser")
  clearStoredUser()
  purgeLegacyAuthCookies()
  if (preserveOtpChallenge) return

  [OTP_TOKEN_KEY, OTP_CONTACT_KEY, OTP_CODE_KEY].forEach((key) => {
    OTP_STORAGE.remove(key)
    window.localStorage.removeItem(key)
  })
  window.localStorage.removeItem("otpSessionExpiresAt")
}

const performLogoutApi = async () => {
  try {
    await fetch(getApiUrl(`${API_ROUTES.auth.base}/logout`), { method: "POST", credentials: "same-origin" })
  } catch {
    // Local state is cleared even when the network is unavailable.
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const dispatch = useAppDispatch()
  const pathname = usePathname()
  const { toast } = useToast()
  const [user, setUser] = useState<User | null>(null)
  const [status, setStatus] = useState<AuthContextValue["status"]>("loading")

  useEffect(() => {
    initializeAccessTokenRefreshLifecycle()
    purgeLegacyAuthCookies()
  }, [])

  useEffect(() => {
    const handleOffline = () => {
      toast({
        title: "You are offline",
        description: "Your session is preserved. We will refresh it when the connection returns.",
      })
    }
    const handleRefreshFailed = () => {
      toast({
        title: "Session refresh failed",
        description: "Unable to refresh your session. Check your connection and try again.",
        variant: "destructive",
      })
    }
    const handleInvalidSession = () => {
      clearStoredAuth()
      clearAccessTokenRefreshState()
      dispatch(clearAuthData())
      setUser(null)
      setStatus("unauthenticated")
      if (pathname !== "/admin/login" && pathname !== "/admin/verify-otp") {
        window.location.assign(`/admin/login?reason=session-expired&callbackUrl=${encodeURIComponent(pathname)}`)
      }
    }

    window.addEventListener("ln:auth-offline", handleOffline)
    window.addEventListener("ln:auth-refresh-failed", handleRefreshFailed)
    window.addEventListener("ln:auth-session-invalid", handleInvalidSession)
    return () => {
      window.removeEventListener("ln:auth-offline", handleOffline)
      window.removeEventListener("ln:auth-refresh-failed", handleRefreshFailed)
      window.removeEventListener("ln:auth-session-invalid", handleInvalidSession)
    }
  }, [dispatch, pathname, toast])

  useEffect(() => {
    let active = true
    const markUnauthenticated = (preserveOtpChallenge = false) => {
      clearStoredAuth({ preserveOtpChallenge })
      clearAccessTokenRefreshState()
      dispatch(clearAuthData())
      setUser(null)
      setStatus("unauthenticated")
    }

    const restoreSession = async () => {
      const isLoginRoute = pathname === "/admin/login" || pathname === "/admin/verify-otp" || pathname === "/auth/signin"
      if (isLoginRoute) {
        // The OTP page reads its temporary challenge from sessionStorage. It is
        // not an auth token and must survive the redirect from the login page.
        markUnauthenticated(pathname === "/admin/verify-otp")
        return
      }

      // Priority 1: same-tab UI cache. This restores the screen instantly on an
      // ordinary reload without any network or token access.
      const cachedUser = readStoredUser()
      if (!cachedUser) {
        // Priority 2: new tab or cleared cache. The refresh endpoint is the
        // single authority for whether credentials still exist: it accepts the
        // HttpOnly refresh token and returns a fresh access token + profile.
        const refreshed = await refreshAccessToken({ force: true })
        if (!active) return
        if (refreshed.status === "invalid") {
          markUnauthenticated()
          return
        }
        if (refreshed.status === "offline") {
          // Cookies are preserved; a later 401 on a real request will refresh
          // and retry. Stay in the loading state rather than showing a login.
          return
        }
        if (refreshed.user) {
          const restoredUser = writeStoredUser(normalizeAuthUser(refreshed.user as User))
          setUser(restoredUser)
          setStatus("authenticated")
          dispatch(setAuthData({ user: restoredUser }))
        }
        return
      }

      if (!active) return

      setUser(cachedUser)
      setStatus("authenticated")
      dispatch(setAuthData({ user: cachedUser }))
    }

    void restoreSession()
    return () => { active = false }
  }, [dispatch, pathname])

  const value = useMemo<AuthContextValue>(() => ({
    user,
    status,
    async login(email, password) {
      const response = await apiFetch("/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) return { ok: false, error: getErrorMessage(data, "Invalid credentials") }

      const authenticatedUser = data.user || data.data?.user
      if (!authenticatedUser) {
        return { ok: false, error: "Login succeeded, but no user was returned." }
      }
      const nextUser = writeStoredUser(authenticatedUser)
      scheduleAccessTokenRefresh(response.headers.get("x-access-token-expires-at"))
      setUser(nextUser)
      setStatus("authenticated")
      dispatch(setAuthData({ user: nextUser }))
      return { ok: true }
    },
    async requestLoginOtp(phone) {
      const response = await apiFetch(`${API_ROUTES.auth.base}/login/requestOtp`, {
        method: "POST",
        body: JSON.stringify({ phone, actor: "admin" }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) return { ok: false, error: getErrorMessage(data, "Failed to send OTP. Please try again.") }

      const otpToken = getNestedValue(data, ["otpToken", "data.otpToken", "token", "data.token"])
      const otp = getNestedValue(data, ["otp", "data.otp", "code", "data.code", "otpCode", "data.otpCode"])
      if (!otpToken) return { ok: false, error: "OTP request succeeded, but no otpToken was returned." }

      window.sessionStorage.setItem(OTP_TOKEN_KEY, String(otpToken))
      window.sessionStorage.setItem(OTP_CONTACT_KEY, phone)
      if (otp) window.sessionStorage.setItem(OTP_CODE_KEY, String(otp))
      else window.sessionStorage.removeItem(OTP_CODE_KEY)
      return { ok: true, otpToken: String(otpToken), otp: otp ? String(otp) : undefined }
    },
    async resendLoginOtp(phone, otpToken, retryType) {
      const response = await apiFetch(`${API_ROUTES.auth.base}/login/resendOtp`, {
        method: "POST",
        body: JSON.stringify({ phone, otpToken, actor: "admin", retryType }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) return { ok: false, error: getErrorMessage(data, "Failed to resend OTP. Please try again.") }

      const nextOtpToken = getNestedValue(data, ["otpToken", "data.otpToken", "token", "data.token"]) || otpToken
      const otp = getNestedValue(data, ["otp", "data.otp", "code", "data.code", "otpCode", "data.otpCode"])
      window.sessionStorage.setItem(OTP_TOKEN_KEY, String(nextOtpToken))
      if (otp) window.sessionStorage.setItem(OTP_CODE_KEY, String(otp))
      else window.sessionStorage.removeItem(OTP_CODE_KEY)
      return { ok: true, otpToken: String(nextOtpToken), otp: otp ? String(otp) : undefined }
    },
    async verifyLoginOtp(phone, otp, otpToken) {
      const response = await apiFetch(`${API_ROUTES.auth.base}/login/verifyOtp`, {
        method: "POST",
        body: JSON.stringify({ phone, otp, otpToken, actor: "admin" }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) return { ok: false, error: getErrorMessage(data, "Invalid OTP. Please check the code and try again.") }

      window.sessionStorage.removeItem(OTP_TOKEN_KEY)
      window.sessionStorage.removeItem(OTP_CONTACT_KEY)
      window.sessionStorage.removeItem(OTP_CODE_KEY)
      window.localStorage.removeItem("admin_otp_token")
      window.localStorage.removeItem("admin_otp_contact")
      window.localStorage.removeItem("admin_otp_code")
      const nextUser = writeStoredUser(data.user || data.data?.user || fallbackAdminUser(phone))
      scheduleAccessTokenRefresh(response.headers.get("x-access-token-expires-at"))
      setUser(nextUser)
      setStatus("authenticated")
      dispatch(setAuthData({ user: nextUser }))
      return { ok: true }
    },
    updateProfile(updates) {
      if (!user) return
      const nextUser = writeStoredUser({ ...user, ...updates })
      setUser(nextUser)
      dispatch(setAuthData({ user: nextUser }))
    },
    logout() {
      void performLogoutApi()
      clearStoredAuth()
      clearAccessTokenRefreshState()
      setUser(null)
      setStatus("unauthenticated")
      dispatch(clearAuthData())
      window.location.href = "/admin/login"
    },
  }), [dispatch, status, user])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error("useAuth must be used inside AuthProvider")
  return context
}

export function useSession() {
  const { user, status } = useAuth()
  return { data: user ? { user } : null, status }
}
