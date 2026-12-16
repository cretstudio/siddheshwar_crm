# Dashboard API status

The dashboard now consumes the backend changes completed for pending returns and channel-based payments. Backend items for variant inventory, operational order semantics, and previous-period customers are deferred, so the UI avoids claiming those guarantees.

## Implemented contracts

### Pending return count

`GET /v1/orders/returns?status=PENDING&itemPerPage=1&page=1` must return a server-side `total` (at the response root or under `data`). The dashboard uses that total and does not count a capped client-side list.

### Online and offline payment breakdown

`GET /v1/reports/sales` returns payment data grouped by channel:

- `paymentMethodBreakdown.online`: online revenue, order count, and methods such as Razorpay, COD, Wallet, and Other.
- `paymentMethodBreakdown.offline`: POS/offline revenue, order count, and methods such as Cash, UPI, Card, and Wallet.

The dashboard calculates each method's percentage inside its channel and verifies:

1. method revenue equals its channel revenue;
2. online revenue plus offline revenue equals the report's total revenue.

## Deferred items and current UI behaviour

### Variant-level inventory

No new variant-level contract is required for now. Inventory is labelled as a **product-level snapshot**. The UI does not claim that stock totals or low-stock thresholds were verified per variant.

### Operational order semantics

No dedicated `operationalOrders` response is required for now. Pending, confirmed, shipped, delivered, and cancelled values are labelled as **all-time status totals** from the existing dashboard response. Pending cancellation and return requests remain live actionable queues from their dedicated endpoints.

### Previous-period customer comparison

No previous-period customer comparison is shown. The dashboard displays the backend-provided New Customers value with “Previous-period comparison unavailable,” and Repeat Customers is labelled as a backend-reported count.

## Reconciliation rules

- Sales, order count, AOV, revenue trend, sales channels, products, categories, and payments use `/v1/reports/sales` for the selected range.
- Payment percentages are calculated within Online and Offline/POS separately.
- Inventory and latest orders use the existing all-time dashboard request.
- Missing numeric values are displayed as an em dash rather than converted to zero.
