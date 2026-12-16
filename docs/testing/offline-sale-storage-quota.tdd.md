# Offline sale storage quota — TDD evidence

## Source and user journey

No source plan was provided. The journey was derived from the reported defect:

> As a billing user, when the backend confirms a sale, a browser cache failure must not report that sale as failed or encourage a duplicate retry.

## Task report

- RED: `node --test lib/offline-sale-storage.test.mjs lib/offline-sale-checkout.test.mjs`
  - Result: 5 passed, 2 failed.
  - Evidence: the storage helper did not exist and the completed-sale flow did not distinguish cache failure.
- GREEN: `node --test --experimental-test-coverage lib/offline-sale-storage.test.mjs lib/offline-sale-checkout.test.mjs`
  - Result: 10 passed, 0 failed.
  - Coverage: 100% lines, 91.67% branches, 100% functions for `lib/offline-sale-storage.ts`.
- Production build: `npm run build`
  - Result: passed; 76 static pages generated.
- Repository suite: `node --test lib/*.test.mjs tests/*.test.mjs`
  - Result: 276 passed, 5 unrelated pre-existing failures in dashboard/date/navigation assertions.
- Type check: `npx tsc --noEmit`
  - Result: blocked by a pre-existing syntax error in generated `.next/dev/types/routes.d.ts:76`.

## Guarantees

| # | Guarantee | Test | Result |
|---|---|---|---|
| 1 | A quota exception is contained and returned as a cache miss rather than thrown into checkout | `quota failures are contained and reported without throwing` | PASS |
| 2 | A backend-confirmed sale still displays “Sale completed” when browser caching fails | `a browser cache failure does not turn a completed backend sale into a failed sale` | PASS |
| 3 | Cached orders are capped at 50 and omit the raw backend response | `cached orders are compact and bounded` | PASS |
| 4 | Malformed existing cache data is recovered safely | `invalid existing cache data is replaced safely` | PASS |
| 5 | Locally created customer history is bounded | `new customers are cached without growing the list indefinitely` | PASS |

## Known gaps

The full repository suite and standalone type check have unrelated existing failures recorded above. No checkpoint commits were created because the user did not request commits.
