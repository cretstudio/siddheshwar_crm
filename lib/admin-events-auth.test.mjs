import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import ts from "typescript"

// Load the actual client with its Next alias resolved, without a new test runner.
async function client(t, fetcher, online = true) {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window")
  const previousNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator")
  const previousFetch = globalThis.fetch
  const window = new EventTarget()
  window.setTimeout = (...args) => setTimeout(...args)
  window.clearTimeout = (...args) => clearTimeout(...args)
  Object.defineProperty(globalThis, "window", { value: window, configurable: true })
  Object.defineProperty(globalThis, "navigator", { value: { onLine: online }, configurable: true })
  globalThis.fetch = fetcher
  t.after(() => {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow)
    else delete globalThis.window
    Object.defineProperty(globalThis, "navigator", previousNavigator)
    globalThis.fetch = previousFetch
  })
  const source = readFileSync(new URL("./api-client.ts", import.meta.url), "utf8")
    .replace('import { API_BASE_URL, API_ROUTES } from "@/lib/api-routes"',
      'const API_BASE_URL = "/v1"; const API_ROUTES = { auth: { base: "/v1/auth" } }')
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } })
  return { api: await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}#${Math.random()}`), window }
}

test("SSE 401 uses existing refresh once, then retries with cookies and retained stream headers", async (t) => {
  const calls = []
  const { api } = await client(t, async (url, init) => {
    calls.push({ url, init })
    if (url.endsWith("/token/refresh")) return Response.json({ user: { id: "admin" } })
    return new Response(null, { status: calls.length === 1 ? 401 : 200 })
  })
  const signal = new AbortController().signal
  const response = await api.apiFetch("/v1/notifications/admin/events", { signal, headers: { Accept: "text/event-stream" } }, { streaming: true })
  assert.equal(response.status, 200)
  assert.deepEqual(calls.map(({ url }) => url), ["/v1/notifications/admin/events", "/v1/auth/token/refresh", "/v1/notifications/admin/events"])
  assert.equal(calls[2].init.credentials, "same-origin")
  assert.equal(calls[2].init.headers.get("Accept"), "text/event-stream")
  assert.equal(calls[2].init.signal, signal)
})

test("forbidden SSE does not rotate credentials; second 401 is returned without an infinite refresh loop", async (t) => {
  for (const status of [403, 401]) await t.test(`status ${status}`, async (t) => {
    let refreshes = 0, streams = 0
    const { api } = await client(t, async (url) => {
      if (url.endsWith("/token/refresh")) { refreshes++; return Response.json({}) }
      streams++
      return new Response(null, { status })
    })
    assert.equal((await api.apiFetch("/v1/notifications/admin/events", {}, { streaming: true })).status, status)
    assert.equal(refreshes, status === 401 ? 1 : 0)
    assert.equal(streams, status === 401 ? 2 : 1)
  })
})

test("temporary refresh failure and offline preserve the session for stream reconnection", async (t) => {
  for (const online of [true, false]) await t.test(`online ${online}`, async (t) => {
    const { api, window } = await client(t, async (url) => new Response(null, { status: url.endsWith("/token/refresh") ? 503 : 401 }), online)
    let invalid = 0
    window.addEventListener("ln:auth-session-invalid", () => invalid++)
    await assert.rejects(api.apiFetch("/v1/notifications/admin/events", {}, { streaming: true }), /temporarily unavailable/)
    assert.equal(invalid, 0)
  })
})

test("logout during refresh prevents a late stream retry", async (t) => {
  const controller = new AbortController()
  let streams = 0
  const { api } = await client(t, async (url) => {
    if (url.endsWith("/token/refresh")) { controller.abort(); return Response.json({}) }
    streams++
    return new Response(null, { status: 401 })
  })
  await assert.rejects(api.apiFetch("/v1/notifications/admin/events", { signal: controller.signal }, { streaming: true }))
  assert.equal(streams, 1)
})
