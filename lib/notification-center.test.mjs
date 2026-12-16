import { readFileSync } from "node:fs"
import test from "node:test"
import assert from "node:assert/strict"

import {
  incrementUnreadNotificationCount,
  mergeUnreadNotifications,
  reconcileUnreadNotifications,
  normalizeAdminNotificationList,
  normalizeNotificationUrl,
  normalizeUnreadNotificationCount,
} from "./notification-center.ts"

const apiRoutesSource = readFileSync(new URL("./api-routes.ts", import.meta.url), "utf8")
const headerSource = readFileSync(new URL("../components/header.tsx", import.meta.url), "utf8")
const providerSource = readFileSync(
  new URL("../components/notification-listener.tsx", import.meta.url),
  "utf8",
)

test("normalizes the admin unread count from supported response envelopes", () => {
  assert.equal(normalizeUnreadNotificationCount({ unreadCount: 7 }), 7)
  assert.equal(normalizeUnreadNotificationCount({ data: { unreadCount: "4" } }), 4)
  assert.equal(normalizeUnreadNotificationCount({ data: { count: "2" } }), 2)
  assert.equal(normalizeUnreadNotificationCount({ data: 3 }), 3)
  assert.equal(normalizeUnreadNotificationCount({ count: -2 }), 0)
  assert.equal(normalizeUnreadNotificationCount({ unreadCount: "invalid" }), 0)
  assert.equal(normalizeUnreadNotificationCount(null), 0)
})

test("increments the unread badge once for a newly received notification", () => {
  assert.equal(incrementUnreadNotificationCount(0), 1)
  assert.equal(incrementUnreadNotificationCount(4), 5)
})

test("normalizes unread admin notifications and safe deep links", () => {
  assert.deepEqual(
    normalizeAdminNotificationList({
      data: {
        notifications: [{
          id: "notification-1",
          readStatus: "UNREAD",
          createdAt: "2026-10-27T10:30:00.000Z",
          notification: {
            title: "Order needs attention",
            body: "ORD-100 is awaiting confirmation",
            imageUrl: "https://cdn.example.test/order.png",
            data: { url: "/orders/100" },
          },
        }],
      },
    }),
    [{
      id: "notification-1",
      title: "Order needs attention",
      body: "ORD-100 is awaiting confirmation",
      imageUrl: "https://cdn.example.test/order.png",
      url: "/orders/100",
      receivedAt: "2026-10-27T10:30:00.000Z",
    }],
  )
})

test("rejects invalid notification records and external deep links", () => {
  assert.deepEqual(normalizeAdminNotificationList({ notifications: [null, { title: "No id" }] }), [])
  assert.equal(normalizeNotificationUrl("/orders/100"), "/orders/100")
  assert.equal(normalizeNotificationUrl("//evil.example/path"), null)
  assert.equal(normalizeNotificationUrl("https://evil.example/path"), null)
  assert.equal(normalizeNotificationUrl("javascript:alert(1)"), null)
})

test("supports direct, items, and array admin-list envelopes", () => {
  const direct = normalizeAdminNotificationList({
    notifications: [{
      notificationId: "notification-2",
      title: "Direct",
      message: "Direct body",
      image: "direct.png",
      deepLink: "/orders/2",
      sentAt: "2026-10-27T11:00:00.000Z",
    }],
  })
  assert.equal(direct[0].id, "notification-2")
  assert.equal(direct[0].body, "Direct body")
  assert.equal(direct[0].url, "/orders/2")

  const items = normalizeAdminNotificationList({
    data: {
      items: [{
        id: "notification-3",
        receivedAt: "2026-10-27T12:00:00.000Z",
        notification: {
          title: "Nested item",
          payload: { deepLink: "/returns" },
        },
      }],
    },
  })
  assert.equal(items[0].title, "Nested item")
  assert.equal(items[0].url, "/returns")

  assert.equal(normalizeAdminNotificationList({
    data: [{ id: "notification-4", title: "Array", createdAt: "2026-10-27T13:00:00.000Z" }],
  })[0].id, "notification-4")
})

