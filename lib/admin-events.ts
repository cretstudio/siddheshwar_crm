export type CountName = "notifications" | "needsAction"
export type CountsRefreshEvent = {
  eventId?: string
  reason?: string
  counts: CountName[]
  notification?: Record<string, unknown>
}

type Message = { event: string; data: string; id?: string }

/** Incremental SSE decoder. Comments never reach the application. */
export async function readEventStream(
  body: ReadableStream<Uint8Array>,
  onMessage: (message: Message) => void,
  onRetry: (milliseconds: number) => void,
) {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  let data: string[] = []
  let dataLength = 0
  let event = ""
  let id: string | undefined
  const line = (value: string) => {
    if (!value) {
      if (data.length) onMessage({ event: event || "message", data: data.join("\n"), id })
      data = []
      dataLength = 0
      event = ""
      id = undefined
      return
    }
    if (value.startsWith(":")) return
    const colon = value.indexOf(":")
    const field = colon < 0 ? value : value.slice(0, colon)
    let content = colon < 0 ? "" : value.slice(colon + 1)
    if (content.startsWith(" ")) content = content.slice(1)
    if (field === "data") {
      dataLength += content.length
      if (dataLength > 1_048_576) throw new Error("SSE event exceeds size limit")
      data.push(content)
    }
    if (field === "event") event = content
    if (field === "id" && !content.includes("\0")) id = content
    if (field === "retry" && /^\d+$/.test(content)) onRetry(Number(content))
  }
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) {
        if (buffer.endsWith("\r")) line(buffer.slice(0, -1))
        break // Incomplete trailing events are intentionally discarded.
      }
      buffer += decoder.decode(value, { stream: true })
      let end: number
      while ((end = buffer.search(/[\r\n]/)) >= 0) {
        // Keep a trailing CR until the next chunk to recognize split CRLF.
        if (buffer[end] === "\r" && end === buffer.length - 1) break
        const width = buffer[end] === "\r" && buffer[end + 1] === "\n" ? 2 : 1
        line(buffer.slice(0, end))
        buffer = buffer.slice(end + width)
      }
      if (buffer.length > 1_048_576) {
        throw new Error("SSE event exceeds size limit")
      }
    }
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

type StreamOptions = {
  open: (signal: AbortSignal) => Promise<Response>
  online: () => boolean
  connectivity: (callback: () => void) => () => void
  unauthorized: () => void
  forbidden: () => void
}

/** One connection per account, shared by all subscribers in this dashboard tab. */
export function createSharedAdminEvents(options: StreamOptions) {
  let current: {
    key: string
    controller: AbortController
    listeners: Set<(event: CountsRefreshEvent) => void>
  } | undefined

  async function run(session: NonNullable<typeof current>) {
    const { signal } = session.controller
    let retry = 3000
    let failures = 0
    // Bounded for the lifetime of this authenticated connection owner.
    const seen = new Set<string>()
    let attempt: AbortController | undefined
    let wake: (() => void) | undefined
    const disconnect = options.connectivity(() => {
      if (!options.online()) attempt?.abort()
      wake?.()
    })
    const wait = (milliseconds?: number) => new Promise<void>((resolve) => {
      let timer: ReturnType<typeof setTimeout> | undefined
      const finish = () => {
        clearTimeout(timer)
        signal.removeEventListener("abort", finish)
        wake = undefined
        resolve()
      }
      wake = finish
      signal.addEventListener("abort", finish, { once: true })
      if (milliseconds !== undefined) timer = setTimeout(finish, milliseconds)
      if (signal.aborted) finish()
    })
    const abortAttempt = () => attempt?.abort()
    signal.addEventListener("abort", abortAttempt)
    try {
      while (!signal.aborted) {
        if (!options.online()) {
          await wait()
          continue
        }
        attempt = new AbortController()
        try {
          const response = await options.open(attempt.signal)
          if (signal.aborted) { await response.body?.cancel(); break }
          if (response.status === 401 || response.status === 403) {
            await response.body?.cancel()
            if (response.status === 401) options.unauthorized()
            else options.forbidden()
            break
          }
          if (!response.ok || !response.body || !response.headers.get("content-type")?.includes("text/event-stream")) {
            await response.body?.cancel()
            throw new Error("SSE stream unavailable")
          }
          let connected = false
          await readEventStream(response.body, (message) => {
            if (signal.aborted || message.event !== "counts.refresh") return
            let value: Record<string, unknown>
            try {
              value = JSON.parse(message.data)
              if (!value || typeof value !== "object" || Array.isArray(value)) return
            } catch { return }
            const ids = [typeof value.eventId === "string" ? value.eventId : "", message.id || ""].filter(Boolean)
            // Each new stream must resync even if the backend reuses its id;
            // duplicate connected events within that stream are still deduped.
            const firstConnected = value.reason === "connected" && !connected
            if (!firstConnected && ids.some((id) => seen.has(id))) return
            if (value.reason === "connected") connected = true
            for (const id of ids) seen.add(id)
            while (seen.size > 512) seen.delete(seen.values().next().value!)
            failures = 0
            const event: CountsRefreshEvent = {
              eventId: typeof value.eventId === "string" ? value.eventId : undefined,
              reason: typeof value.reason === "string" ? value.reason : undefined,
              counts: Array.isArray(value.counts)
                ? [...new Set(value.counts.filter((name): name is CountName => name === "notifications" || name === "needsAction"))]
                : [],
              notification: value.notification && typeof value.notification === "object" && !Array.isArray(value.notification)
                ? value.notification as Record<string, unknown> : undefined,
            }
            for (const listener of session.listeners) listener(event)
          }, (milliseconds) => { retry = Math.min(30_000, Math.max(1000, milliseconds)) })
        } catch {
          // Abort, EOF, transport failures and malformed streams all reconnect.
        }
        if (signal.aborted) break
        const backoff = Math.min(30_000, retry * 2 ** Math.min(failures++, 5))
        if (options.online()) await wait(backoff)
      }
    } finally {
      disconnect()
      signal.removeEventListener("abort", abortAttempt)
      attempt?.abort()
    }
  }

  return {
    subscribe(key: string, listener: (event: CountsRefreshEvent) => void) {
      if (current?.key !== key) {
        current?.controller.abort()
        current = { key, controller: new AbortController(), listeners: new Set() }
        const session = current
        // Strict Mode setup/cleanup/setup finishes before any network request.
        queueMicrotask(() => { if (!session.controller.signal.aborted) void run(session) })
      }
      const session = current
      session.listeners.add(listener)
      return () => {
        session.listeners.delete(listener)
        if (!session.listeners.size) {
          session.controller.abort()
          if (current === session) current = undefined
        }
      }
    },
  }
}

/** Debounce bursts, serialize each endpoint, and discard invalidated responses. */
export function createCountRefresher<T>(
  load: () => Promise<T>,
  commit: (value: T) => void,
  delay = 100,
) {
  let revision = 0
  let running = false
  let disposed = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const flush = async () => {
    timer = undefined
    if (running || disposed) return
    running = true
    const started = revision
    try {
      const value = await load()
      if (!disposed && started === revision) commit(value)
    } catch {
      // Preserve the last valid badge. A later event/manual refresh can retry.
    } finally {
      running = false
      if (!disposed && started !== revision) schedule()
    }
  }
  const schedule = () => {
    if (!disposed && !running && timer === undefined) timer = setTimeout(() => { void flush() }, delay)
  }
  return {
    request() { revision++; schedule() },
    dispose() { disposed = true; clearTimeout(timer) },
  }
}
