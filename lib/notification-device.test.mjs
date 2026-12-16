import assert from "node:assert/strict"
import test from "node:test"

import { waitForActiveServiceWorker } from "./notification-device.ts"

test("waits for the Firebase service worker to become active before returning it", async () => {
  const installingRegistration = { active: null }
  const activeRegistration = { active: { state: "activated" } }
  let resolveReady
  const ready = new Promise((resolve) => {
    resolveReady = resolve
  })
  const registeredUrls = []
  const serviceWorker = {
    register: async (url) => {
      registeredUrls.push(url)
      return installingRegistration
    },
    ready,
  }

  let settled = false
  const result = waitForActiveServiceWorker(serviceWorker).then((registration) => {
    settled = true
    return registration
  })

  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(registeredUrls, ["/firebase-messaging-sw.js"])
  assert.equal(settled, false)

  resolveReady(activeRegistration)
  assert.equal(await result, activeRegistration)
})

test("returns an already-active Firebase service worker without waiting", async () => {
  const activeRegistration = { active: { state: "activated" } }
  const serviceWorker = {
    register: async () => activeRegistration,
    ready: new Promise(() => undefined),
  }

  assert.equal(
    await waitForActiveServiceWorker(serviceWorker),
    activeRegistration,
  )
})

test("fails clearly instead of leaving the enable loader running forever", async () => {
  const serviceWorker = {
    register: async () => ({ active: null }),
    ready: new Promise(() => undefined),
  }
  const stillWaiting = new Promise((resolve) => {
    setTimeout(() => resolve("still waiting"), 30)
  })

  await assert.rejects(
    Promise.race([
      waitForActiveServiceWorker(serviceWorker, 5),
      stillWaiting,
    ]),
    /did not become active/i,
  )
})
