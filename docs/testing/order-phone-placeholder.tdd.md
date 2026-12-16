# Order phone placeholder display — TDD evidence

## Source and user journey

The journey was derived from the request: as an admin viewing any order page, I
want the backend placeholder phone number `0000000000` shown as `-`, while real
phone numbers remain unchanged.

## RED

`node --test lib/order-phone-display.test.mjs` failed with
`ERR_MODULE_NOT_FOUND` because the shared order-phone formatter did not exist.

## GREEN

`node --test --experimental-test-coverage lib/order-phone-display.test.mjs`
passes 3 tests with 100% line, branch, and function coverage.

| What is guaranteed | Test type | Result |
| --- | --- | --- |
| `0000000000`, including surrounding whitespace, displays as `-` | Unit | PASS |
| Valid and empty phone values retain their existing behavior | Unit | PASS |
| Main orders, order details, and returns use the shared formatter | Source integration | PASS |

The legacy `/orders/online` and `/orders/pos` pages redirect to `/orders`, so
they inherit the main orders-page behavior.

## Merge evidence

No checkpoint commits were created because the working tree already contains
the user's uncommitted changes. RED and GREEN commands above preserve the test
evidence without modifying Git history.
