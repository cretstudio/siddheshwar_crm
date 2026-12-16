# Orders archive TDD evidence

## Source and journey

The journey was derived from the supplied `GET /v1/orders/archive` contract:

- As a SuperAdmin, I can unlock an Archive section from the orders page and inspect deleted orders without exposing the archive passcode or mutating archived records.

## RED / GREEN report

| Behavior | RED evidence | GREEN evidence | Guarantee |
|---|---|---|---|
| SuperAdmin-only archive section | `node --test lib/orders-archive.test.mjs` failed `archive is available only to super admins` | Same test passed | Non-SuperAdmins are not offered the archive section. |
| Right-side archive navigation | The focused test failed while the Archive action was outside the requested order-management control row | Same test passed | The filter bar exposes one right-aligned secondary Archive button that changes to Back to Active Orders in archive mode. |
| Protected archive request | The focused test failed because there was no archive route or `X-Archive-Key` request header | Same test passed | The passcode is sent in a header, not in a URL or archive-specific browser storage. |
| Read-only archived rows | The focused test failed because rows had no archived mode or deleted timestamp | Same test passed | Archived rows show deletion time and omit fulfillment/order action controls. |
| Existing filters and summary compatibility | Not part of the initial RED target | `node --test lib/orders-archive.test.mjs lib/order-sales-channel.test.mjs lib/orders-summary.test.mjs` passed 10/10 | Active orders retain `salesChannels`; archive uses the documented `salesChannel` query, and both keep the three KPI cards. |

## Verification

- Focused tests: `node --test lib/orders-archive.test.mjs lib/order-sales-channel.test.mjs lib/orders-summary.test.mjs` — 10 passed, 0 failed.
- Production build: `npm.cmd run build` — passed after network access was allowed for the existing Google Outfit font download.
- Diff hygiene: `git diff --check` — passed.
- Repository-wide `npx.cmd tsc --noEmit` remains blocked by pre-existing errors outside this change in analytics, contact requests, POS, chart/resizable components, and unrelated helpers.

## Coverage and known gaps

This repository has no configured coverage script or component-test harness. The added tests follow the existing source-contract test style, so a numeric 80% coverage result is unavailable. Live API verification still requires a SuperAdmin session and a valid initialized archive passcode.
