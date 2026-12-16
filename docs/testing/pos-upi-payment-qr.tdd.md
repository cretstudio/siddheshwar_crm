# POS UPI payment QR — TDD evidence

## Journey

In POS billing, the operator selects UPI and then chooses an active bank account. Accounts with a saved `upi_Id` open a payment popup containing a scannable UPI QR for that account and the order grand total. After the customer pays, the operator records the UPI transaction ID and completes the sale against the selected account.

## RED / GREEN

| Stage | Command | Result | Evidence |
|---|---|---|---|
| RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | The new suite failed with `ERR_MODULE_NOT_FOUND` because the UPI URI helper did not exist. |
| Contract RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 3 passed, 1 failed because the lightweight account dropdown did not guarantee `upi_Id` in its response. |
| GREEN | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Passed | 4 passed, 0 failed after adding the UPI URI helper, QR component, and POS account-selection popup. |
| Regression | `node --experimental-strip-types --test lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 11 passed, 0 failed. |
| Account-loading RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 4 passed, 1 failed because the split-payment effect depended on `accountsLoading` and cancelled its own request after setting that state to `true`. |
| Account-loading GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 17 passed, 0 failed after removing the self-cancelling effect dependency. |
| Payment alignment RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 5 passed, 1 failed because the Payment buttons still stacked each icon above its label. |
| Payment alignment GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 18 passed, 0 failed after horizontally aligning the icon and label in all four Payment buttons. |
| Required marker RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 6 passed, 1 failed because POS Payment headings did not display the required `*` marker. |
| Required marker GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 19 passed, 0 failed after marking every POS Payment heading as required. |
| UPI label RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 7 passed, 1 failed because the normal Payment section still wrapped the UPI transaction input in a visible label. |
| UPI label GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 20 passed, 0 failed after removing the visible label and retaining an accessible input name. |
| Existing transaction RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | The suite could not import the missing QR-visibility rule for an existing UPI transaction ID. |
| Existing transaction GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 21 passed, 0 failed after bypassing QR display when a UPI transaction ID is already entered. |
| Wallet totals RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 9 passed, 1 failed because Total was hidden in Billing Summary and the footer repeated the pre-wallet total. |
| Wallet totals GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 22 passed, 0 failed after showing Total in Billing Summary and the post-wallet amount in the footer. |
| Gift wrap row RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 10 passed, 1 failed because Gift wrap was still a dashed checkbox card with a gift icon and inline amount input. |
| Gift wrap row GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 23 passed, 0 failed after converting Gift wrap to a ₹0 calculation row with a pencil-triggered amount dialog. |
| Gift wrap spacing and wording RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 10 passed, 2 failed because disabled discount controls left an empty spacing block and the footer still said `Balance due`. |
| Gift wrap spacing and wording GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 24 passed, 0 failed after removing the empty spacing block and renaming the footer value to `Amount Payable`. |
| Gift wrap removal GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 24 passed, 0 failed after removing the dialog helper copy and replacing Cancel with a destructive Remove action that persists ₹0. |
| Conditional amount payable RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 11 passed, 1 failed because the footer showed Amount Payable even when no wallet amount was applied. |
| Conditional amount payable GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 24 passed, 0 failed after showing Amount Payable only when the wallet deduction is greater than ₹0. |
| Wallet summary placement RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 11 passed, 1 failed because the wallet control and post-wallet amount were still separated from Total in the footer. |
| Wallet summary placement GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 24 passed, 0 failed after moving the wallet control below Total, striking the original total, and showing the payable amount in green. |
| Gift Wrap keyboard entry RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 11 passed, 1 failed because a zero Gift Wrap amount opened as `0` and the dialog was not submitted by Enter. |
| Gift Wrap keyboard entry GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 24 passed, 0 failed after opening a zero amount as an empty field and submitting the amount through the form on Enter. |
| Highlighted Total RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 11 passed, 1 failed because Total still used surrounding separators and had no highlighted background. |
| Highlighted Total GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 24 passed, 0 failed after removing the separators above and below Total and adding a subtle highlighted background. |
| Wallet alignment RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 11 passed, 1 failed because the wallet action remained left-aligned below Total. |
| Wallet alignment GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 24 passed, 0 failed after right-aligning the wallet action and its popover with Total. |
| Wallet footer relocation RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 11 passed, 1 failed because the wallet action was still rendered inside Billing Summary. |
| Wallet footer relocation GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 24 passed, 0 failed after moving the wallet action into the footer immediately before the order button. |
| Wallet payment integration RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 11 passed, 1 failed because wallet still appeared as a footer action without an explicit deduction and remaining-payable breakdown. |
| Wallet payment integration GREEN | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Passed | 12 passed, 0 failed after integrating wallet into Payment and showing both Wallet deduction and Remaining payable. |
| Compact wallet viewport RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 11 passed, 1 failed because the wallet used a two-tier card and the checkout card had no dynamic viewport-height cap. |
| Compact wallet viewport GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 24 passed, 0 failed after consolidating wallet details into one compact row and capping checkout below `100dvh`. |
| Wallet calculation row RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 11 passed, 1 failed because wallet still occupied a separate Payment card instead of participating in the bill calculation. |
| Wallet calculation row GREEN | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Passed | 12 passed, 0 failed after adding a green Wallet row after Gift Wrap with available balance and a default ₹0 applied value. |
| Wallet Enter submit RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 11 passed, 1 failed because the wallet amount input had no Enter affordance and Enter did not close its popover. |
| Wallet Enter submit GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 24 passed, 0 failed after adding an Enter icon and closing the controlled wallet popover on form submission. |
| Footer payable RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 11 passed, 1 failed because the footer contained only the order action. |
| Footer payable GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 24 passed, 0 failed after adding the post-wallet Total Payable value to the left of the order button. |
| Wallet beside payable RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 11 passed, 1 failed because wallet was still part of Billing Summary instead of the footer payable group. |
| Wallet beside payable GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 24 passed, 0 failed after moving wallet beside Total Payable, making Billing Summary Total plain and bold, and applying the wallet strike-through to Total Payable. |
| Payment divider RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 11 passed, 1 failed because Billing Summary flowed directly into Payment without a divider. |
| Payment divider GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 24 passed, 0 failed after inserting a divider immediately above Payment. |
| Total hierarchy RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 11 passed, 1 failed because Billing Summary Total used heading-like bold weight. |
| Total hierarchy GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 24 passed, 0 failed after changing Total to same-size medium-weight calculation styling. |
| Total dashed divider RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 11 passed, 1 failed because Total had no dashed divider above it. |
| Total dashed divider GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 24 passed, 0 failed after adding a subtle dashed top border and spacing above Total. |
| Vertical payment alignment RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 11 passed, 1 failed because Cash, Card, UPI, and Split still placed their icon beside the label. |
| Vertical payment alignment GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 24 passed, 0 failed after restoring icon-over-label alignment for all four payment buttons. |
| Wallet footer breakdown RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 11 passed, 1 failed because the footer combined the wallet-adjusted amount with Total Payable instead of presenting a clear breakdown. |
| Wallet footer breakdown GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 24 passed, 0 failed after separating Total Payable, Wallet Applied, and Final Amount into compact two-line values. |
| Wallet hierarchy RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 11 passed, 1 failed because all three footer amounts competed at the same visual weight. |
| Wallet hierarchy GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 24 passed, 0 failed after muting Total Payable, reducing Wallet Applied, and emphasizing the separated Final Amount. |
| Compact wallet total RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 11 passed, 1 failed because wallet application still used a separate Final Amount column. |
| Compact wallet total GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 24 passed, 0 failed after restoring the crossed and reduced values under Total Payable and rendering `Wallet Applied | value` inline. |
| Editable wallet capsule RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 11 passed, 1 failed because the wallet edit action was uncontained text using the old `Wallet Applied` copy. |
| Editable wallet capsule GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 24 passed, 0 failed after introducing a small pencil-marked capsule with the copy `Wallet Used · value`. |
| Wallet capsule sign RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 11 passed, 1 failed because the capsule unnecessarily prefixed the wallet amount with a minus sign. |
| Wallet capsule sign GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 24 passed, 0 failed after displaying the wallet value without a minus sign. |
| Split-field labels RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 12 passed, 1 failed because split-payment amount inputs had no visible label and did not share the account and transaction-field baseline. |
| Split-field labels GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 25 passed, 0 failed after adding consistent Amount labels and aligning every field row. |
| Wallet payment lock RED | `node --experimental-strip-types --test lib/upi-payment.test.mjs` | Expected failure | 12 passed, 1 failed because the wallet action was enabled before any payment method was selected. |
| Wallet payment lock GREEN | `node --experimental-strip-types --test lib/pos-payment-accounts.test.mjs lib/order-pos-payment.test.mjs lib/upi-payment.test.mjs` | Passed | 27 passed, 0 failed after requiring Cash, Card, UPI, or Split selection before wallet editing. |
| TypeScript | `npx.cmd tsc --noEmit --pretty false` | Existing repository failures | No error references the wallet summary or Gift Wrap dialog changes. The pre-existing POS error remains at `offlinesale/page.tsx:714`; unrelated errors remain elsewhere. |
| ESLint | `npx.cmd eslint ...` | Repository configuration unavailable | ESLint 10 could not run because the repository has no `eslint.config.*` file. |

## Guarantees

| # | Guarantee | Test | Result |
|---|---|---|---|
| 1 | The QR payload combines the selected account UPI ID and grand total using a standard `upi://pay` URI. | `builds a UPI payment URI from the selected account and grand total` | PASS |
| 2 | Invalid UPI IDs and non-positive totals do not produce payment payloads. | `does not build an invalid or zero-value payment QR payload` | PASS |
| 3 | The frontend reads the required API key `upi_Id` and tolerates legacy `upiId` responses. | `reads the API upi_Id key while tolerating the legacy camel-case key` | PASS |
| 4 | Selecting a UPI-capable account opens a QR popup before sale completion. | `POS account selection opens the UPI QR popup before completing the sale` | PASS |
| 5 | Accounts without a UPI ID cannot be chosen for QR payment and are labelled accordingly. | POS source-contract coverage | PASS |
| 6 | POS requests full active account records so the saved `upi_Id` is available for QR generation. | POS source-contract coverage | PASS |
| 7 | Starting split-payment account loading does not cancel the request and leave the selector permanently loading. | `split payment account loading does not cancel itself when loading starts` | PASS |
| 8 | Cash, Card, UPI, and Split buttons render each icon above its label. | `payment method buttons stack each icon above its label` | PASS |
| 9 | Every POS layout labels the required section as `Payment *`. | `every POS payment section marks payment as required` | PASS |
| 10 | Normal UPI payment shows only the transaction input, without a visible `UPI Transaction ID` label. | `normal UPI payment keeps an accessible input without a visible transaction label` | PASS |
| 11 | Choosing a UPI account skips the QR dialog when an external transaction ID already confirms payment. | `shows a UPI QR only while the external transaction ID is empty` plus POS source-contract coverage | PASS |
| 12 | Billing Summary shows a plain Total with no wallet row; after wallet use, Total Payable shows the crossed original and reduced value while a small editable capsule reads `Wallet Used · value`. | `checkout footer combines total payable and shows wallet applied inline` | PASS |
| 13 | Gift Wrap is a normal calculation row, defaults to ₹0, opens an empty amount field when unset, submits on Enter, has no gift icon, and provides a red Remove action that persists ₹0. | `gift wrap is a normal calculation row edited through an amount dialog` | PASS |
| 14 | Disabled discount controls do not create an empty vertical gap above Gift wrap. | `disabled discount controls do not add an empty gap above gift wrap` | PASS |
| 15 | Cash, UPI, and Card amount inputs have consistent visible Amount labels and align with account and transaction fields. | `split payment fields use aligned visible amount labels` | PASS |
| 16 | The POS wallet control remains disabled until a normal payment method or Split is selected. | `checkout footer combines total payable and shows wallet applied inline` | PASS |

## Coverage and gaps

The QR encoding helper and POS integration contracts are covered, and existing POS payment tests remain green. The repository does not provide a configured component-test runner or a lint configuration. Authenticated browser validation with live bank-account data remains a follow-up gap.
