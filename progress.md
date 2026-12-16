# Project progress

## 2026-10-29 — Admin SSE notifications and count synchronization

### Completed

- Added one shared authenticated admin SSE stream for the existing dashboard notification provider. The provider remains mounted across dashboard navigation; only authenticated `admin`/`superadmin` accounts subscribe.
- Reused the existing API client, refresh locking, session-expired events, access-denied route, notification cards, read APIs, and notification URL navigation. No backend changes, new API routes, packages, WebSockets, or polling fallback.
- Enabled streaming in the existing frontend `/v1/*` proxy. This is necessary because its non-JSON handling previously buffered the entire response. HttpOnly access cookies remain private: the proxy supplies `Authorization: Bearer ...` upstream, and forwards the browser abort signal for this stream.
- Moved the existing needs-action badge data into the notification context so sidebar badges and the unread badge share dashboard-level state. Inspection found initial count loads rather than periodic count polling; initial loads are preserved.
- Replaced foreground FCM badge increments/list reloads with SSE processing to avoid two delivery mechanisms updating the same badge. Browser push setup and background delivery remain in their existing modules. SSE notifications use the existing toast UI.

### Files

- Created `lib/admin-events.ts`: incremental fetch-stream SSE parser, shared connection owner, bounded event deduplication, count refresh coordinator.
- Updated `lib/api-client.ts`: streaming mode treats temporary refresh failures as recoverable; cancellation prevents a late authenticated retry. Existing ordinary API call behavior is retained.
- Updated `lib/api-routes.ts`: existing backend events endpoint constant.
- Updated `app/v1/[...path]/route.ts`: immediate SSE body passthrough, no-cache/no-transform and no-buffering headers, stream cancellation.
- Updated `components/notification-listener.tsx`: admin eligibility, account-scoped state, shared subscription, count queues, live notification insertion and stale-list protection.
- Updated `components/app-sidebar.tsx`: consume shared needs-action counts.
- Updated `lib/notification-center.ts`: unread list merge/reconciliation helpers and original SSE notification payload preservation.
- Created `lib/admin-events.test.mjs`, `lib/admin-events-auth.test.mjs`, and `lib/admin-events-proxy.test.mjs`; updated `lib/notification-center.test.mjs` for SSE delivery and list reconciliation.
- Created this progress document.

### Connection lifecycle and authentication

- Connection setup is deferred to a microtask so React Strict Mode's immediate setup/cleanup/setup opens only one actual request. Multiple subscribers to the same account share a connection.
- Last subscriber removal, dashboard unmount, logout, or account change aborts the stream and clears its retry timer/listeners. Account changes remount the account-scoped provider and discard its notification/count state. Pending count requests are aborted; stale asynchronous results are ignored.
- `apiFetch` handles the first 401 through the existing single-flight token refresh, then retries with the rotated HttpOnly cookie. A persistent 401 follows the existing `ln:auth-session-invalid` flow. Temporary/offline refresh failures preserve the session and retry the stream. A 403 stops reconnection and sends the user to the existing access-denied page.
- EOF/network failures use exponential backoff, starting at 3 seconds and capped at 30 seconds. Server SSE `retry` values are respected within 1–30 seconds. A valid refresh event resets the backoff. Offline aborts the active attempt and pauses retries; online wakes the single reconnect loop.
- No historical replay is assumed or requested. The first `connected` event on each new stream is accepted for count resynchronization even if a server reuses an identifier. Duplicate events within that stream remain deduplicated using payload `eventId` and SSE `id`, with at most 512 identifiers retained.
- Heartbeat comments are consumed by the parser and never exposed to count or UI handlers. Invalid JSON and unsupported event names are ignored. Unknown reasons can still refresh supported entries in `counts`.

### Notifications and counts

