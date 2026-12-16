# Stock audit item page size — TDD evidence

## Scope

The Audit Items table on the stock-audit scan page must default to View 100 and request 100 records from the API.

## Evidence

- RED: the focused test failed while `defaultScanPageSize` was `10`.
- GREEN: `node --test --experimental-test-coverage lib/stock-audit-display.test.mjs` passed after changing the default to `100`.
- The existing query continues to send `itemPerPage: String(pageSize)`.
- `npm.cmd run build` completed successfully.
- No commits were created, as requested.
