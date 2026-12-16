"use client"

import { API_BASE_URL, API_ROUTES } from "@/lib/api-routes"

export function getApiUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path

  const normalizedPath = path.startsWith("/") ? path : `/${path}`
  if (normalizedPath.startsWith("/v1/")) {
    return `${API_BASE_URL}${normalizedPath.slice("/v1".length)}`
  }

  return normalizedPath
}

type RefreshedSession = { user?: unknown }
type RefreshStatus = "refreshed" | "not-required" | "offline" | "invalid" | "failed"
type RefreshResult = RefreshedSession & { status: RefreshStatus }
type AccessExpiry = { expiresAt: number; revision: string }

let refreshRequest: Promise<RefreshResult> | null = null
// Browser timers return numeric IDs. Avoid Node's `Timeout` type leaking in
// through the project's mixed DOM/Node type definitions.
let accessTokenRefreshTimer: number | null = null
let refreshLifecycleStarted = false
let refreshChannel: BroadcastChannel | null = null

const ACCESS_TOKEN_REFRESH_BUFFER_MS = 30_000
const REFRESH_CHANNEL_NAME = "ln-auth-refresh"
const REFRESH_LOCK_NAME = "ln-auth-refresh"
const REFRESH_RETRY_DELAY_MS = 125
const refreshTabId = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
  ? crypto.randomUUID()
  : `tab-${Math.random().toString(36).slice(2)}-${Date.now()}`

const isBrowser = () => typeof window !== "undefined"

// Tokens live exclusively in HttpOnly cookies. Only the refresh-timer expiry is
// tracked here, and it is kept in memory so no auth state ever touches
// localStorage. A reload simply starts with no pending timer; the next 401 on a
// real API request refreshes and retries via the shared HttpOnly cookie.
let inMemoryAccessExpiry: AccessExpiry | null = null

const getAccessExpiry = (): AccessExpiry | null => inMemoryAccessExpiry

const saveAccessExpiry = (expiresAt: number) => {
  if (!isBrowser() || !Number.isFinite(expiresAt) || expiresAt <= 0) return
  inMemoryAccessExpiry = { expiresAt, revision: `${Date.now()}-${refreshTabId}` }
}

export function clearAccessTokenRefreshState() {
  clearScheduledAccessTokenRefresh()
  inMemoryAccessExpiry = null
}

const isRefreshDue = (expiry = getAccessExpiry()) =>
  !expiry || expiry.expiresAt - Date.now() <= ACCESS_TOKEN_REFRESH_BUFFER_MS

const notify = (
  eventName: "ln:auth-offline" | "ln:auth-session-invalid" | "ln:auth-refresh-failed",
  detail?: { message?: string },
) => {
  if (isBrowser()) window.dispatchEvent(new CustomEvent(eventName, detail ? { detail } : undefined))
}

const postRefreshMessage = (message: { type: "refreshed"; expiresAt: number } | { type: "invalid" }) => {
  refreshChannel?.postMessage(message)
}

const delay = (milliseconds: number) => new Promise((resolve) => window.setTimeout(resolve, milliseconds))

async function withRefreshLock<T>(work: () => Promise<T>) {
  if (!isBrowser()) return work()
  // Cross-tab cycles of the refresh cookie are serialized with the Web Locks
  // API. Browsers without it fall back to the in-tab refreshRequest
  // single-flight promise, which already prevents same-tab concurrency.
  const locks = (navigator as Navigator & { locks?: { request?: <T>(name: string, options: { mode: "exclusive" }, callback: () => Promise<T>) => Promise<T> } }).locks
  if (locks?.request) return locks.request(REFRESH_LOCK_NAME, { mode: "exclusive" }, work)
  return work()
}

export function clearScheduledAccessTokenRefresh() {
  if (!isBrowser()) return
  if (accessTokenRefreshTimer !== null) {
    window.clearTimeout(accessTokenRefreshTimer)
    accessTokenRefreshTimer = null
  }
}

