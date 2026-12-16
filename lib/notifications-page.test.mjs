import { readFileSync } from "node:fs"
import test from "node:test"
import assert from "node:assert/strict"

const pageSource = readFileSync(
  new URL("../app/(app)/notifications/page.tsx", import.meta.url),
  "utf8",
)
const deviceCardSource = readFileSync(
  new URL("../components/notification-device-card.tsx", import.meta.url),
  "utf8",
)

test("the notification page keeps browser setup, templates, history, and send action", () => {
  assert.match(pageSource, /<NotificationDeviceCard\s*\/>/)
  assert.match(pageSource, /href="\/notifications\/send"/)
  assert.match(pageSource, /Send notification/)
  assert.match(pageSource, /New template/)
  assert.match(pageSource, /Notification templates/)
  assert.match(pageSource, /Send history/)
  assert.match(pageSource, /\/templates/)
  assert.match(pageSource, /\/history/)
})

test("the browser push card keeps essential controls without technical details", () => {
  assert.match(deviceCardSource, /Enable notifications/)
  assert.match(deviceCardSource, /Sync permission/)
  assert.match(deviceCardSource, /Disable notifications/)
  assert.doesNotMatch(deviceCardSource, />Installation ID</)
  assert.doesNotMatch(deviceCardSource, />Last seen</)
  assert.doesNotMatch(deviceCardSource, />Refresh status</)
})
