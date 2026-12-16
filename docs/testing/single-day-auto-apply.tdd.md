# Single-day calendar auto-apply — TDD evidence

## User journey

As an admin using a single-day filter, I want one date click to apply the filter and close the calendar so I do not need a separate Apply action.

## Guarantees

| Guarantee | Test | Result |
|---|---|---|
| Selecting any day, including the currently selected day, resolves one calendar date | `lib/single-day-date-filter.test.mjs` | PASS |
| A resolved single day is sent to the parent as both range boundaries and closes the popover | `single-day selection auto-applies and closes without an Apply footer` | PASS |
| The status, Clear, and Apply footer remains exclusive to range mode | `single-day selection auto-applies and closes without an Apply footer` | PASS |

## RED / GREEN evidence

- RED: `node --test --test-name-pattern="single-day selection auto-applies" lib/single-day-date-filter.test.mjs` failed because `handleSingleSelect` only updated draft state.
- GREEN: the same command passed after single-day selection called `onChange(value, value)`, closed the popover, and the footer was limited to range mode.

## Known gap

The repository has no component browser-test setup for this shared picker. The source contract test and production build cover this change.
