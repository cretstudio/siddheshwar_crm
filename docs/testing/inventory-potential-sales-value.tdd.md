# Inventory potential sales value — TDD evidence

## Scope

Rename inventory value presentation to Potential Sales Value, support the backend field migration, and ensure frontend fallback calculations use selling price.

## Evidence

| Guarantee | Test | Result |
|---|---|---|
| New potential-sales-value fields take priority | `prefers the renamed potential sales value fields` | PASS |
| Current inventory-value fields remain supported during migration | `supports the old backend fields during migration` | PASS |
| Fallback calculation uses quantity × selling price and ignores cost price | `calculates fallback values from selling price, never cost price` | PASS |
| Product selling price is used when the variant has no selling price | `uses the product selling price when a variant price is unavailable` | PASS |
| Inventory list displays a single variant as `1`, not `-` | `inventory list shows a single variant as 1 instead of a dash` | PASS |

- RED: `node --test lib/inventory-value.test.mjs` failed with `ERR_MODULE_NOT_FOUND` before the helper existed.
- GREEN/coverage: 4/4 tests passed with 100% line/function and 92.31% branch coverage.
- Build: `npm.cmd run build` completed successfully.
- No commits were created, as requested.
