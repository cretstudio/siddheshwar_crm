# Needs Action counts — TDD evidence

## User journey

As an admin or super admin, I can see current actionable counts beside Orders, Returns, Video Consultation, Try At Home, Contact Requests, and Self Delivery, including totals on their collapsed Sales and Operations groups.

## Evidence

| Guarantee | Command | Type | Result |
|---|---|---|---|
| Every API count maps to the correct navigation destination | `node --test lib/needs-action-counts.test.mjs` | Unit | PASS |
| The API's separate `twoHourDelivery` count maps to `/self-delivery` without changing the API's original `total` | `node --test --experimental-test-coverage lib/needs-action-counts.test.mjs` | Unit | PASS |
| Single-link module badges reserve the chevron column so Self Delivery aligns with Sales and Operations counts | `node --test lib/sidebar-needs-action-layout.test.mjs` | Source integration | PASS |
| Sales and Operations group totals contain only their actionable children | `node --test lib/needs-action-counts.test.mjs` | Unit | PASS |
| Invalid counts are normalized and labels above 99 are capped | `node --test lib/needs-action-counts.test.mjs` | Unit | PASS |
| The count request is permitted only once per eligible sidebar visit | `node --test --experimental-test-coverage lib/needs-action-counts.test.mjs` | Unit | PASS |
| The sidebar integration compiles | `npm.cmd run build` | Build | PASS |

For the single-fetch change, RED was captured when the new policy export was missing. For Self Delivery, RED was captured when `/self-delivery` returned zero and `twoHourDelivery` was omitted during normalization. All four tests passed after adding the documented field and URL mapping. Coverage for `lib/needs-action-counts.ts` is 100% lines, 81.25% branches, and 100% functions. The repository has no component-test runner, so the sidebar lifecycle integration is additionally verified by the production build.
