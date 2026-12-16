# Orders unread badge placement TDD evidence

## Source and user journey

No source plan was provided. The journey was clarified from the reported bug:

- As an administrator, I want the `orders` unread/action count on the Orders navigation item and no unread badge on Cancellation Requests, so that the badge identifies the correct queue.

## Task report

### Superseded interpretation

- The initial implementation placed a dedicated `cancellationRequests` count on Cancellation Requests.
- The user clarified that Cancellation Requests must not show an unread badge and that `orders` belongs on Orders.

### RED: reproduce the incorrect placement

- Required `/orders` to resolve to `12`, `/orders/cancellation-requests` to resolve to `0`, and the Sales group to total `20` with Returns.
- Command: `node --test lib/needs-action-counts.test.mjs`
- Result: **FAIL** with `0 !== 12` and `8 !== 20`, proving the order count was not mapped to Orders.
- Checkpoint: `ab27d63 test: require unread badge on orders only`

### GREEN: place the order count on Orders only

- Mapped `/orders` to the existing `orders` count.
- Removed the unnecessary `cancellationRequests` count from the frontend contract.
- Left `/orders/cancellation-requests` unmapped, so it renders no badge.
- Command: `node --test --experimental-test-coverage lib/needs-action-counts.test.mjs`
- Result: **PASS**, 4/4 tests.

## Test specification

| # | What is guaranteed | Test file or command | Type | Result |
|---|---|---|---|---|
| 1 | Orders displays the normalized `orders` count | `lib/needs-action-counts.test.mjs` | Unit | PASS |
| 2 | Cancellation Requests has no badge | `lib/needs-action-counts.test.mjs` | Unit | PASS |
| 3 | The Sales group includes the order and returns counts once each | `lib/needs-action-counts.test.mjs` | Unit | PASS |

## Coverage and verification

- Focused coverage: 100% lines, 81.25% branches, 100% functions.
- The previous production build passed.
- The repository retains unrelated existing failures in broader contract tests, TypeScript checks, and dependency audit; none involve the count mapping files.
