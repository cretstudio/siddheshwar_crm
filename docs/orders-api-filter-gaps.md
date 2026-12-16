# `GET /v1/orders` — server-side filter gaps

Status: **frontend shipped, awaiting backend.** The Source and Date Range filters were
removed from the admin Orders page because the endpoint cannot honour them. Everything
else is already server-driven.

## Currently supported

`GET /v1/orders` accepts these query params, all verified against the published spec:

| Param | Type | Notes |
|---|---|---|
| `page` | integer | default `1` |
| `itemPerPage` | integer | default `10` |
| `search` | string | matches `orderNumber`, customer `fullName`, or phone |
| `paymentStatus` | enum | lower camelCase: `pending`, `paymentInitialized`, `paymentAuthorized`, `paymentCaptured`, `paid`, `failed`, `refunded` |
| `orderStatus` | enum | UPPER: `PENDING`, `PLACED`, `CONFIRMED`, `CANCELLATION_REQUESTED`, `PROCESSING`, `CANCELLED`, `RETURN_REQUESTED`, `RETURNED`, `REFUNDED` |
| `deliveryStatus` | enum | see below |
| `is2HoursDelivery` | boolean | `true` to restrict to 2-hour delivery |

Response is `PaginatedOrdersResponse` — `{ message, orders[], total, pages, currentPage, itemPerPage }`.
Pagination fields are **top-level**, not nested under a `pagination` object.

`DeliveryStatus` enum: `NOT_CREATED`, `READY_TO_SHIP`, `PACKED`, `PICKUP_SCHEDULED`,
`PICKED_UP`, `SHIPPED`, `IN_TRANSIT`, `OUT_FOR_DELIVERY`, `DELIVERY_ATTEMPT_FAILED`,
`RETURNING_TO_SELLER`, `RETURNED_TO_SELLER`, `DELIVERED`, `CANCELLED`, `FAILED`.

---

## Gap 1 — no date range filter (blocks the Date Range control)

No `startDate` / `endDate` / date param exists on `/v1/orders`, `/v1/orders/my-orders`
or `/v1/orders/customers/{customerId}`.

### Requested

Add two optional ISO-8601 **date** params (`YYYY-MM-DD`), consistent with the
`startDate`/`endDate` convention already used by the dashboard endpoint:

```
GET /v1/orders?startDate=2026-09-28&endDate=2026-10-04
```

| Param | Type | Required | Semantics |
|---|---|---|---|
| `startDate` | string `YYYY-MM-DD` | no | Inclusive lower bound on the order's created date |
| `endDate` | string `YYYY-MM-DD` | no | Inclusive upper bound on the order's created date |

Required behaviour:

1. **Inclusive on both ends.** `startDate=2026-10-01&endDate=2026-10-01` must return
   every order created on 1 Oct, not an empty set.
2. **Date-only, not a timestamp.** Do not parse as UTC midnight. "Last 7 Days" in the
   admin UI means local calendar days, so the comparison must happen in the same
   timezone the order timestamps are stored/returned in. A UTC-midnight parse shifts
   the window by a day for IST and makes `endDate=today` miss the last few hours.
3. **End of day for `endDate`.** If parsed as a datetime, `endDate` must be expanded
   to `23:59:59.999`, otherwise every order created on the final day is dropped.
4. **Omit = unbounded.** Absent param must not constrain that side.
5. **Both absent = current behaviour**, so existing callers are unaffected.
6. `endDate < startDate` should return `orders: []` with `total: 0`, not a 400.

### Why it matters

Date range is the single most requested admin filter — it drives revenue reporting and
reconciliation. Without it the only option is paginating through every order to filter
locally, which does not work past a few thousand rows.

---

## Gap 2 — no source filter (blocks the Source control)

No `source` / `salesChannel` / `billingType` param exists. The `salesChannels` field in
the response schema is a bare `type: string, nullable: true` with **no enum**, so the
frontend has no way to know the valid values to send.

### Requested

```
GET /v1/orders?source=POS
```

| Param | Type | Required | Semantics |
|---|---|---|---|
| `source` | enum | no | Restrict to one sales channel |

Required behaviour:

