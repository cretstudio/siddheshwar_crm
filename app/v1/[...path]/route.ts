import { NextRequest, NextResponse } from "next/server"

// The cookies are sent only where each belongs: the access token rides on
// `/v1/*` API requests, and the refresh token only on the refresh endpoint.
// `__Secure-` (host-only + Secure in prod) replaces `__Host-`, which mandates
// `path=/` and would force every token onto every request.
const ACCESS_COOKIE = process.env.NODE_ENV === "production" ? "__Secure-accessToken" : "accessToken"
const REFRESH_COOKIE = process.env.NODE_ENV === "production" ? "__Secure-refreshToken" : "refreshToken"
const ACCESS_COOKIE_PATH = "/v1"
const REFRESH_COOKIE_PATH = "/v1/auth/token/refresh"
const PREVIOUS_ACCESS_COOKIE = process.env.NODE_ENV === "production" ? "__Host-ln-access" : "ln-access"
const PREVIOUS_REFRESH_COOKIE = process.env.NODE_ENV === "production" ? "__Host-ln-refresh" : "ln-refresh"
const TOKEN_KEYS = new Set([
  "accessToken",
  "refreshToken",
  "accessTokenExpiresInSeconds",
  "refreshTokenExpiresInSeconds",
])

type RouteContext = { params: Promise<{ path: string[] }> }

const cookieDirectives = (maxAge?: number, path = "/") => {
  const directives = [
    "HttpOnly",
    process.env.NODE_ENV === "production" ? "Secure" : "",
    "SameSite=Lax",
    `Path=${path}`,
    ...(maxAge !== undefined ? [`Max-Age=${maxAge}`] : []),
  ].filter(Boolean)
  return directives.join("; ")
}

// Older devices/apps wrote extra auth cookies (JS-set `accessToken`,
// `refreshToken`, `lp_*`, `ln-auth-user`, and the original `__Host-*` pair) at
// `path=/`. Every such cookie is sent with `/v1/*` requests, producing the
// duplicate access tokens reported in DevTools. They are purged below so each
// request carries exactly one access token.
const LEGACY_COOKIE_PATHS = ["/", "/v1", "/v1/auth/token/refresh"]

const legacyAuthCookieDeletions = () => {
  const isProd = process.env.NODE_ENV === "production"
  const names = [
    ...(isProd
      ? ["__Host-accessToken", "__Host-refreshToken", "__Host-ln-access", "__Host-ln-refresh"]
      : []),
    "accessTokenExpiresAt",
    "refreshTokenExpiresAt",
    "ln-access",
    "ln-refresh",
    "ln-auth-user",
    "lp_access_token_expires_at",
    "lp_refresh_token_expires_at",
  ]

  if (isProd) {
    // In production the live cookies are `__Secure-*`, so the plain
    // `accessToken`/`refreshToken` names are always legacy.
    names.push("accessToken", "refreshToken")
    return names.flatMap((name) => LEGACY_COOKIE_PATHS.map((path) => ({ name, path })))
  }

  // In development the live cookies are named `accessToken`/`refreshToken` at
  // their scoped paths (`/v1` and `/v1/auth/token/refresh`), so only the
  // colliding legacy path=`/` variants go.
  return [
    ...names.flatMap((name) => LEGACY_COOKIE_PATHS.map((path) => ({ name, path }))),
    { name: "accessToken", path: "/" },
    { name: "refreshToken", path: "/" },
  ]
}

const applyLegacyCookieCleanup = (response: NextResponse) => {
  for (const { name, path } of legacyAuthCookieDeletions()) {
    response.headers.append("Set-Cookie", `${name}=; ${cookieDirectives(0, path)}`)
  }
}

const getNestedValue = (value: unknown, key: string): unknown => {
  if (!value || typeof value !== "object") return undefined

  const record = value as Record<string, unknown>
  if (typeof record[key] === "string") return record[key]
  for (const child of Object.values(record)) {
    const match = getNestedValue(child, key)
    if (match !== undefined) return match
  }
}

