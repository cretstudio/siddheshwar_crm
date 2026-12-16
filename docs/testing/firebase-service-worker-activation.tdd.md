# Firebase service-worker activation TDD evidence

## Source and journey

The journey was derived from the reported browser error: as an administrator, I
want notification setup to wait for the Firebase service worker to activate so
that enabling browser notifications can create an FCM token reliably.

## RED and GREEN evidence

| Guarantee | Test | Result |
|---|---|---|
| An installing worker is not returned until `serviceWorker.ready` resolves. | `node --test lib/notification-device.test.mjs` | RED before implementation: missing `waitForActiveServiceWorker` export. GREEN after implementation. |
| An already-active worker is returned immediately. | `node --test lib/notification-device.test.mjs` | PASS |
| A worker that never activates times out with a useful error, allowing the button loader to stop. | `node --test lib/notification-device.test.mjs` | RED before timeout handling: missing expected rejection. GREEN after implementation. |
| The existing notification page controls remain intact. | `node --test lib/notifications-page.test.mjs` | PASS |

The combined GREEN run completed with 5 passing tests and no failures.

## Coverage and known gaps

The repository has no configured coverage command. Both branches of the new
activation helper are exercised. A full `tsc --noEmit` check remains blocked by
pre-existing errors elsewhere in the repository; it reported no error in the
changed notification files.
