# Inventory stock-change fallback — TDD evidence

## User journey

As an admin viewing a stock transaction, I want to see the stock before and
after a sale even when the API omits the previous quantity.

## Red

`node --test lib/inventory-stock-change.test.mjs` failed because the stock
change derivation helper did not exist.

## Green

The inventory transaction dialog now preserves an explicit previous quantity
and otherwise calculates it as `after stock - signed quantity change`.

`node --test --experimental-test-coverage lib/inventory-stock-change.test.mjs`
passes 4 tests with 100% line, branch, and function coverage for the helper.

| What is guaranteed | Test type | Result |
| --- | --- | --- |
| Explicit previous stock takes priority | Unit | PASS |
| Sale stock-out derives the correct previous stock | Unit | PASS |
| Stock-in and numeric strings are handled | Unit | PASS |
| Incomplete data remains unavailable instead of showing a false value | Unit | PASS |
| Stock changes use an accessible styled arrow icon instead of text characters | Source integration | PASS |
