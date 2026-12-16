# Order to shipping navigation — TDD evidence

## Red

`node --test lib/shipping-navigation.test.mjs` failed because the shared
shipping navigation contract did not exist yet.

## Green

Added a shared URL builder/query reader, a **Shipping Details** order action,
and shipping-page initialization from the `search` query parameter.

`node --test --experimental-test-coverage lib/shipping-navigation.test.mjs`
passes 3 tests with 100% line, branch, and function coverage for the helper.