1. **Define the enum.** Right now `salesChannels` is untyped free text, which means the
   values are not contractually stable. Please constrain it and reuse the same values
   in the query param and the response. Proposed set, aligned with what the admin UI
   needs to distinguish:

   | Value | Meaning |
   |---|---|
   | `ONLINE` | Customer placed via storefront/web |
   | `POS_BILLING` | Billed at a POS terminal |
   | `IN_STORE_ENTRY` | Manually entered in-store (no POS billing) |

   The frontend already renders exactly these three buckets, so if the backend uses a
   different vocabulary, tell us the mapping and we will align.

2. **Accept multiple values** if the UI is to offer a multi-select later —
   `?source=ONLINE,POS_BILLING` or repeated `?source=ONLINE&source=POS_BILLING`.
   Comma-separated matches the existing convention of `search` matching several fields.

3. **Omit = all sources.**

4. **Nullable handling.** `salesChannels` is nullable, so some legacy orders will have
   `null`. Decide explicitly whether `source=ONLINE` excludes them (recommended) and
   whether an `UNATTACHED`/`UNKNOWN` sentinel is needed to select them.

### Why it matters

Online vs. offline split is a core admin view and is already surfaced as summary cards
on the page. Those cards are currently computed from only the current page of results,
so they are **wrong** whenever `total > itemPerPage`.

---

## Gap 3 — `paymentStatus` filter disagrees with the UI labels

Not a missing param, but a semantic mismatch that makes the filter incorrect.

The frontend Payment Status column collapses the 7 backend values into 4 labels:

| UI label | Backend values |
|---|---|
| `PAID` | `paid`, `paymentCaptured` |
| `PENDING` | `pending`, `paymentInitialized`, `paymentAuthorized` |
| `FAILED` | `failed` |
| `REFUNDED` | `refunded` |

`paymentStatus` as a query param is a **single-value exact match**. So a user who picks
"Paid" sends `paymentStatus=paid` and silently loses every order in
`paymentCaptured`. The label promises more than the filter delivers.

### Requested

Make the param accept **multiple comma-separated values**, exact-matching any of them:

```
GET /v1/orders?paymentStatus=paid,paymentCaptured
```

This is the same change requested in Gap 2, and applies equally to `orderStatus` and
`deliveryStatus` for consistency.

**Alternative**, if multi-value is not wanted: split the UI into 7 single-value options
with no grouping, so the label always equals the value. We would need to know which way
you want to go, as it changes the UI.

---

## Gap 4 — soft-deleted orders are returned as live rows

`OrderResponse` carries `isDeleted` (boolean) and `deletedAt` (nullable date), and the
list endpoint returns deleted orders mixed in with live ones. The admin table renders
them identically to real orders, so a deleted order looks actionable.

### Requested

Default the list endpoint to excluding soft-deleted rows, and let admins opt in:

```
GET /v1/orders?includeDeleted=true
```

If changing the default is too risky, at minimum document the current behaviour in the
spec so we can render a "Deleted" badge. The frontend can handle either — we just need
it stated.

---

## Summary of asks

| # | Ask | Type | Blocks |
|---|---|---|---|
| 1 | `startDate` / `endDate` params | new params | Date Range filter (removed from UI) |
| 2 | `source` param + typed enum | new param + schema fix | Source filter (removed from UI); fixes wrong summary cards |
| 3 | Multi-value `paymentStatus` | behaviour change | Payment Status filter is currently wrong for `PAID`/`PENDING` |
| 4 | Exclude or flag soft-deleted | behaviour change | Deleted orders look live |

Gaps 1 and 2 are why two filters were removed from the Orders page. They can be
restored on the frontend as soon as the params exist — the wiring is a few lines each.

## Frontend integration notes

- Order filter changes reset to `page=1`; each new filter combines with the active ones.
- Active filters persist across pagination until the user hits Reset.
- Search is debounced 350ms client-side and sent as `search`.
- `orderStatus` is guarded client-side against sending values outside the documented
  query enum (`PACKED`, `SHIPPED`, `OUT_FOR_DELIVERY`, `DELIVERED`, `COMPLETED` are
  response-only today). **If the query enum is widened, let us know** so the guard can
  be relaxed — those five values are currently selectable in the UI but silently not
  sent.
