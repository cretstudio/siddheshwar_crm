# Orders and inventory filter contract

## Scope

- Align Orders payment and order-status filters with the values accepted by `GET /v1/orders`.
- Support both standard and two-hour delivery filters.
- Convert custom Orders dates from the date input format (`YYYY-MM-DD`) to the API format (`DD-MM-YYYY`).
- Reset every Orders filter, including the date range.
- Prevent Inventory from requesting a stale page after a stock-status change.
- Validate saved Inventory category filters only after category options have loaded, and expose loading, failure, retry, and empty states.
- Sales Channel is intentionally excluded. Its final Online versus Offline (POS + in-store) contract is owned by the backend team.

## RED

Command:

```text
node --test lib/orders-filter-contract.test.mjs
```

Initial result:

- Failed with `ERR_MODULE_NOT_FOUND` because `lib/orders-filter-contract.ts` did not exist.
- After adding the initial contract, failed because `normalizeOrderPaymentStatus` had not yet been implemented.

These failures demonstrated that the exact API value lists, legacy-value migration, delivery mapping, row-status mapping, date conversion, reset behavior, and Inventory interaction behavior were not yet covered by a shared contract.

## GREEN

Command:

```text
node --test lib/orders-filter-contract.test.mjs lib/orders-csv-export.test.mjs lib/orders-date-filter.test.mjs lib/orders-channel-toggle.test.mjs lib/order-sales-channel.test.mjs lib/inventory-stock-status.test.mjs lib/inventory-stock-change.test.mjs lib/inventory-value.test.mjs
```

Result: 38 tests passed, 0 failed.

The suite verifies:

- all ten exact payment-status values;
- all twelve exact order-status values;
- standard, two-hour, and all-delivery mappings;
- migration of legacy saved payment-filter values;
- accurate display mapping for backend payment statuses;
- API date conversion for custom and single-day ranges;
- complete Orders reset behavior;
- synchronous Inventory page reset on stock-filter selection;
- category option loading and failure handling;
- stock-status classification and inventory calculations.

## Additional verification

- `git diff --check` completed without whitespace errors. Git only reported existing LF-to-CRLF conversion warnings.
- A full TypeScript check still reports unrelated pre-existing errors in analytics, contact requests, POS, chart/resizable components, utility test imports, and export utilities. It reported no error in the modified Orders page, Inventory page, or the new filter contract.
- Authenticated browser E2E was not available in this environment, so verification is source- and unit-test-based.