const getValue = (data: unknown, key: "accessToken" | "refreshToken") =>
  getNestedValue(data, key)

const getExpiry = (data: any, key: "accessToken" | "refreshToken") => {
  const seconds = Number(
    data?.[`${key}ExpiresInSeconds`] ||
    data?.data?.[`${key}ExpiresInSeconds`] ||
    data?.tokens?.[`${key}ExpiresInSeconds`] ||
    data?.data?.tokens?.[`${key}ExpiresInSeconds`],
  )
  return Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : undefined
}

type UpstreamTokenCookie = { value: string; maxAge?: number }

const getUpstreamSetCookieHeaders = (headers: Headers) => {
  const getSetCookie = (headers as Headers & { getSetCookie?: () => string[] }).getSetCookie
  if (getSetCookie) return getSetCookie.call(headers)

  // Older runtimes expose several Set-Cookie values as a single header. Split
  // only at a new cookie name, preserving commas in an Expires attribute.
  const setCookie = headers.get("set-cookie")
  return setCookie ? setCookie.split(/,(?=\s*[^;=,\s]+=)/) : []
}

const readUpstreamTokenCookie = (setCookieHeaders: string[], names: string[]): UpstreamTokenCookie | undefined => {
  for (const header of setCookieHeaders) {
    const [nameValue, ...attributes] = header.split(";")
    const separator = nameValue.indexOf("=")
    if (separator < 1) continue

    const name = nameValue.slice(0, separator).trim()
    if (!names.includes(name)) continue

    const value = nameValue.slice(separator + 1)
    const maxAgeAttribute = attributes.find((attribute) => attribute.trim().toLowerCase().startsWith("max-age="))
    const maxAge = Number(maxAgeAttribute?.trim().slice("max-age=".length))
    return {
      value,
      ...(Number.isFinite(maxAge) ? { maxAge } : {}),
    }
  }
}

const stripTokens = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(stripTokens)
  if (!value || typeof value !== "object") return value

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([key]) => !TOKEN_KEYS.has(key))
      .map(([key, child]) => [key, stripTokens(child)]),
  )
}

