# POS cart insertion order — TDD evidence

## Journey

As a cashier, I see cart lines in the same order I added them: the first product remains first, each later product is appended, and quantity changes do not move a line.

## RED / GREEN

| Stage | Command | Result | Evidence |
|---|---|---|---|
| RED 1 | `node --test lib/pos-cart-order.test.mjs` | FAIL | `ERR_MODULE_NOT_FOUND` for the not-yet-created `lib/pos-cart-order.ts`. |
| GREEN 1 | `node --test lib/pos-cart-order.test.mjs` | PASS | The four insertion-order and refresh-path tests passed. |
| RED 2 | `node --test lib/pos-cart-order.test.mjs` | FAIL | The barcode field had zero `cartBusy` locks, proving rapid requests could overlap. |
| GREEN 2 | `node --test lib/pos-cart-order.test.mjs` | PASS | 5 tests passed, 0 failed. |
| Type check | `npx tsc --noEmit --pretty false` | PARTIAL | No error was reported in `offlinesale/page.tsx` or `pos-cart-order.ts`; unrelated existing repository errors remain. |

## Guarantees

| Guarantee | Test type | Result |
|---|---|---|
| Server responses are rendered according to first-added item IDs, even when the server array is reversed. | Unit | PASS |
| Updating an existing cart line does not move it. | Unit | PASS |
| Removing a server line keeps the remaining items in their original relative order. | Unit | PASS |
| The post-add refresh receives the newly appended ID order instead of a stale render value. | Static integration | PASS |
| Barcode input and Add button are disabled while a cart mutation is running, preventing response-order races. | Static integration | PASS |

## Click-path audit

Before the fix, `sendAddProduct` applied the new cart and then called `refreshCart()` from the old render closure. That refresh reused the previous `localCartItemIds`, potentially undoing the new order. Also, `projectCartForSession` filtered the server array but retained the server's ordering. The fixed path appends IDs once, reorders the returned cart by those IDs, and passes the same order to the immediate refresh.

The repository has no configured coverage command, so no numeric coverage result is available. No checkpoint commits were created because the worktree contains unrelated user changes and the user did not request commits.
