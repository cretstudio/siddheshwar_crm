# Invoice QR access messages TDD evidence

## Source

The user requested distinct, useful messages when an invoice QR is opened without a valid session or from a different account.

## User journeys

- As a signed-out administrator, I want the QR flow to explain that login is required.
- As an administrator signed into the wrong account, I want the order page to explain that the account lacks access to this invoice.

## Task report

- RED: `node --test lib\order-qr-access.test.mjs` failed both cases because the order loader discarded HTTP status and unauthenticated redirects carried no reason.
- GREEN: `node --test lib\order-qr-access.test.mjs lib\order-invoice-actions.test.mjs` passed all 6 tests.
- Production build: `npm.cmd run build` completed successfully with Next.js 16.2.9.
- Type safety: the full repository check retains unrelated existing errors, but reported no errors in the modified order, layout, login, or auth files.

## Test specification

| What is guaranteed | Test | Type | Result |
|---|---|---|---|
| A final 401 displays a session-expired/login-required message | `order access errors distinguish an expired session from a forbidden account` | Error-state regression | PASS |
| A 403 displays a different-account/permission message | `order access errors distinguish an expired session from a forbidden account` | Error-state regression | PASS |
| Unauthenticated protected-route redirects preserve the destination and login reason | `unauthenticated QR visits explain why login is required` | Auth-flow regression | PASS |
| Invoice print and download behavior remains intact | `lib\order-invoice-actions.test.mjs` | Invoice regression | PASS |

## Coverage and known gaps

The repository has no configured coverage command. Focused source regressions, the production build, and a filtered TypeScript check were used for verification.

## Merge evidence

- RED checkpoint: `fbed32c test: distinguish invoice QR access failures`
- GREEN command: `node --test lib\order-qr-access.test.mjs lib\order-invoice-actions.test.mjs`