/** Schedules refresh 30 seconds before the server-provided access-token expiry. */
export function scheduleAccessTokenRefresh(expiresAtHeader: string | null) {
  if (!isBrowser()) return

  clearScheduledAccessTokenRefresh()
  const expiresAt = Number(expiresAtHeader)
  if (Number.isFinite(expiresAt) && expiresAt > 0) saveAccessExpiry(expiresAt)

  const knownExpiry = getAccessExpiry()
  if (!knownExpiry) return

  const refreshInMs = Math.max(0, knownExpiry.expiresAt - Date.now() - ACCESS_TOKEN_REFRESH_BUFFER_MS)
  accessTokenRefreshTimer = window.setTimeout(() => {
    accessTokenRefreshTimer = null
    void refreshAccessToken()
  }, refreshInMs)
}

/**
 * Tokens remain HttpOnly cookies. Only the expiry timestamp is stored locally
 * so a tab can restore its timer after sleep, a reload, or a reconnect.
 */
export async function refreshAccessToken({ force = false }: { force?: boolean } = {}): Promise<RefreshResult> {
  if (!isBrowser()) return { status: "failed" }
  if (!navigator.onLine) {
    notify("ln:auth-offline")
    return { status: "offline" }
  }
  if (refreshRequest) return refreshRequest

  const requestRevision = getAccessExpiry()?.revision || ""

  refreshRequest = withRefreshLock<RefreshResult>(async (): Promise<RefreshResult> => {
    // Another tab may have rotated the shared HttpOnly cookies while this tab
    // was waiting for the lock. Retrying the original request is then enough.
    const currentExpiry = getAccessExpiry()
    if (currentExpiry && currentExpiry.revision !== requestRevision && !isRefreshDue(currentExpiry)) {
      scheduleAccessTokenRefresh(String(currentExpiry.expiresAt))
      return { status: "refreshed" }
    }
    if (!force && !isRefreshDue(currentExpiry)) return { status: "not-required" }

    try {
      const attemptRefresh = () =>
        fetch(getApiUrl(`${API_ROUTES.auth.base}/token/refresh`), { method: "POST", credentials: "same-origin" })

      let response = await attemptRefresh()

      // A 401/403 here is usually a rotation race: the refresh cookie may
      // already have been consumed by a concurrent timer/forced refresh or by
      // another tab. The refreshed credential pair is committed before any
      // response headers are read, so wait briefly and retry once before
      // treating the whole session as invalid.
      if (response.status === 401 || response.status === 403) {
        await delay(REFRESH_RETRY_DELAY_MS * 4)
        response = await attemptRefresh()
      }

      const data = await response.json().catch(() => ({}))

      if (response.status === 401 || response.status === 403) {
        // A persistent 401/403 after the retry means the refresh cookie is
        // gone or consumed, so the session is invalid.
        const latestExpiry = getAccessExpiry()
        if (latestExpiry && latestExpiry.revision !== requestRevision && !isRefreshDue(latestExpiry)) {
          scheduleAccessTokenRefresh(String(latestExpiry.expiresAt))
          return { status: "refreshed" }
        }
        clearAccessTokenRefreshState()
        postRefreshMessage({ type: "invalid" })
        notify("ln:auth-session-invalid")
        return { status: "invalid" }
      }
      if (!response.ok) {
        notify("ln:auth-refresh-failed", { message: `Session refresh failed with status ${response.status}.` })
        return { status: "failed" }
      }

      const expiryHeader = response.headers.get("x-access-token-expires-at")
      scheduleAccessTokenRefresh(expiryHeader)
      const refreshedExpiry = getAccessExpiry()
      if (refreshedExpiry) postRefreshMessage({ type: "refreshed", expiresAt: refreshedExpiry.expiresAt })
      return { status: "refreshed", user: data?.user || data?.data?.user }
    } catch {
      // A connectivity failure is recoverable: preserve cookies/session and
      // retry after the browser emits `online` or the tab becomes visible.
      notify("ln:auth-offline")
      return { status: "offline" }
    }
  }).finally(() => {
    refreshRequest = null
  })

  return refreshRequest!
}

