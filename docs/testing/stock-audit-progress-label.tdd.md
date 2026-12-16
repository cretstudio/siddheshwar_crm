# Stock audit progress quantity label - TDD evidence

## User journey

As an inventory administrator, I want the Progress column to identify its values as quantities so that `scanned / expected` is immediately clear.

As an inventory administrator scanning stock, I want the scanned and remaining quantity summaries above the items table so that I see the audit status before reviewing rows.

## RED and GREEN

- RED: `node --test lib/stock-audit-display.test.mjs`
  - Result: 5 passed, 1 failed because the Progress header had no quantity label.
- GREEN: `node --test lib/stock-audit-display.test.mjs`
  - Result: 6 passed, 0 failed.
- Summary placement RED: `node --test lib/stock-audit-display.test.mjs`
  - Result: 6 passed, 1 failed because the quantity summaries followed the Audit Items table.
- Summary placement GREEN: `node --test lib/stock-audit-display.test.mjs`
  - Result: 7 passed, 0 failed.
- Audit-wide totals RED: `node --test lib/stock-audit-display.test.mjs`
  - Result: 7 passed, 1 failed because the cards summed only the current paginated scan rows.
- Audit-wide totals GREEN: `node --test lib/stock-audit-display.test.mjs`
  - Result: 8 passed, 0 failed.
- Split workspace RED: `node --test lib/stock-audit-display.test.mjs`
  - Result: 8 passed, 1 failed because controls and the Audit Items table were still in one vertical column.
- Split workspace GREEN: `node --test lib/stock-audit-display.test.mjs`
  - Result: 9 passed, 0 failed.
- Header redesign RED: `node --test lib/stock-audit-display.test.mjs`
  - Result: 8 passed, 1 failed because the back link and title were still embedded in the left rail.
- Header redesign GREEN: `node --test lib/stock-audit-display.test.mjs`
  - Result: 9 passed, 0 failed.
- Viewport scrolling RED: `node --test lib/stock-audit-display.test.mjs`
  - Result: 9 passed, 1 failed because the audit table still expanded the page height.
- Viewport scrolling GREEN: `node --test lib/stock-audit-display.test.mjs`
  - Result: 10 passed, 0 failed.
- Scroll height-chain RED: `node --test lib/stock-audit-display.test.mjs`
  - Result: 8 passed, 2 failed because the right grid pane did not stretch to provide a constrained scroll height.
- Scroll height-chain GREEN: `node --test lib/stock-audit-display.test.mjs`
  - Result: 10 passed, 0 failed.
- CTA hierarchy RED: `node --test lib/stock-audit-display.test.mjs`
  - Result: 10 passed, 1 failed because Search remained primary and Scan remained neutral.
- CTA hierarchy GREEN: `node --test lib/stock-audit-display.test.mjs`
  - Result: 11 passed, 0 failed.
- Unique-barcode quantity RED: `node --test lib/stock-audit-display.test.mjs`
  - Result: 11 passed, 1 failed because quantity was optional, blank by default, and allowed zero.
- Unique-barcode quantity GREEN: `node --test lib/stock-audit-display.test.mjs`
  - Result: 12 passed, 0 failed.
- Immersive/UNIQUE correction RED: `node --test lib/stock-audit-display.test.mjs`
  - Result: 11 passed, 2 failed because the default quantity was still sent and immersive navigation could retain expanded state.
- Immersive/UNIQUE correction GREEN: `node --test lib/stock-audit-display.test.mjs`
  - Result: 13 passed, 0 failed.
- Shared increment RED: `node --test lib/stock-audit-display.test.mjs`
  - Result: test target failed because the shared-barcode payload builder did not exist and entered quantity replaced the current total.
- Shared increment GREEN: `node --test lib/stock-audit-display.test.mjs`
  - Result: 15 passed, 0 failed.
- Unscan identifier RED: `node --test lib/stock-audit-display.test.mjs`
  - Result: 15 passed, 1 failed because undo still sent the barcode value where the endpoint expects a scan record ID.
- Unscan identifier GREEN: `node --test lib/stock-audit-display.test.mjs`
  - Result: 16 passed, 0 failed.

## Guarantee

| What is guaranteed | Evidence | Result |
|---|---|---|
| The Stock Audits Progress header includes a compact `In quantity` tag | `audit list labels progress values as quantities` | PASS |
| Scanned Qty and Remaining Qty appear before the Audit Items table | `scan quantity summaries appear above the audit items table` | PASS |
| Summary quantities use audit-wide API totals and are independent of table pagination/search | `scan quantity summaries use audit-wide totals instead of paginated rows` | PASS |
| Remaining Qty uses the API-provided `overallRemainingTotalQuantity` rather than a frontend calculation | `scan quantity summaries use audit-wide totals instead of paginated rows` | PASS |
| Scan controls and totals occupy the left rail while Audit Items occupy the right pane on wide screens | `scan page uses a clean header above the scanner rail and audit table` | PASS |
| The page uses a full-width title/action header, has no redundant back link, and keeps scanner/table content in responsive panes | `scan page uses a clean header above the scanner rail and audit table` | PASS |
| The desktop workspace fits the available viewport and Audit Items rows scroll beneath a sticky table header | `scan workspace fits the viewport and scrolls audit rows internally` | PASS |
| The right grid pane stretches through section and card height so the Audit Items overflow container can scroll | `scan workspace fits the viewport and scrolls audit rows internally` | PASS |
| Scan is the emphasized primary CTA and table Search is a quieter outlined action | `scan is the primary CTA while table search stays secondary` | PASS |
| Barcode scans display quantity 1 by default but omit that field from the request for UNIQUE-barcode compatibility; multi-quantity scans still send it | `barcode scans omit the default quantity for unique-barcode compatibility` | PASS |
| The immersive scan route remounts its off-canvas navigation closed by default | `scan route uses immersive chrome with on-demand navigation` | PASS |
| Shared-barcode scans send current scanned quantity plus the entered increment, while UNIQUE scans omit quantity | `shared barcode scans add entered quantity to the current scanned total`; `unique barcode scans omit quantity` | PASS |
| Undo calls address the scan record by `item.id` while retaining the barcode for local UI updates | `unscan sends the scan record id instead of the barcode value` | PASS |

## Known gaps

This copy-only table-header change was verified by the focused source regression test; no browser visual test was run.
