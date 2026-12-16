# Invoice flat container TDD evidence

## Source

The user requested that the invoice view's outer shadow and border radius be removed.

## User journey

As an administrator viewing a tax invoice, I want the invoice page to have a flat outer container so the document has square corners and no drop shadow.

## Task report

- RED: `node --test tests\invoice-template-style.test.mjs` failed because `.invoice` used `border-radius: 5mm` and `box-shadow: 0 3mm 9mm rgba(58, 16, 27, .08)`.
- GREEN: The same command passed after the outer `.invoice` rule was changed to `border-radius: 0` and `box-shadow: none`.
- Scope: Inner invoice cards, tables, badges, buttons, and print-specific styles were not changed.

## Test specification

| What is guaranteed | Test | Type | Result |
|---|---|---|---|
| The outer invoice container has square corners and no drop shadow | `tests/invoice-template-style.test.mjs` | Template regression | PASS |

## Coverage and known gaps

This repository has no configured coverage command. The focused template regression exercises both requested style guarantees. Browser visual regression coverage is not configured.

## Merge evidence

- RED checkpoint: `7f0f7a1 test: reproduce rounded invoice container`
- GREEN command: `node --test tests\invoice-template-style.test.mjs`