- Only count names explicitly present in `counts` schedule their corresponding endpoint. The backend's `connected`/`reconnected` events supply both names. Event endpoint strings are never fetched dynamically.
- Each endpoint has an independent 100 ms coalescing window and one active request. Events received during a request invalidate that response and schedule one required final refresh. Count failures preserve the last successful badge value until a subsequent event or manual refresh.
- Complete `notification.created` payloads update the existing unread bell list directly, without requesting the full list. The backend object remains on `source`, including optional/null fields and unknown notification types. Normalized display fields use the existing safe URL logic.
- The bell's existing rules remain: unread items only, newest first, first ten items, deduplicated by notification ID. Locally read items are protected from delayed duplicate creation events. Toast deduplication and the list mutation journal are also bounded at 512 entries.
- Opening the bell still loads the existing unread first page. Changes received while loading are reconciled before trimming the ten-item window; older responses cannot erase live insertions or resurrect locally read items. If more than 512 mutations occur during that request, its response is ignored rather than applying an incomplete journal.
- Mark-one/read-all still call the same PATCH APIs and refresh the unread count through its shared queue. Existing cards, icons and URL navigation are unchanged.

### Verification

- Targeted command: `node --test lib/admin-events-auth.test.mjs lib/admin-events-proxy.test.mjs lib/admin-events.test.mjs lib/notification-center.test.mjs lib/needs-action-counts.test.mjs lib/notifications-page.test.mjs` — **33 passing, 0 failing**, including nested auth cases.
- Behavioral coverage includes Strict Mode/subscriber sharing, account switching/logout cancellation, heartbeat suppression, split UTF-8/CRLF SSE frames, selective count refresh reasons, unknown reasons, malformed JSON, event and notification deduplication, bounded deduplication memory, server retry guidance/backoff cap, offline/online recovery, persistent 401/403 termination, real API-client refresh/retry behavior, transient refresh failure, abort during refresh, proxy bearer forwarding/live passthrough, burst coalescing, stale count results, count failures/disposal, unread sorting/windowing, and stale-list reconciliation.
- Full `node --test lib/*.test.mjs` run found four unrelated existing failures: `date range is sent to both orders and stats APIs`; `orders action and shipping page use the shared navigation contract`; `every date-range dropdown includes Single day and opens the single calendar`; `single-day requests use the existing custom range contract`. Their orders/dashboard/date-filter source files were not changed.
- Full `node node_modules/typescript/bin/tsc --noEmit --incremental false` is blocked by existing errors. A TypeScript compiler comparison against the original tracked files from `HEAD` found **95 current and 95 baseline diagnostics, with zero new diagnostics**. Existing affected files include stale `.next` route validators, analytics/contact requests/POS, chart/resizable components, phone display imports, and export utilities.
- A separate TypeScript compiler check rooted at all changed TypeScript/TSX files, `lib/admin-events.ts`, and `next-env.d.ts`, using the repository compiler options and their transitive imports, passed with **zero errors**.
- `npm.cmd run build` was attempted: Turbopack failed fetching the existing Outfit font from `fonts.googleapis.com` in `app/layout.tsx`. No font or build configuration changes were made. The existing Next config also skips build-time TypeScript checking, so TypeScript was checked separately.
- `npm.cmd run lint` was attempted: this repository has no lint script or installed ESLint configuration/tooling. No lint dependency was introduced.
- `git diff --check` passed.

### Limitations and next steps

- An authenticated end-to-end browser session against the live backend was not available for verification. Validate login, route navigation, server-created orders, cross-session read events, logout, token expiry, permissions and network transitions in staging with the browser Network panel.
- The automated tests exercise the connection manager, real API-client auth path, real frontend proxy, count scheduler and notification merge/reconciliation. They do not replace a mounted React/browser end-to-end test of navigation and account eligibility.
- Reverse proxies/load balancers must permit long-lived streaming and avoid buffering; the frontend emits `X-Accel-Buffering: no`. Their production configuration was outside this frontend task.
- There is no replay or recurring fallback polling. After reconnection the backend `connected` event resynchronizes counts; the full unread list is refreshed through the existing bell-open behavior. A failed count request retries on the next relevant event/manual refresh.
- Repair the existing unrelated test/TypeScript failures, configure linting if desired, and rerun the production build when Google Fonts can be reached.