/** Start once from the auth provider; handles reconnect, wake, and tab focus. */
export function initializeAccessTokenRefreshLifecycle() {
  if (!isBrowser() || refreshLifecycleStarted) return
  refreshLifecycleStarted = true

  const refreshIfNeeded = () => {
    const expiry = getAccessExpiry()
    if (expiry && isRefreshDue(expiry)) void refreshAccessToken()
  }

  window.addEventListener("online", refreshIfNeeded)
  window.addEventListener("pageshow", refreshIfNeeded)
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refreshIfNeeded()
  })

  if (typeof BroadcastChannel !== "undefined") {
    refreshChannel = new BroadcastChannel(REFRESH_CHANNEL_NAME)
    refreshChannel.addEventListener("message", (event: MessageEvent<{ type?: string; expiresAt?: number }>) => {
      if (event.data?.type === "invalid") {
        clearAccessTokenRefreshState()
        notify("ln:auth-session-invalid")
      }
      if (event.data?.type === "refreshed" && Number.isFinite(event.data.expiresAt)) {
        scheduleAccessTokenRefresh(String(event.data.expiresAt))
      }
    })
  }

  const expiry = getAccessExpiry()
  if (expiry) scheduleAccessTokenRefresh(String(expiry.expiresAt))
}

function isAuthenticationRequest(input: string) {
  if (/^https?:\/\//i.test(input)) {
    try {
      const path = new URL(input).pathname
      return path.startsWith("/api/auth/") || path.startsWith("/v1/auth/")
    } catch {
      return false
    }
  }

  const normalizedPath = input.startsWith("/") ? input : `/${input}`
  return normalizedPath.startsWith("/api/auth/") || normalizedPath.startsWith("/v1/auth/")
}

function requiresTokenRefresh(response: Response) {
  // Only an unauthenticated response proves the access credential needs to be
  // refreshed. A 403 is a permission decision, a 423 is an account/workflow
  // lock, and text such as "forbidden" or "restricted" can be returned by
  // normal business rules. Treating those as auth failures caused unrelated
  // API errors to rotate credentials and could clear the user's local session.
  //
  // The refresh endpoint itself is excluded by the caller.
  return response.status === 401
}

export async function apiFetch(input: string, init: RequestInit = {}, { streaming = false } = {}) {
  const isAuthRequest = isAuthenticationRequest(input)
  const createHeaders = () => {
    const headers = new Headers(init.headers)
    if (!headers.has("Content-Type") && !(init.body instanceof FormData)) {
      headers.set("Content-Type", "application/json")
    }
    return headers
  }

  let response = await fetch(getApiUrl(input), {
    ...init,
    headers: createHeaders(),
    credentials: "same-origin",
  })

  // Queue same-tab 401s behind one refresh promise, then retry each original
  // request once after the shared HttpOnly cookie pair has been rotated.
  const refreshResult = !isAuthRequest && await requiresTokenRefresh(response)
    ? await refreshAccessToken({ force: true })
    : null
  // A stream retries transient refresh failures as connectivity failures. Only
  // a definitive invalid session or a second 401 should terminate its owner.
  if (streaming && (refreshResult?.status === "offline" || refreshResult?.status === "failed")) {
    await response.body?.cancel()
    throw new Error("Session refresh temporarily unavailable")
  }
  if (init.signal?.aborted) {
    await response.body?.cancel()
    throw init.signal.reason
  }
  if (refreshResult?.status === "refreshed" || refreshResult?.status === "not-required") {
    await response.body?.cancel()
    response = await fetch(getApiUrl(input), {
      ...init,
      headers: createHeaders(),
      credentials: "same-origin",
    })
  }

  return response
}

const inFlightGetRequests = new Map<string, Promise<Response>>()

export async function apiFetchDeduped(input: string, init: RequestInit = {}) {
  const method = (init.method || "GET").toUpperCase()
  if (method !== "GET") return apiFetch(input, init)

  const key = `${input}|${JSON.stringify(init.headers || {})}`
  let request = inFlightGetRequests.get(key)
  if (!request) {
    request = apiFetch(input, init)
    inFlightGetRequests.set(key, request)
  }

  try {
    return (await request).clone()
  } finally {
    if (inFlightGetRequests.get(key) === request) inFlightGetRequests.delete(key)
  }
}

export async function fetchProfileWithSavedAccessToken() {
  const profilePath = (API_ROUTES as any).examples?.profile ?? "/v1/examples/profile"
  return fetch(getApiUrl(profilePath), { credentials: "same-origin" })
}
