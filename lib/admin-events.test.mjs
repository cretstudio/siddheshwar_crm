import test from "node:test"
import assert from "node:assert/strict"
import { createCountRefresher, createSharedAdminEvents, readEventStream } from "./admin-events.ts"

const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve() }
const encoder = new TextEncoder()
const encode = (reason, counts, eventId = reason, notification) =>
  `event: counts.refresh\nid: sse-${eventId}\ndata: ${JSON.stringify({ eventId, reason, counts, notification })}\n\n`

function harness() {
  let online = true
  let connectivity
  const connections = []
  const errors = []
  const service = createSharedAdminEvents({
    online: () => online,
    connectivity: (listener) => { connectivity = listener; return () => { connectivity = undefined } },
    unauthorized: () => errors.push(401), forbidden: () => errors.push(403),
    open: async (signal) => {
      let controller
      const body = new ReadableStream({ start(value) { controller = value } })
      const connection = {
        signal, send: (value) => controller.enqueue(encoder.encode(value)),
        close: () => controller.close(),
      }
      signal.addEventListener("abort", () => controller.error(new Error("Aborted")), { once: true })
      connections.push(connection)
      return new Response(body, { headers: { "content-type": "text/event-stream" } })
    },
  })
  return { service, connections, errors, network(value) { online = value; connectivity?.() } }
}

test("parser handles split CRLF, UTF8, multiline data, ids and retry; ignores heartbeats", async () => {
  const messages = [], retries = []
  const bytes = encoder.encode(': heartbeat\r\n\r\nretry: 3000\r\nevent: counts.refresh\r\nid: one\r\ndata: {"title":"珠",\r\ndata: "counts":[]}\r\n\r\n')
  const body = new ReadableStream({ start(controller) {
    for (const byte of bytes) controller.enqueue(new Uint8Array([byte]))
    controller.close()
  } })
  await readEventStream(body, (message) => messages.push(message), (retry) => retries.push(retry))
  assert.deepEqual(retries, [3000])
  assert.equal(messages.length, 1)
  assert.equal(messages[0].id, "one")
  assert.equal(JSON.parse(messages[0].data).title, "珠")
})

test("Strict Mode and multiple subscribers share one stream; logout/account change abort", async () => {
  const h = harness()
  h.service.subscribe("admin", () => {})()
  const first = h.service.subscribe("admin", () => {})
  const second = h.service.subscribe("admin", () => {})
  await settle()
  assert.equal(h.connections.length, 1)
  first()
  assert.equal(h.connections[0].signal.aborted, false)
  const next = h.service.subscribe("other-admin", () => {})
  await settle()
  assert.equal(h.connections[0].signal.aborted, true)
  assert.equal(h.connections.length, 2)
  second()
  assert.equal(h.connections[1].signal.aborted, false)
  next()
  assert.equal(h.connections[1].signal.aborted, true)
  await settle()
})

test("events refresh only requested counts; malformed JSON, heartbeats and duplicate ids are ignored", async () => {
  const h = harness(), events = []
  const stop = h.service.subscribe("admin", (event) => events.push(event))
  await settle()
  h.connections[0].send(': heartbeat\n\nevent: counts.refresh\ndata: {broken\n\nevent: other\ndata: {}\n\n')
  for (const [reason, counts] of [
    ["connected", ["notifications", "needsAction"]],
    ["notification.created", ["notifications", "needsAction"]],
    ["notification.read", ["notifications"]],
    ["needs-action.changed", ["needsAction"]],
    ["reconnected", ["notifications", "needsAction"]],
    ["future.reason", ["needsAction", "invalid", "needsAction"]],
  ]) h.connections[0].send(encode(reason, counts))
  h.connections[0].send(encode("notification.created", ["notifications", "needsAction"]))
  h.connections[0].send(encode("connected", ["notifications", "needsAction"]))
  // Deduplication also works if only the SSE id field is provided.
  h.connections[0].send('event: counts.refresh\nid: sse-notification.read\ndata: {"counts":["notifications"]}\n\n')
  await settle()
  assert.deepEqual(events.map(({ counts }) => counts), [
    ["notifications", "needsAction"], ["notifications", "needsAction"], ["notifications"],
    ["needsAction"], ["notifications", "needsAction"], ["needsAction"],
  ])
  stop()
  await settle()
})

