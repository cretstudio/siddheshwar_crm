# Orders ID navigation TDD evidence

## Source

The user requested that the Order ID on the Orders page open the order view.

## User journey

As an administrator reviewing the order list, I want to select an Order ID so I can open that order's details.

## Task report

- RED: `node --test lib\orders-id-navigation.test.mjs` failed because neither desktop nor mobile Order IDs exposed a view action.
- GREEN: `node --test lib\orders-id-navigation.test.mjs lib\orders-channel-toggle.test.mjs lib\orders-archive.test.mjs lib\orders-filter-contract.test.mjs` passed all 21 tests.
- The Order ID reuses the existing `onView` callback, preserving detail-page navigation for active orders and read-only details for archived orders.

## Test specification

| What is guaranteed | Test | Type | Result |
|---|---|---|---|
| Desktop and mobile Order IDs invoke the order view action | `desktop and mobile order IDs open the order view` | UI source regression | PASS |
| Existing archive and filter behavior remains intact | Focused orders regression suite | Regression | PASS |

## Coverage and known gaps

The repository has no configured coverage command. The focused order-list regressions and production build were used for verification.

## Merge evidence

- RED checkpoint: `d959666 test: require order ID view navigation`
- GREEN command: `node --test lib\orders-id-navigation.test.mjs lib\orders-channel-toggle.test.mjs lib\orders-archive.test.mjs lib\orders-filter-contract.test.mjs`
