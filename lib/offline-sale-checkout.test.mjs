import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const offlineSalePage = readFileSync(
  new URL("../app/(app)/offlinesale/page.tsx", import.meta.url),
  "utf8",
)

test("offline sales start without a selected payment method", () => {
  assert.match(
    offlineSalePage,
    /useState<PaymentSelection>\(""\)/,
  )
  assert.match(offlineSalePage, /setPaymentMethod\(""\)/)
})

test("only the customer name is required in customer information", () => {
  assert.match(offlineSalePage, />Mobile Number<\/Label>/)
  assert.doesNotMatch(offlineSalePage, />Mobile Number \*<\/Label>/)
  assert.match(offlineSalePage, />Customer Name \*<\/Label>/)
  assert.doesNotMatch(
    offlineSalePage,
    /customerMobile\.replace\(\/\\D\/g, ""\)\.length >= 10/,
  )
})

test("unselected payment uses the choose-account CTA and omits payment details", () => {
  const accountButtonStart = offlineSalePage.indexOf("function CreateOrderAccountButton")
  const accountButtonEnd = offlineSalePage.indexOf("function PosBillingSummaryPanel", accountButtonStart)
  const accountButtonSource = offlineSalePage.slice(accountButtonStart, accountButtonEnd)

  assert.match(
    accountButtonSource,
    /Choose Account<\/Button>/,
  )
  assert.doesNotMatch(accountButtonSource, /> Create Order<\/Button>/)
  assert.match(
    offlineSalePage,
    /walletCoversTotal \|\| !paymentMethod\s*\? \{\}/,
  )
})

test("create order opens an account picker above the CTA and submits the selected account", () => {
  assert.match(offlineSalePage, /const \[accountPickerOpen, setAccountPickerOpen\] = useState\(false\)/)
  assert.match(offlineSalePage, /mode:\s*"DROPDOWN"/)
  assert.match(offlineSalePage, /status:\s*"ACTIVE"/)
  assert.match(offlineSalePage, /<PopoverContent[^>]+side="top"/)
  assert.match(offlineSalePage, /Choose account/)
  assert.match(offlineSalePage, /onSelect\(account\.id\)/)
  assert.match(offlineSalePage, /onCreateOrder=\{completeSale\}/)
  assert.match(offlineSalePage, /bankAccountId: bankAccountId && !splitPayment \? bankAccountId : undefined/)
})

test("Choose Account sends the trimmed search keyword to the active account dropdown", () => {
  const picker = offlineSalePage.slice(
    offlineSalePage.indexOf("function CreateOrderAccountButton"),
    offlineSalePage.indexOf("function PosPaymentSubmitButton"),
  )
  assert.match(picker, /aria-label="Search accounts"/)
  assert.match(picker, /const accountSearch = accountKeyword\.trim\(\)/)
  assert.match(offlineSalePage, /mode: "DROPDOWN",\s*status: "ACTIVE"/)
  assert.match(picker, /fetchPaymentAccounts\(accountSearch\)/)
  assert.match(offlineSalePage, /if \(search\) query\.set\("keyword", search\)/)
  assert.match(picker, /\[accountPickerOpen, accountSearch\]/)
})

test("both split collection pickers use server search and retain selected account details", () => {
  const picker = offlineSalePage.slice(
    offlineSalePage.indexOf("function SplitAccountPicker"),
    offlineSalePage.indexOf("function SalesRepresentativeSelect"),
  )
  assert.match(picker, /fetchPaymentAccounts\(search\)/)
  assert.match(picker, /<Command shouldFilter=\{false\}>/)
  assert.match(picker, /method !== "CASH" && methodAmount > 0[\s\S]*?<SplitAccountPicker/)
  assert.match(picker, /const selectedUpiAccount = getSelectedAccount\("UPI"\)/)
  assert.match(picker, /setSelectedAccountDetails\(\(current\) => \(\{ \.\.\.current, \[method\]: account \}\)\)/)
})

test("UPI and Card require choosing an account while Cash routes directly to Cash in Hand", () => {
  const panelStart = offlineSalePage.indexOf("function PosBillingSummaryPanel")
  const panelEnd = offlineSalePage.indexOf("function CartExpiryTimer", panelStart)
  const panelSource = offlineSalePage.slice(panelStart, panelEnd)

  assert.ok(panelStart >= 0 && panelEnd > panelStart)
  assert.match(offlineSalePage, /paymentMethod === "CASH"[\s\S]*<CashPaymentSubmitButton/)
  assert.match(offlineSalePage, /findCashInHandAccountId\(Array\.isArray\(data\?\.data\) \? data\.data : \[\]\)/)
  assert.match(offlineSalePage, /onClick=\{\(\) => onComplete\(cashAccountId\)\}/)
})

test("cash lookup requests full accounts so account numbers are available", () => {
  const cashButtonStart = offlineSalePage.indexOf("function CashPaymentSubmitButton")
  const cashButtonEnd = offlineSalePage.indexOf("function PosBillingSummaryPanel", cashButtonStart)
  const cashButtonSource = offlineSalePage.slice(cashButtonStart, cashButtonEnd)

  assert.ok(cashButtonStart >= 0 && cashButtonEnd > cashButtonStart)
  assert.match(cashButtonSource, /mode: "FULL"/)
  assert.match(cashButtonSource, /status: "ACTIVE"/)
})

test("wallet stays disabled until an offline-sale payment method is selected", () => {
  assert.match(
    offlineSalePage,
    /const walletEnabled = props\.total > 0 && Boolean\(props\.paymentMethod \|\| props\.splitPayment\)/,
  )
  assert.match(offlineSalePage, /disabled=\{!walletEnabled\}/)
  assert.match(
    offlineSalePage,
    /<WalletFields[^>]+disabled=\{!walletEnabled\}/,
  )
})

test("session cart projection preserves the backend grand total", () => {
  const projectionStart = offlineSalePage.indexOf("const projectCartForSession")
  const projectionEnd = offlineSalePage.indexOf("const applyPosCart", projectionStart)
  const projectionSource = offlineSalePage.slice(projectionStart, projectionEnd)

  assert.ok(projectionStart >= 0 && projectionEnd > projectionStart)
  assert.match(projectionSource, /grandTotal:\s*serverCart\.grandTotal/)
  assert.doesNotMatch(projectionSource, /grandTotal:\s*subtotal/)
})

test("a browser cache failure does not turn a completed backend sale into a failed sale", () => {
  assert.match(offlineSalePage, /const cacheSaved = persistOrder\(order\)/)
  assert.match(
    offlineSalePage,
    /cacheSaved\s*\?\s*`\$\{order\.invoiceNumber\} was generated successfully\.`\s*:\s*`\$\{order\.invoiceNumber\} was generated successfully\. Browser cache could not be updated\.`/,
  )
})
