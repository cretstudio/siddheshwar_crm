# Order fulfillment API: UI integration and Swagger update

This document mirrors the live backend Swagger contract verified on 2026-11-21.

## Rules

- The backend determines fulfillment type from the stored order. Do not send a fulfillment type from the UI.
- `leadSourceIds` and `salesRepresentativeId` are optional. Omit them when unavailable; do not send an empty array or empty string.
- `bankAccountId` is required only for Store Pickup + COD. Omit it for Store Pickup + prepaid and all non-Store-Pickup fulfillment calls.

## Payload combinations

| Order type | Endpoint | Request body | Required |
| --- | --- | --- | --- |
| Standard courier | `POST /v1/orders/{orderId}/fulfillment` | `{ "width": 10, "height": 10, "weight": 500 }` | `width`, `height`; `weight` optional |
| Standard courier without weight | same | `{ "width": 10, "height": 10 }` | `width`, `height` |
| Standard courier with optional attribution | same | dimensions plus optional `leadSourceIds` and/or `salesRepresentativeId` | `width`, `height` |
| 2-hour delivery | same | `{}` or no body | none |
| 2-hour with attribution | same | attribution fields only | none |
| Store Pickup + COD | `POST /v1/orders/{orderId}/fulfillment` | `bankAccountId` plus optional attribution | `bankAccountId` |
| Store Pickup + prepaid | same | optional attribution or `{}` | none |

For a placed Store Pickup + COD order, call the existing admin accept endpoint first. Then call the fulfillment endpoint. A confirmed Store Pickup order can call the fulfillment endpoint directly.

## OpenAPI schemas

```yaml
CreateOrderFulfillmentRequest:
  type: object
  additionalProperties: false
  properties:
    width:
      type: number
      minimum: 0.01
      description: Package width in centimetres; required for standard shipping.
      example: 10
    height:
      type: number
      minimum: 0.01
      description: Package height in centimetres; required for standard shipping.
      example: 10
    weight:
      type: number
      minimum: 0.01
      description: Optional package weight in grams.
      example: 500
    leadSourceIds:
      type: array
      uniqueItems: true
      items:
        type: string
        format: uuid
      description: Optional lead-source attribution. Omit when unavailable.
    salesRepresentativeId:
      type: string
      format: uuid
      description: Optional sales representative attribution. Omit when unavailable.
    bankAccountId:
      type: string
      format: uuid
      description: Required only for Store Pickup paid by COD; omit for prepaid and delivery orders.
  description: >-
    Standard shipping requires width and height. 2-hour delivery accepts an
    empty body. Store Pickup omits dimensions. Attribution fields are optional
    for every fulfillment type.
```

## Request examples

### Standard courier with optional data

```json
{
  "width": 10,
  "height": 10,
  "weight": 500,
  "leadSourceIds": ["660e8400-e29b-41d4-a716-446655440000"],
  "salesRepresentativeId": "770e8400-e29b-41d4-a716-446655440000"
}
```

### 2-hour delivery without optional data

```json
{}
```

### Store Pickup + COD

```json
{
  "bankAccountId": "550e8400-e29b-41d4-a716-446655440000",
  "leadSourceIds": ["660e8400-e29b-41d4-a716-446655440000"],
  "salesRepresentativeId": "770e8400-e29b-41d4-a716-446655440000"
}
```

### Store Pickup + prepaid

```json
{
  "leadSourceIds": ["660e8400-e29b-41d4-a716-446655440000"]
}
```

Do not include `bankAccountId` in the prepaid request.

## Example responses

### Standard fulfillment (`201`)

```json
{
  "message": "Order fulfillment created successfully",
  "data": {
    "order": {
      "id": "4d9f8a97-7f39-4dcb-b3b3-15d9869f413f",
      "orderNumber": "ORD-261121-0001",
      "orderStatus": "PROCESSING",
      "deliveryStatus": "READY_TO_SHIP",
      "leadSourceIds": ["660e8400-e29b-41d4-a716-446655440000"],
      "salesRepresentativeId": "770e8400-e29b-41d4-a716-446655440000",
      "shipments": [{
        "id": "880e8400-e29b-41d4-a716-446655440000",
        "awbNumber": "AWB123456789",
        "status": "READY_TO_SHIP"
      }]
    }
  }
}
```

### Store Pickup fulfillment (`201`)

```json
{
  "message": "Order fulfillment created successfully",
  "data": {
    "order": {
      "id": "4d9f8a97-7f39-4dcb-b3b3-15d9869f413f",
      "orderNumber": "ORD-261121-0002",
      "leadSourceIds": ["660e8400-e29b-41d4-a716-446655440000"],
      "salesRepresentativeId": "770e8400-e29b-41d4-a716-446655440000"
    },
    "shipment": null
  }
}
```

## UI developer implementation

1. Load the order and derive mode from `fulfillmentMethod`, `is2HoursDelivery`, payment fields, and current status.
2. Standard shipping: collect width and height; collect weight optionally; POST to `/fulfillment`.
3. 2-hour delivery: hide dimensions and POST `{}` to `/fulfillment`.
4. Store Pickup: POST to `/fulfillment`. For placed COD, accept first.
5. Store Pickup + COD: resolve and require `bankAccountId`, then include it in the fulfillment payload.
6. Store Pickup + prepaid: do not load or require a bank account for this action.
7. Add attribution fields only when non-empty, then refresh the order after success.

Expected validation error example:

```json
{
  "message": "bankAccountId is required for COD store pickup"
}
```
