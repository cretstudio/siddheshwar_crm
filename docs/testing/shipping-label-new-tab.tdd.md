# Shipping Label New Tab — TDD Evidence

## User journey

As an admin on the Shipping page, I can open a shipment's Delhivery packing-slip PDF in a new browser tab instead of downloading a response file.

## Evidence

| Guarantee | Validation | Result |
|---|---|---|
| The documented `pdf_download_link` inside `data.packages` is recognized | `node --test --experimental-test-coverage lib/shipment-label.test.mjs` | PASS |
| Existing URL, base64, array, and nested response formats remain supported | Same focused test command | PASS |
| The Shipping page and label-opening integration compile | `npm.cmd run build` | PASS |

RED was captured when the documented `pdf_download_link` returned `null`. After implementation, 3 tests passed with 96.67% line, 86.11% branch, and 100% function coverage for the response parser.

The Shipping page now opens a blank tab synchronously, requests `GET /v1/shipping/shipments/{shipmentId}/label?pdf=true&pdf_size=A4`, and navigates that tab to the returned Delhivery link. It does not create an anchor with a `download` attribute. Other order-page label actions remain unchanged.