test("network loss backs off, offline pauses retries, online resumes and connected resynchronizes", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] })
  const h = harness(), events = []
  const stop = h.service.subscribe("admin", (event) => events.push(event))
  await settle()
  h.connections[0].send(encode("connected", ["notifications", "needsAction"]))
  await settle()
  h.connections[0].close()
  await settle()
  t.mock.timers.tick(2999)
  await settle()
  assert.equal(h.connections.length, 1)
  t.mock.timers.tick(1)
  await settle()
  assert.equal(h.connections.length, 2)
  h.network(false)
  await settle()
  t.mock.timers.tick(100_000)
  await settle()
  assert.equal(h.connections.length, 2)
  h.network(true)
  await settle()
  assert.equal(h.connections.length, 3)
  h.connections[2].send(encode("connected", ["notifications", "needsAction"]))
  await settle()
  assert.equal(events.length, 2)
  stop()
  await settle()
})

test("persistent 401 and forbidden 403 terminate without reconnect", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] })
  for (const status of [401, 403]) {
    let calls = 0, handled = 0
    const service = createSharedAdminEvents({
      open: async () => { calls++; return new Response(null, { status }) },
      online: () => true, connectivity: () => () => {},
      unauthorized: () => { if (status === 401) handled++ },
      forbidden: () => { if (status === 403) handled++ },
    })
    const stop = service.subscribe("admin", () => {})
    await settle()
    t.mock.timers.tick(100_000)
    await settle()
    assert.equal(calls, 1)
    assert.equal(handled, 1)
    stop()
  }
})

test("count bursts serialize with a final refresh, discard stale results and survive failure/disposal", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] })
  const requests = [], committed = []
  const refresher = createCountRefresher(() => new Promise((resolve, reject) => requests.push({ resolve, reject })), (value) => committed.push(value))
  for (let i = 0; i < 30; i++) refresher.request()
  t.mock.timers.tick(100)
  assert.equal(requests.length, 1)
  for (let i = 0; i < 30; i++) refresher.request()
  t.mock.timers.tick(1000)
  assert.equal(requests.length, 1)
  requests[0].resolve(10)
  await settle()
  assert.deepEqual(committed, [])
  t.mock.timers.tick(100)
  requests[1].resolve(20)
  await settle()
  assert.deepEqual(committed, [20])
  refresher.request()
  t.mock.timers.tick(100)
  requests[2].reject(new Error("offline"))
  await settle()
  refresher.request()
  t.mock.timers.tick(100)
  refresher.dispose()
  requests[3].resolve(30)
  await settle()
  assert.deepEqual(committed, [20])
})

test("server retry guidance is used with bounded exponential backoff", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] })
  const h = harness()
  const stop = h.service.subscribe("admin", () => {})
  await settle()
  h.connections[0].send("retry: 1000\n\n")
  await settle()
  for (const delay of [1000, 2000, 4000, 8000, 16000, 30000, 30000]) {
    const before = h.connections.length
    h.connections.at(-1).close()
    await settle()
    t.mock.timers.tick(delay - 1)
    await settle()
    assert.equal(h.connections.length, before)
    t.mock.timers.tick(1)
    await settle()
    assert.equal(h.connections.length, before + 1)
  }
  stop()
  await settle()
})

test("deduplication memory is bounded and an evicted event can be processed again", async () => {
  const h = harness(), received = []
  const stop = h.service.subscribe("admin", (event) => received.push(event))
  await settle()
  h.connections[0].send(Array.from({ length: 600 }, (_, i) => encode("notification.read", ["notifications"], String(i))).join(""))
  await settle()
  h.connections[0].send(encode("notification.read", ["notifications"], "599"))
  h.connections[0].send(encode("notification.read", ["notifications"], "0"))
  await settle()
  assert.equal(received.length, 601)
  stop()
  await settle()
})
