# Admin phone placeholder display — TDD evidence

## User journey

As an admin, I want the backend placeholder phone number `0000000000` to display
as `-` everywhere, while real phone numbers and editable/API values remain unchanged.

## Red

`node --test lib/admin-phone-display.test.mjs` failed with
`ERR_MODULE_NOT_FOUND` because the shared admin phone formatter did not exist.

## Green

`node --test --experimental-test-coverage lib/admin-phone-display.test.mjs lib/order-phone-display.test.mjs`
passes six tests with 100% line, branch, and function coverage for the shared
phone-display helpers.

| What is guaranteed | Test type | Result |
| --- | --- | --- |
| Exact and whitespace-padded placeholder values display as `-` | Unit | PASS |
| Real numbers remain unchanged and callers can choose their empty-state label | Unit | PASS |
| Order pages continue using the shared behavior | Unit + source integration | PASS |
| Customer, employee, search, lead, sales, shipping, wallet, POS, notification, supplier, media, review, contact, and receipt surfaces use the shared formatter | Source integration | PASS |

Editable inputs and API request payloads intentionally keep their original values;
the conversion is presentation-only.
