import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import ts from "typescript"
import { NextRequest } from "next/server.js"

function loadProxy(cacheKey = "default") {
  const source = readFileSync(new URL("../app/v1/[...path]/route.ts", import.meta.url), "utf8")
    .replace('"next/server"', JSON.stringify(import.meta.resolve("next/server.js")))
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } })
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}#${cacheKey}`)
}

test("existing frontend proxy forwards bearer auth and returns the live stream without buffering", { timeout: 2000 }, async (t) => {
  const previousFetch = globalThis.fetch
  const previousBackend = process.env.BACKEND_URL
  process.env.BACKEND_URL = "https://backend.example.test"
  t.after(() => {
    globalThis.fetch = previousFetch
    if (previousBackend === undefined) delete process.env.BACKEND_URL
    else process.env.BACKEND_URL = previousBackend
  })
  let upstreamController, cancelled = false, forwarded
  const body = new ReadableStream({
    start(controller) { upstreamController = controller },
    cancel() { cancelled = true },
  })
  globalThis.fetch = async (url, init) => {
    forwarded = { url, init }
    return new Response(body, { headers: { "content-type": "text/event-stream" } })
  }
  const proxy = await loadProxy()
  const controller = new AbortController()
  const cookie = process.env.NODE_ENV === "production" ? "__Secure-accessToken" : "accessToken"
  const request = new NextRequest("http://localhost/v1/notifications/admin/events", {
    signal: controller.signal,
    headers: { cookie: `${cookie}=test-access`, Accept: "text/event-stream" },
  })
  const response = await proxy.GET(request, { params: Promise.resolve({ path: ["notifications", "admin", "events"] }) })
  assert.equal(forwarded.url, "https://backend.example.test/v1/notifications/admin/events")
  assert.equal(forwarded.init.headers.get("authorization"), "Bearer test-access")
  assert.equal(forwarded.init.headers.get("cookie"), null)
  assert.equal(forwarded.init.signal, request.signal)
  assert.equal(response.headers.get("content-type"), "text/event-stream")
  assert.equal(response.headers.get("cache-control"), "no-cache, no-transform")
  assert.equal(response.headers.get("x-accel-buffering"), "no")
  upstreamController.enqueue(new TextEncoder().encode(": heartbeat\n\n"))
  const reader = response.body.getReader()
  assert.equal(new TextDecoder().decode((await reader.read()).value), ": heartbeat\n\n")
  controller.abort()
  assert.equal(forwarded.init.signal.aborted, true)
  await reader.cancel()
  assert.equal(cancelled, true)
})

test("legal requests and session refresh use the same configured backend in development", async (t) => {
  const settings = { NODE_ENV: "development", BACKEND_URL: "http://127.0.0.1:3999" }
  for (const [name, value] of Object.entries(settings)) {
    const previous = process.env[name]
    process.env[name] = value
    t.after(() => {
      if (previous === undefined) delete process.env[name]
      else process.env[name] = previous
    })
  }
  const forwarded = []
  t.mock.method(globalThis, "fetch", async (url, { headers }) => {
    forwarded.push({ url, bearer: headers.get("authorization"), cookie: headers.get("cookie") })
    return Response.json({})
  })

  const proxy = await loadProxy("development")
  const list = "/v1/admin/legal-documents?page=1&limit=10&sortBy=desc&mode=full"
  const refresh = "/v1/auth/token/refresh"
  await proxy.GET(new NextRequest(`http://localhost${list}`, {
    headers: { cookie: "accessToken=test-access" },
  }), { params: Promise.resolve({ path: ["admin", "legal-documents"] }) })
  await proxy.POST(new NextRequest(`http://localhost${refresh}`, {
    method: "POST",
    headers: { cookie: "refreshToken=test-refresh" },
  }), { params: Promise.resolve({ path: ["auth", "token", "refresh"] }) })

  assert.deepEqual(forwarded, [
    { url: `http://127.0.0.1:3999${list}`, bearer: "Bearer test-access", cookie: null },
    { url: `http://127.0.0.1:3999${refresh}`, bearer: null, cookie: "refreshToken=test-refresh" },
  ])
})
