# Self Delivery Navigation TDD Evidence

## Source and user journey

The journey was derived from the 14 October 2026 request: an administrator can open Self Delivery as a standalone sidebar module directly below Sales instead of finding it inside Shipping.

## RED / GREEN evidence

| Guarantee | Test | Type | Result |
|---|---|---|---|
| Self Delivery is a standalone navigation group immediately after Sales | `lib/self-delivery-navigation.test.mjs` | Source contract | PASS |
| Shipping no longer contains the Self Delivery route | `lib/self-delivery-navigation.test.mjs` | Source contract | PASS |

- RED: `node --test lib/self-delivery-navigation.test.mjs` failed both assertions while Self Delivery was nested under Shipping.
- GREEN: the same command passed 2/2 tests after moving the navigation entry.
- The standalone entry retains the `Shipping` access element, so existing role permissions continue to govern access.

## Coverage and known gaps

The change is configuration-only and is covered by the focused source-contract tests. The broader `lib/*navigation*.test.mjs` run has one unrelated pre-existing failure because `lib/shipping-navigation.test.mjs` still expects the removed text `Shipping Details` in the orders page.
