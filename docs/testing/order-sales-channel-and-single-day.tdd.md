# Order sales channel and single-day selection — TDD evidence

## User journeys

- As an admin, I want the Sales Channel filter to use only the `salesChannels`
  value returned for each order, so unrelated fields cannot misclassify orders.
- As an admin, I want one click to complete a Single day selection, including
  when I click the currently selected day, so Apply is immediately available.

## RED

`node --test lib/order-sales-channel.test.mjs lib/single-day-date-filter.test.mjs`
failed because the response-field filter helper did not exist and the single-day
calendar allowed the selected day to toggle to an empty value.

## GREEN

The same focused command passes all 8 tests.

| What is guaranteed | Test type | Result |
| --- | --- | --- |
| Only `online` and `offline` are accepted from `salesChannels` | Unit | PASS |
| Filtering ignores unrelated properties such as payment type | Unit | PASS |
| The API request uses `salesChannels` directly without website/POS aliases | Source integration | PASS |
| Returned rows are validated against their `salesChannels` value | Source integration | PASS |
| A single-day calendar click sets both date boundaries | Source integration | PASS |
| Re-clicking the selected day does not require a second click | Source integration | PASS |

No live order mutation was performed. Git checkpoint commits were not created
because the working tree already contains the user's uncommitted changes.
