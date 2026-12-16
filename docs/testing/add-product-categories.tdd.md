# Category selector loading — TDD evidence

## User journey

As an admin, I can open any category selector and immediately browse every available category/subcategory without triggering data loading by scrolling. This covers Add/Edit Product, Products filtering, New Stock Audit, Inventory filtering, and Header Navigation.

## Evidence

| Guarantee | Command | Type | Result |
|---|---|---|---|
| Every page reported by the API is fetched and returned in page order | `node --test lib/fetch-all-pages.test.mjs` | Unit | PASS |
| A single-page response causes no extra requests | `node --test lib/fetch-all-pages.test.mjs` | Unit | PASS |
| The updated add-product page compiles | `npm.cmd run build` | Build | PASS |

RED was captured when the test failed because `lib/fetch-all-pages.ts` did not exist. Both tests passed after implementation. The repository has no configured coverage command or component-test runner.
