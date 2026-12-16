# Fulfillment attribution TDD evidence

## Source and journeys

The journeys were derived during this TDD run from the requested Create Fulfillment workflow and the live backend OpenAPI contract.

- As an admin, I can assign a sales representative and one or more lead sources while creating any fulfillment.
- As an admin completing Store Pickup, I use the fulfillment endpoint rather than the legacy mark-delivered endpoint.
- As an admin completing COD Store Pickup, I must choose the bank account that receives the COD credit.

## RED and GREEN

| Stage | Command | Result | Evidence |
|---|---|---|---|
| RED | `node --test lib\order-fulfillment.test.mjs lib\store-pickup.test.mjs` | Expected failure | The payload-builder export was missing, Store Pickup still expected `markDelivered`, and neither popup exposed the new assignment fields. |
| GREEN | `node --test lib\order-fulfillment.test.mjs lib\store-pickup.test.mjs` | PASS | 25 tests passed after adding shared assignment fields, payload construction, and Store Pickup endpoint migration. |
| Coverage | `node --test --experimental-test-coverage lib\order-fulfillment.test.mjs lib\store-pickup.test.mjs lib\lead-source.test.mjs` | PASS | 31 tests passed; the fulfillment helper reached 100% line, branch, and function coverage. Overall measured coverage was 93.44% lines, 86.81% branches, and 92.31% functions. |
| Type check | `npx.cmd tsc --noEmit --pretty false` | PASS | TypeScript completed with no diagnostics. |
| Production build | `npm.cmd run build` | PASS | Next.js compiled and generated all 81 static pages. The first sandboxed attempt could not fetch Google Fonts; the approved network-enabled rerun passed. |

## Test specification

| # | What is guaranteed | Test target | Type | Result |
|---|---|---|---|---|
| 1 | Standard and 2-hour fulfillment payloads include selected representative and unique lead-source IDs. | `fulfillment payload includes sales representative and lead sources for every delivery type` | Unit | PASS |
| 2 | Store Pickup omits package dimensions and includes its selected COD collection account. | `store-pickup payload omits dimensions and includes COD collection account` | Unit | PASS |
| 3 | The shared UI loads sales representatives, lead sources, and active bank accounts. | `shared fulfillment fields load representatives, lead sources, and COD accounts` | Source integration | PASS |
| 4 | Store Pickup accepts a placed COD order before calling the fulfillment endpoint. | `store-pickup fulfillment accepts COD before calling the fulfillment endpoint` | Unit | PASS |
| 5 | Both Orders and Order Details use the shared fields and fulfillment endpoint without retaining `/mark-delivered`. | Order fulfillment and Store Pickup source-contract tests | Source integration | PASS |

## Known boundaries

- Lead sources use the existing active-source dropdown, which intentionally excludes the special system `admin` source because that source requires a separate `adminIds` selection workflow.
- Sales Representative and Lead Sources remain optional, matching the backend schema. The COD Store Pickup bank account is required in the UI.

## Close-icon regression

- RED: `node --test lib\order-fulfillment.test.mjs` failed because the shared dialog close icon was not explicitly a non-submit button and the fulfillment dialogs did not have dedicated close-only handlers.
- GREEN: `node --test lib\order-fulfillment.test.mjs lib\store-pickup.test.mjs` passed 26 tests after both dialogs routed the top-right icon, Escape/outside dismissal, and Cancel button through `closeFulfillmentDialog`. The Reject button remains the only fulfillment-dialog control that calls `runDecision("reject")`.
- `npx.cmd tsc --noEmit --pretty false` passed without diagnostics.

## COD collection-account label

- RED: `node --test lib\order-fulfillment.test.mjs` failed because the fulfillment account selector still used the generic bank-account label.
- GREEN: the focused fulfillment/store-pickup run passed 27 tests after formatting both the selected account and menu options as `handlerName` with `(••••last4)` underneath.
- Coverage: the related coverage run passed 33 tests with 93.44% lines, 86.81% branches, and 92.31% functions overall; the fulfillment helper remained at 100%.
- `npx.cmd tsc --noEmit --pretty false` passed without diagnostics.
- Follow-up RED/GREEN: the label test first failed while the account used a vertical `flex-col` layout, then passed after changing both selected values and menu options to the single-line `Rahul (••••6789)` format.