async function proxy(request: NextRequest, { params }: RouteContext) {
  const { path } = await params
  const backendUrl = process.env.BACKEND_URL
  if (!backendUrl) {
    return NextResponse.json({ error: "BACKEND_URL is not configured." }, { status: 500 })
  }

  const endpoint = `/v1/${path.join("/")}${request.nextUrl.search}`
  const upstreamHeaders = new Headers(request.headers)
  upstreamHeaders.delete("authorization")
  upstreamHeaders.delete("cookie")
  upstreamHeaders.delete("host")
  upstreamHeaders.delete("content-length")

  // Read the previous names once so existing sessions migrate on their next
  // successful refresh instead of forcing users to sign in again.
  const accessToken = request.cookies.get(PREVIOUS_ACCESS_COOKIE)?.value || request.cookies.get(ACCESS_COOKIE)?.value
  const refreshToken = request.cookies.get(PREVIOUS_REFRESH_COOKIE)?.value || request.cookies.get(REFRESH_COOKIE)?.value
  const isRefreshEndpoint = endpoint.split("?")[0] === "/v1/auth/token/refresh"

  // Normal API requests authenticate exclusively with the access token as a
  // bearer header. The refresh token is deliberately never forwarded to them.
  // The refresh endpoint receives only the refresh token cookie.
  if (isRefreshEndpoint) {
    if (refreshToken) upstreamHeaders.set("cookie", `refreshToken=${refreshToken}`)
  } else if (accessToken) {
    upstreamHeaders.set("authorization", `Bearer ${accessToken}`)
  }

  const method = request.method.toUpperCase()
  const isAdminEvents = method === "GET" && endpoint.split("?")[0] === "/v1/notifications/admin/events"
  const body = method === "GET" || method === "HEAD" ? undefined : await request.arrayBuffer()

  let upstream: Response
  try {
    upstream = await fetch(`${backendUrl.replace(/\/$/, "")}${endpoint}`, {
      method,
      headers: upstreamHeaders,
      body: body && body.byteLength > 0 ? body : undefined,
      cache: "no-store",
      signal: isAdminEvents ? request.signal : undefined,
    })
  } catch {
    return NextResponse.json({ error: "Authentication service is unavailable." }, { status: 502 })
  }

  const contentType = upstream.headers.get("content-type") || ""
  if (contentType.includes("text/event-stream")) {
    // Pass through immediately: buffering waits forever on a live SSE stream.
    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers: {
        "content-type": contentType,
        "cache-control": "no-cache, no-transform",
        "x-accel-buffering": "no",
      },
    })
  }
  if (!contentType.includes("application/json")) {
    const response = new NextResponse(await upstream.arrayBuffer(), { status: upstream.status })
    if (contentType) response.headers.set("content-type", contentType)
    return response
  }

  const data = await upstream.json().catch(() => ({}))

  // Extract tokens BEFORE stripping so the cookie extraction sees the
  // original values. stripTokens would remove them otherwise.
  const isAuthEndpoint = endpoint.startsWith("/v1/auth/")
  const setCookieHeaders = isAuthEndpoint ? getUpstreamSetCookieHeaders(upstream.headers) : []
  const upstreamAccessCookie = isAuthEndpoint ? readUpstreamTokenCookie(setCookieHeaders, ["accessToken", "access_token"]) : undefined
  const upstreamRefreshCookie = isAuthEndpoint ? readUpstreamTokenCookie(setCookieHeaders, ["refreshToken", "refresh_token"]) : undefined
  const nextAccessToken = isAuthEndpoint ? (getValue(data, "accessToken") || upstreamAccessCookie?.value) : undefined
  const nextRefreshToken = isAuthEndpoint ? (getValue(data, "refreshToken") || upstreamRefreshCookie?.value) : undefined

  const response = NextResponse.json(stripTokens(data), { status: upstream.status })
  response.headers.set("cache-control", "no-store")

  if (upstream.ok && isAuthEndpoint) {
    // Purge stale/legacy cookie names BEFORE setting the new pair so the
    // cleanup doesn't accidentally delete the cookies we are about to write.
    applyLegacyCookieCleanup(response)

    const updatedCookies: string[] = []
    if (typeof nextAccessToken === "string") {
      const accessTokenExpiresInSeconds = getExpiry(data, "accessToken") ?? upstreamAccessCookie?.maxAge
      response.headers.append(
        "Set-Cookie",
        `${ACCESS_COOKIE}=${nextAccessToken}; ${cookieDirectives(accessTokenExpiresInSeconds, ACCESS_COOKIE_PATH)}`,
      )
      updatedCookies.push(ACCESS_COOKIE)
      if (accessTokenExpiresInSeconds !== undefined) {
        response.headers.set(
          "x-access-token-expires-at",
          String(Date.now() + accessTokenExpiresInSeconds * 1000),
        )
      }
    }
    if (typeof nextRefreshToken === "string") {
      response.headers.append(
        "Set-Cookie",
        `${REFRESH_COOKIE}=${nextRefreshToken}; ${cookieDirectives(getExpiry(data, "refreshToken") ?? upstreamRefreshCookie?.maxAge, REFRESH_COOKIE_PATH)}`,
      )
      updatedCookies.push(REFRESH_COOKIE)
    }

    // Safe for DevTools: this proves rotation occurred without leaking tokens.
    response.headers.set("x-auth-cookies-updated", updatedCookies.join(",") || "none")
  }

  if (endpoint.startsWith("/v1/auth/logout")) {
    response.headers.append("Set-Cookie", `${ACCESS_COOKIE}=; ${cookieDirectives(0, ACCESS_COOKIE_PATH)}`)
    response.headers.append("Set-Cookie", `${REFRESH_COOKIE}=; ${cookieDirectives(0, REFRESH_COOKIE_PATH)}`)
    applyLegacyCookieCleanup(response)
  }

  return response
}

export const GET = proxy
export const POST = proxy
export const PUT = proxy
export const PATCH = proxy
export const DELETE = proxy
