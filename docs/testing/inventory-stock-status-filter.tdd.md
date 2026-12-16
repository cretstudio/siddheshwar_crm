# Inventory stock-status filter TDD evidence

## Source

The user reported that the Inventory page displayed a **Low** badge while the
**Out of Stock** filter was selected. The supplied screenshot showed a mixed-
variant product in that state.

## User journey

As an inventory administrator, when I select a stock-status filter, every
returned row must display the same API stock status used by that filter.

## Task report

- Added a shared stock-status resolver that treats the API `status` field as
  authoritative and retains the former quantity calculation as a fallback for
  older responses.
- Mapped `status` from `/v1/inventory` into every Inventory list item.
- Updated desktop rows, mobile rows, and local summary fallbacks to use the same
  resolver.

### RED

Command:

```text
node --test lib/inventory-stock-status.test.mjs
```

Result: failed with `ERR_MODULE_NOT_FOUND` because
`lib/inventory-stock-status.ts` did not exist.

### GREEN

Command:

```text
node --test lib/inventory-stock-status.test.mjs lib/inventory-stock-change.test.mjs lib/inventory-value.test.mjs
```

Result: 14 tests passed, 0 failed.

## Test specification

| Guarantee | Test | Type | Result |
|---|---|---|---|
| An API `OUT_OF_STOCK` row never renders a Low badge, even for mixed aggregate quantities | `uses the API status so a filtered out-of-stock row cannot render as low stock` | Unit | PASS |
| All three API statuses map to the correct visible badge | `maps every API stock status to its visible badge` | Unit | PASS |
| Older responses without `status` retain the previous quantity-based behavior | `falls back to quantity rules when older API responses omit status` | Unit | PASS |
| The Inventory page maps and consumes `item.status` | `inventory page maps and displays the API status` | Integration/static | PASS |

## Coverage and known gaps

The pure resolver has branch coverage for all API statuses and all fallback
outcomes. The localhost Inventory tab used for the screenshot was no longer
available, so an authenticated browser-level response check was not run.
