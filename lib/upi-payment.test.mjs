import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import { buildUpiPaymentUri, getBankAccountUpiId, shouldShowUpiPaymentQr } from "./upi-payment.ts"

test("builds a UPI payment URI from the selected account and requested payment amount", () => {
  const uri = buildUpiPaymentUri({
    upiId: " payments@upi ",
    amount: 1299.5,
    payeeName: "Siddheshwar Pearls",
  })

  assert.ok(uri)
  const parsed = new URL(uri)
  assert.equal(parsed.protocol, "upi:")
  assert.equal(parsed.hostname, "pay")
  assert.equal(parsed.searchParams.get("pa"), "payments@upi")
  assert.equal(parsed.searchParams.get("pn"), "Siddheshwar Pearls")
  assert.equal(parsed.searchParams.get("am"), "1299.50")
  assert.equal(parsed.searchParams.get("cu"), "INR")
})

test("does not build an invalid or zero-value payment QR payload", () => {
  assert.equal(buildUpiPaymentUri({ upiId: "", amount: 500 }), null)
  assert.equal(buildUpiPaymentUri({ upiId: "payments@upi", amount: 0 }), null)
  assert.equal(buildUpiPaymentUri({ upiId: "payments@upi", amount: Number.NaN }), null)
})

test("shows a UPI QR only while the external transaction ID is empty", () => {
  assert.equal(shouldShowUpiPaymentQr(""), true)
  assert.equal(shouldShowUpiPaymentQr("   "), true)
  assert.equal(shouldShowUpiPaymentQr("UPI-PAID-123"), false)
})

test("reads the API upi_Id key while tolerating the legacy camel-case key", () => {
  assert.equal(getBankAccountUpiId({ upi_Id: "primary@upi", upiId: "legacy@upi" }), "primary@upi")
  assert.equal(getBankAccountUpiId({ upiId: " legacy@upi " }), "legacy@upi")
  assert.equal(getBankAccountUpiId({}), "")
})

