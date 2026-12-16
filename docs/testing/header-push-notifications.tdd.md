# Header push notifications — TDD evidence

## Source and user journey

The journey was derived from the request to power the top-right notification bell with the admin notification APIs. An authenticated admin sees the server unread count, opens the ten newest unread notifications, marks one notification read, or marks all read. Each Firebase foreground delivery immediately increments the visible unread count once and reloads the unread list.

The four routes were supplied by the backend team but were not yet present in the deployed Swagger document during implementation. Parsing therefore supports top-level and `{ data: ... }` envelopes, plus direct notification rows and rows with content nested under `notification`.

## RED and GREEN evidence

- RED: `node --test lib/notification-center.test.mjs` failed because the admin response normalizers and API route constants did not exist. A second RED run proved nested notification content and numeric `{ data: count }` envelopes were not yet handled.
- Additional RED: the focused test failed because no foreground-count increment helper existed.
- Fast Refresh RED: the focused source-integration test failed while the foreground effect dependency list had changed from three entries to two, matching the reported React development warning.
- GREEN and coverage: `node --test --experimental-test-coverage lib/notification-center.test.mjs` passed all eight tests with 100% line/function coverage and 91.89% branch coverage for `lib/notification-center.ts`.
- Integration: `npm.cmd run build` completed successfully and generated all 73 static pages.

## Test specification

| # | What is guaranteed | Test type | Result |
|---|---|---|---|
| 1 | Unread counts are normalized from common top-level, nested, and numeric envelopes | Unit | PASS |
| 2 | Admin notification rows normalize direct or nested content with safe internal deep links | Unit/security | PASS |
| 3 | Invalid rows and external/deceptive links are rejected | Unit/security | PASS |
| 4 | The four supplied admin notification routes are declared centrally | Source integration | PASS |
| 5 | Opening the bell loads unread items and exposes individual/read-all actions | Source integration | PASS |
| 6 | Every Firebase foreground notification increments the top-right unread badge by exactly one and reloads the unread list | Unit/source integration | PASS |
| 7 | Foreground delivery does not make a redundant unread-count request that could overwrite the immediate increment with stale data | Source integration | PASS |
| 8 | The foreground effect keeps a stable three-entry dependency signature during Fast Refresh | Source integration | PASS |

## Runtime behavior

- `GET /v1/notifications/admin/unread-count` runs on authenticated layout mount, when the bell opens, and after successful read actions.
- `GET /v1/notifications/admin/list?page=1&itemPerPage=10&readStatus=UNREAD&sortBy=new_to_old` runs when the bell opens and after a foreground push.
- A foreground push increments the current badge locally by one before reloading the list; it does not call the unread-count endpoint.
- Successful individual and read-all PATCH requests update the bell immediately, then reconcile the unread count from the server.
- Requests are event-driven; no polling interval was added.
