# Archive passcode settings TDD evidence

## Journey

- As a SuperAdmin, I can initialize or replace the order archive passcode directly from Store Settings so archive access is administered separately from the orders list.

## RED / GREEN report

| Guarantee | RED evidence | GREEN evidence |
|---|---|---|
| Archive passcode management lives on Store Settings | Focused test failed while the control existed only on the unrelated `/settings` route | `archive passcode management lives on the actual store settings route` passed |
| Settings uses `PATCH /v1/orders/archive/passcode` with only `newPasscode` | Focused test failed before the route and request existed | `settings patches only the new archive passcode` passed |
| Passcodes must match and contain 8–128 characters | Focused test failed before fields and validation existed | `settings validates and confirms the archive passcode` passed |

## Verification

- `node --test lib/orders-archive-passcode-settings.test.mjs lib/orders-archive.test.mjs` — 7 passed, 0 failed.
- `npm.cmd run build` — production build passed.
- `git diff --check` — passed.

## Known gap

The repository has no component-test coverage setup. Live submission still requires a valid SuperAdmin session and an available backend.
