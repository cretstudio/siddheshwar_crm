# Order invoice split actions TDD evidence

## Source

The user requested a split invoice action with Print Invoice as the primary button and Download Invoice in its dropdown.

## User journey

As an administrator viewing an order, I want Print Invoice to open the browser print dialog immediately while keeping a direct PDF download available from the adjacent menu without opening another tab.

## Task report

- RED: `node --test lib\order-invoice-actions.test.mjs` failed because the order page had one Download Invoice button, no print-first split action, and the PDF renderer captured an absolutely positioned hidden clone.
- RED (direct download): the focused test failed because Download Invoice still created a new browser window instead of using a dedicated direct-download path; a follow-up RED also covered backend-provided invoice URLs.
- RED (direct print): the focused tests caught hosted invoices opening `invoiceUrl`, the Chrome PDF-viewer tab appearing behind the print dialog, and URL-only orders being rejected as unavailable.
- GREEN: `node --test lib\order-invoice-actions.test.mjs lib\order-pos-payment.test.mjs tests\invoice-template-style.test.mjs` passed all 12 tests.
- Type safety: `npx.cmd tsc --noEmit` remains blocked by pre-existing errors in unrelated analytics, contact-request, POS, chart, resizable, and utility files; it reported no invoice-file errors.
- Production build: `npm.cmd run build` completed successfully with Next.js 16.2.9.

## Test specification

| What is guaranteed | Test | Type | Result |
|---|---|---|---|
| Print Invoice renders off-screen and invokes the print dialog without opening a visible preview or PDF-viewer tab | `order details expose print as the primary split-button action` | UI source regression | PASS |
| URL-only invoices use an invisible PDF frame instead of showing “Invoice unavailable” | `print supports URL-only invoices without opening a visible viewer` | Conditional-path regression | PASS |
| Download Invoice is available from the adjacent dropdown and downloads from an off-screen invoice frame without opening a tab | `split-button menu exposes direct invoice download` | Interaction wiring | PASS |
| PDF capture uses the visible invoice sheet in normal document flow | `invoice download captures the visible sheet in normal document flow` | PDF regression | PASS |
| Pending POS orders still show Record Payment instead of invoice actions | `order details replaces invoice download with the record-payment flow` | Existing regression | PASS |

## Coverage and known gaps

The repository has no configured coverage command. Focused behavior, existing payment-flow regression, template styling, and the production build passed. The repository-wide TypeScript check has unrelated existing failures, and browser visual regression coverage is not configured.

## Merge evidence

- RED checkpoint: `159226c test: define invoice split-button behavior`
- Direct-download RED checkpoint: `bdfd9a0 test: require direct invoice download`
- Invoice-URL RED checkpoint: `5c747d3 test: cover direct invoice URL downloads`
- Direct-print RED checkpoint: `4abd4f9 test: require direct invoice print dialog`
- PDF-viewer RED checkpoints: `8915cc4 test: reproduce PDF viewer print regression`, `b461fc9 test: require print without visible preview`
- URL-only print RED checkpoint: `bc3ee67 test: reproduce URL-only invoice print failure`
- GREEN command: `node --test lib\order-invoice-actions.test.mjs lib\order-pos-payment.test.mjs tests\invoice-template-style.test.mjs`