test("POS account selection follows backend account keys for normal and split payments", () => {
  const posPage = readFileSync(
    new URL("../app/(app)/offlinesale/page.tsx", import.meta.url),
    "utf8",
  )
  const qrComponent = readFileSync(
    new URL("../components/upi-payment-qr.tsx", import.meta.url),
    "utf8",
  )

  assert.match(posPage, /upi_Id\?: string \| null/)
  assert.match(posPage, /mode: "DROPDOWN"/)
  assert.match(posPage, /paymentMethod=\{props\.paymentMethod\}/)
  assert.match(posPage, /amount=\{balanceDue\}/)
  assert.match(posPage, /upiBankAccountId/)
  assert.match(posPage, /cardBankAccountId/)
  assert.match(posPage, /amount=\{parsed\.upi\}/)
  assert.match(posPage, /\$\{option\.label\} collection account/)
  assert.match(posPage, /bankAccountId && !splitPayment/)
  assert.match(posPage, /UPI Payment/)
  assert.match(posPage, /Enter the UPI transaction ID after payment/)
  assert.match(posPage, /if \(!shouldShowUpiPaymentQr\(reference\)\)/)
  assert.doesNotMatch(posPage, /Create POS sales and generate customer invoices/)
  assert.match(qrComponent, /QRCode\.toDataURL\(paymentUri/)
  assert.match(qrComponent, /alt=\{`Scan to pay/)
})

test("split payment account loading does not cancel itself when loading starts", () => {
  const posPage = readFileSync(
    new URL("../app/(app)/offlinesale/page.tsx", import.meta.url),
    "utf8",
  )
  const splitPaymentDialog = posPage.slice(
    posPage.indexOf("function SplitPaymentDialog"),
    posPage.indexOf("function SalesRepresentativeSelect"),
  )

  assert.match(splitPaymentDialog, /\}, \[bankAccounts\.length, open\]\)/)
  assert.doesNotMatch(splitPaymentDialog, /\[accountsLoading, bankAccounts\.length, open\]/)
})

test("UPI checkout can use active accounts without a QR code", () => {
  const posPage = readFileSync(
    new URL("../app/(app)/offlinesale/page.tsx", import.meta.url),
    "utf8",
  )
  const accountPicker = posPage.slice(
    posPage.indexOf("function CreateOrderAccountButton"),
    posPage.indexOf("function PosPaymentSubmitButton"),
  )
  assert.doesNotMatch(accountPicker, /if \(!getBankAccountUpiId\(account\)\) return|unavailableForUpi/)
  assert.match(accountPicker, /disabled=\{creating\} onClick=\{\(\) => selectAccount\(account\)\}/)
  assert.match(accountPicker, /\{selectedUpiAccount && <div[^>]*>\s*\{selectedUpiId && <UpiPaymentQr[^>]*>\}\s*<Field label="UPI Transaction ID \*">/)
  assert.match(accountPicker, /if \(!shouldShowUpiPaymentQr\(reference\)\) \{[\s\S]*?onSelect\(account\.id\)/)
  assert.doesNotMatch(posPage, /disabled=\{method === "UPI" && !upiId\}/)
})

test("split payment fields use aligned visible amount labels", () => {
  const posPage = readFileSync(
    new URL("../app/(app)/offlinesale/page.tsx", import.meta.url),
    "utf8",
  )
  const splitPaymentDialog = posPage.slice(
    posPage.indexOf("function SplitPaymentDialog"),
    posPage.indexOf("function SalesRepresentativeSelect"),
  )

  assert.match(splitPaymentDialog, /grid grid-cols-1 items-start/)
  assert.match(splitPaymentDialog, /<Label htmlFor=\{`split-\$\{method\}-amount`\}[^>]*>Amount<\/Label>/)
  assert.match(splitPaymentDialog, /flex items-center gap-3 sm:pt-8/)
  assert.match(splitPaymentDialog, /absolute left-3 top-1\/2[^>]*-translate-y-1\/2/)
})

test("payment method buttons stack each icon above its label", () => {
  const posPage = readFileSync(
    new URL("../app/(app)/offlinesale/page.tsx", import.meta.url),
    "utf8",
  )
  const paymentFields = posPage.slice(
    posPage.indexOf("function PaymentFields"),
    posPage.indexOf("function WalletFields"),
  )

  assert.equal(paymentFields.match(/className="flex h-auto flex-col items-center/g)?.length, 4)
  assert.doesNotMatch(paymentFields, /className="flex h-auto flex-row items-center/)
})

test("every POS payment section marks payment as required", () => {
  const posPage = readFileSync(
    new URL("../app/(app)/offlinesale/page.tsx", import.meta.url),
    "utf8",
  )

  assert.match(posPage, />Payment \*<\/h2>/)
  assert.doesNotMatch(posPage, />Payment<\/h2>/)
})

test("normal UPI payment keeps an accessible input without a visible transaction label", () => {
  const posPage = readFileSync(
    new URL("../app/(app)/offlinesale/page.tsx", import.meta.url),
    "utf8",
  )
  const paymentFields = posPage.slice(
    posPage.indexOf("function PaymentFields"),
    posPage.indexOf("function WalletFields"),
  )

  assert.match(paymentFields, /<Input aria-label="UPI Transaction ID"/)
  assert.doesNotMatch(paymentFields, /<Field label="UPI Transaction ID">/)
})

test("checkout footer combines total payable and shows wallet applied inline", () => {
  const posPage = readFileSync(
    new URL("../app/(app)/offlinesale/page.tsx", import.meta.url),
    "utf8",
  )
  const summaryFields = posPage.slice(
    posPage.indexOf("function SummaryFields"),
    posPage.indexOf("function PosCheckoutPanel"),
  )
  const walletFields = posPage.slice(
    posPage.indexOf("function WalletFields"),
    posPage.indexOf("function SplitPaymentDialog"),
  )
  const checkoutPanel = posPage.slice(
    posPage.indexOf("function PosBillingSummaryPanel"),
    posPage.indexOf("function CartExpiryTimer"),
  )

  assert.doesNotMatch(summaryFields, /availableWallet|walletApplied|walletBalanceDue|Edit wallet amount/)
  assert.match(summaryFields, /\{showTotal && <div className="flex justify-between border-t border-dashed border-slate-300 pt-3 text-sm font-medium"><span className="text-slate-600">Total<\/span><span className="tabular-nums text-slate-900">\{currency\.format\(total\)\}<\/span><\/div>\}/)
  assert.doesNotMatch(summaryFields, /rounded-lg bg-slate-100\/80/)
  assert.match(checkoutPanel, /const \[walletOpen, setWalletOpen\] = useState\(false\)/)
  assert.match(checkoutPanel, /const walletEnabled = props\.total > 0 && Boolean\(props\.paymentMethod \|\| props\.splitPayment\)/)
  assert.match(checkoutPanel, /<Popover open=\{walletOpen\} onOpenChange=\{setWalletOpen\}>/)
  assert.match(checkoutPanel, /onSubmit=\{\(\) => setWalletOpen\(false\)\}/)
  assert.match(walletFields, /<form onSubmit=\{\(event\) => \{ event\.preventDefault\(\); onSubmit\?\.\(\) \}\}/)
  assert.match(walletFields, /<CornerDownLeft[^>]*aria-hidden="true"/)
  assert.doesNotMatch(checkoutPanel, /Amount Payable/)
  assert.match(checkoutPanel, /max-h-\[calc\(100dvh-1rem\)\]/)
  assert.doesNotMatch(checkoutPanel, /Wallet deduction|Remaining payable|\+ Use Wallet Amount/)
  assert.match(checkoutPanel, /<SummaryFields[^>]*total=\{props\.total\} \/><\/div>\s*<Separator \/>\s*<div><h2[^>]*>Payment \*<\/h2>/)
  assert.match(checkoutPanel, /<p[^>]*>Total Payable<\/p><p[^>]*>[^]*\{currency\.format\(props\.total\)\}[^]*<\/p>/)
  assert.match(checkoutPanel, /walletApplied > 0 && "line-through text-slate-400"/)
  assert.match(checkoutPanel, /walletApplied > 0 && <span className="text-emerald-700">\{currency\.format\(balanceDue\)\}<\/span>/)
  assert.match(checkoutPanel, /rounded-full border border-emerald-200[^]*<Pencil[^>]*aria-hidden="true"[^]*>Wallet Used<\/span><span aria-hidden="true">·<\/span><span>\{currency\.format\(walletApplied\)\}<\/span>/)
  assert.doesNotMatch(checkoutPanel, />−\{currency\.format\(walletApplied\)\}<\/span>/)
  assert.doesNotMatch(checkoutPanel, />Wallet Applied</)
  assert.doesNotMatch(checkoutPanel, />Final Amount</)
  assert.match(checkoutPanel, /aria-label=\{`Edit wallet amount,/)
  assert.match(checkoutPanel, /aria-label=\{`Use wallet,/)
  assert.doesNotMatch(checkoutPanel, /onWalletAmount=\{props\.onWalletAmount\} \/><\/div>\s*<Separator \/>/)
})

test("gift wrap is a normal calculation row edited through an amount dialog", () => {
  const posPage = readFileSync(
    new URL("../app/(app)/offlinesale/page.tsx", import.meta.url),
    "utf8",
  )
  const summaryFields = posPage.slice(
    posPage.indexOf("function SummaryFields"),
    posPage.indexOf("function PosCheckoutPanel"),
  )

  assert.match(summaryFields, /aria-label="Edit Gift Wrap amount"/)
  assert.match(summaryFields, />Gift Wrap<Button/)
  assert.match(summaryFields, /<DialogTitle>Gift Wrap amount<\/DialogTitle>/)
  assert.match(summaryFields, /const \[giftWrapDraft, setGiftWrapDraft\] = useState\(""\)/)
  assert.match(summaryFields, /setGiftWrapDraft\(giftWrapAmount > 0 \? String\(giftWrapAmount\) : ""\)/)
  assert.match(summaryFields, /<form onSubmit=\{\(event\) => \{ event\.preventDefault\(\); saveGiftWrapAmount\(\) \}\}/)
  assert.match(summaryFields, /<Button type="submit"[^>]*>\{giftWrapApplying/)
  assert.doesNotMatch(summaryFields, />Gift wrap<Button/)
  assert.match(summaryFields, /currency\.format\(giftWrapAmount \|\| 0\)/)
  assert.match(summaryFields, /onApplyGiftWrap\?\.\(giftWrapDraftAmount\)/)
  assert.match(summaryFields, /onApplyGiftWrap\?\.\(0\)/)
  assert.match(summaryFields, />Remove<\/Button>/)
  assert.doesNotMatch(summaryFields, /Add the gift wrap charge for this sale/)
  assert.doesNotMatch(summaryFields, />Cancel<\/Button>/)
  assert.doesNotMatch(summaryFields, /<Gift className=/)
  assert.doesNotMatch(summaryFields, /checked=\{giftWrap\}/)
})

test("disabled discount controls do not add an empty gap above gift wrap", () => {
  const posPage = readFileSync(
    new URL("../app/(app)/offlinesale/page.tsx", import.meta.url),
    "utf8",
  )
  const summaryFields = posPage.slice(
    posPage.indexOf("function SummaryFields"),
    posPage.indexOf("function PosCheckoutPanel"),
  )

  assert.match(summaryFields, /\{isDiscountEnabled && <div className="space-y-2">/)
})

