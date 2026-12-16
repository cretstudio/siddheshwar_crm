# Customer detail frontend fixes — TDD evidence

## Scope

The customer detail page must show a country-code-aware phone number with a `mobileNumber` fallback and show the full created timestamp. Referred Customer, Role, Role Description, and Last Updated must not be rendered.

## Evidence

| Guarantee | Test | Result |
|---|---|---|
| Country code is combined with the primary phone without duplication | `formats the country code with the primary phone` | PASS |
| `mobileNumber` is used when `phone` is absent | `uses mobileNumber when phone is missing...` | PASS |
| Missing phone and invalid timestamp values have safe fallbacks | Focused fallback tests | PASS |
| Created values include date and time | `formats full timestamps...` | PASS |
| Excluded profile fields are not rendered | `does not render fields excluded from the customer profile` | PASS |
| Customer order numbers link to `/orders/{order.id}` without another list request | `links customer order numbers to their order detail pages` | PASS |

- RED: `node --test lib/customer-detail-display.test.mjs` failed with `ERR_MODULE_NOT_FOUND` before the helper existed.
- GREEN/coverage: `node --test --experimental-test-coverage lib/customer-detail-display.test.mjs` passed 5/5 tests with 100% line/function and 94.74% branch coverage.
- Build: `npm.cmd run build` completed successfully.
- Repository typecheck: existing unrelated failures remain in analytics, contact requests, POS, chart/resizable components, and export utilities; no changed customer-detail files were reported.
- No commits were created, as requested.