test("declares every admin notification API route", () => {
  assert.match(apiRoutesSource, /adminUnreadCount:\s*"\/v1\/notifications\/admin\/unread-count"/)
  assert.match(apiRoutesSource, /adminList:\s*"\/v1\/notifications\/admin\/list"/)
  assert.match(apiRoutesSource, /adminMarkRead:\s*\(notificationId: string\)/)
  assert.match(apiRoutesSource, /adminReadAll:\s*"\/v1\/notifications\/admin\/read-all"/)
})

test("the bell loads server unread notifications and exposes read actions", () => {
  assert.match(headerSource, /loadUnreadNotifications/)
  assert.match(headerSource, /markAsRead/)
  assert.match(headerSource, /markAllAsRead/)
  assert.doesNotMatch(headerSource, /Notification settings/)
})

test("the provider uses SSE and preserves notification APIs without duplicate foreground fetching", () => {
  assert.match(providerSource, /API_ROUTES\.notifications\.adminUnreadCount/)
  assert.match(providerSource, /API_ROUTES\.notifications\.adminList/)
  assert.match(providerSource, /API_ROUTES\.notifications\.adminMarkRead/)
  assert.match(providerSource, /API_ROUTES\.notifications\.adminReadAll/)
  assert.match(providerSource, /adminEvents.subscribe\(account/)
  assert.match(providerSource, /mergeUnreadNotifications\(current, \[item\]\)/)
  assert.doesNotMatch(providerSource, /subscribeForegroundMessages|incrementUnreadNotificationCount|setInterval/)
  assert.doesNotMatch(providerSource, /sessionStorage/)
})

test("live unread insertion deduplicates, respects newest-first ten-item window and keeps the backend object", () => {
  const current = Array.from({ length: 10 }, (_, index) => ({
    id: String(index), title: "Existing", body: "", url: null, imageUrl: null,
    receivedAt: new Date(2026, 0, index + 1).toISOString(),
  }))
  const source = { id: "live", isRead: false, imageUrl: null, type: "NEW_TYPE", data: { url: "/orders/1" } }
  const item = { ...current[0], id: "live", receivedAt: "2026-10-29T10:00:00Z", source }
  const result = mergeUnreadNotifications(current, [item, item])
  assert.equal(result.length, 10)
  assert.equal(result[0].id, "live")
  assert.equal(result[0].source, source)
  assert.equal(result.some(({ id }) => id === "0"), false)
  assert.equal(mergeUnreadNotifications(result, [{ ...item, source: { ...source, isRead: true } }]).some(({ id }) => id === "live"), false)
  assert.equal(mergeUnreadNotifications(current, [{ ...item, receivedAt: "2020-01-01" }]).some(({ id }) => id === "live"), false)
})

test("list responses retain in-flight creations and reads, including mark-all and the tenth row", () => {
  const item = (id) => ({ id, title: id, body: "", url: null, imageUrl: null, receivedAt: "2026-10-29T10:00:00Z" })
  const fetched = Array.from({ length: 10 }, (_, index) => item(String(index)))
  const changes = new Map([
    ["live", { revision: 1, item: item("live") }],
    ["0", { revision: 2, item: null }],
  ])
  const result = reconcileUnreadNotifications(fetched, changes, 0, 0)
  assert.equal(result.length, 10)
  assert.equal(result.some(({ id }) => id === "9"), true)
  assert.equal(result.some(({ id }) => id === "live"), true)
  assert.equal(result.some(({ id }) => id === "0"), false)
  assert.deepEqual(reconcileUnreadNotifications(fetched, changes, 0, 2), [])
  changes.set("later", { revision: 3, item: item("later") })
  assert.deepEqual(reconcileUnreadNotifications(fetched, changes, 0, 2).map(({ id }) => id), ["later"])
})
