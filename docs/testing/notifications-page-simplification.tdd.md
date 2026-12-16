# Notifications page controls — TDD evidence

## User journey

An admin visiting `/notifications` can manage reusable templates, review send history, open the Send Notification form, and manage browser push permission without unnecessary technical device details.

## RED and GREEN evidence

- RED: `node --test lib/notifications-page.test.mjs` failed because template management and send history were absent from the simplified page.
- GREEN: the same command passed both focused source-integration tests after those sections were restored while retaining the simplified browser card.
- Integration: `npm.cmd run build` completed successfully and generated all 73 static pages.

## Guarantees

| # | What is guaranteed | Result |
|---|---|---|
| 1 | `/notifications` retains the browser push card and Send Notification action | PASS |
| 2 | Template creation/management and send history remain available on this page | PASS |
| 3 | Installation ID, last-seen, and manual refresh are hidden | PASS |
| 4 | Enable, permission sync, and disable controls remain available | PASS |

The repository has no component DOM test runner; JSX integration is covered by source assertions and the production build.
