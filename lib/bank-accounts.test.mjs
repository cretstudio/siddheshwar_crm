import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import test from "node:test"

import {
  buildBankAccountTransactionPayload,
  buildBankAccountTransactionsQuery,
  buildBankAccountsQuery,
  formatBankAccountMoney,
  getBankAccountDateRange,
  getBankAccountInitiatorName,
  isCashInHandAccount,
  isProtectedBankAccount,
  findCashInHandAccountId,
  isValidBankAccountAmount,
  maskBankAccountNumber,
  sortBankAccounts,
} from "./bank-accounts.ts"

test("formats the transaction initiator from the createdBy relation", () => {
  assert.equal(getBankAccountInitiatorName({ id: "employee-1", name: "  Rahul Sharma  " }), "Rahul Sharma")
  assert.equal(getBankAccountInitiatorName({ id: "employee-1", name: "   " }), "—")
  assert.equal(getBankAccountInitiatorName(null), "—")
})

test("builds account-book history queries with direction, dates, sort, and pagination", () => {
  const query = buildBankAccountTransactionsQuery({
    page: 3,
    limit: 20,
    sort: "oldest",
    type: "DEBIT",
    keyword: "  UTR-001  ",
    fromDate: "2026-11-01",
    toDate: "2026-11-30",
  })

  assert.equal(
    query.toString(),
    "page=3&limit=20&sort=oldest&type=DEBIT&keyword=UTR-001&fromDate=2026-11-01&toDate=2026-11-30",
  )
})

test("exposes the account-book Excel export endpoint", () => {
  const routes = readFileSync(new URL("./api-routes.ts", import.meta.url), "utf8")
  assert.match(routes, /transactionsExport: \(id: string\) => `\/v1\/admin\/bank-account\/\$\{encodeURIComponent\(id\)\}\/transactions\/export`/)
})

test("builds account-book preset ranges including Indian financial years", () => {
  const today = new Date(2026, 10, 16, 12)

  assert.deepEqual(getBankAccountDateRange("TODAY", today), { fromDate: "2026-11-16", toDate: "2026-11-16" })
  assert.deepEqual(getBankAccountDateRange("YESTERDAY", today), { fromDate: "2026-11-15", toDate: "2026-11-15" })
  assert.deepEqual(getBankAccountDateRange("LAST_7_DAYS", today), { fromDate: "2026-11-10", toDate: "2026-11-16" })
  assert.deepEqual(getBankAccountDateRange("LAST_30_DAYS", today), { fromDate: "2026-10-18", toDate: "2026-11-16" })
  assert.deepEqual(getBankAccountDateRange("THIS_MONTH", today), { fromDate: "2026-11-01", toDate: "2026-11-16" })
  assert.deepEqual(getBankAccountDateRange("LAST_MONTH", today), { fromDate: "2026-10-01", toDate: "2026-10-31" })
  assert.deepEqual(getBankAccountDateRange("THIS_MONTH_LAST_YEAR", today), { fromDate: "2025-11-01", toDate: "2025-11-30" })
  assert.deepEqual(getBankAccountDateRange("THIS_YEAR", today), { fromDate: "2026-01-01", toDate: "2026-11-16" })
  assert.deepEqual(getBankAccountDateRange("LAST_YEAR", today), { fromDate: "2025-01-01", toDate: "2025-12-31" })
  assert.deepEqual(getBankAccountDateRange("CURRENT_FINANCIAL_YEAR", today), { fromDate: "2026-04-01", toDate: "2026-11-16" })
  assert.deepEqual(getBankAccountDateRange("LAST_FINANCIAL_YEAR", today), { fromDate: "2025-04-01", toDate: "2026-03-31" })
  assert.deepEqual(getBankAccountDateRange("SINGLE_DATE", today), { fromDate: "2026-11-16", toDate: "2026-11-16" })
})

test("builds every supported manual transaction payload without blank optional fields", () => {
  assert.deepEqual(
    buildBankAccountTransactionPayload({
      direction: "CREDIT",
      amount: "5000.00",
      counterpartyName: " Retail customer ",
      referenceNumber: " DEP-001 ",
      description: " Cash deposit ",
    }),
    {
      direction: "CREDIT",
      amount: "5000.00",
      counterpartyName: "Retail customer",
      referenceNumber: "DEP-001",
      description: "Cash deposit",
    },
  )

  assert.deepEqual(
    buildBankAccountTransactionPayload({
      direction: "DEBIT",
      amount: "1250.00",
      counterpartyName: " ",
      referenceNumber: "",
      description: " ",
    }),
    { direction: "DEBIT", amount: "1250.00" },
  )
})

test("builds the documented full bank-account list query", () => {
  const query = buildBankAccountsQuery({
    page: 2,
    limit: 25,
    status: "INACTIVE",
    sort: "oldest",
  })

  assert.equal(
    query.toString(),
    "mode=FULL&status=INACTIVE&page=2&limit=25&sort=oldest",
  )
})

test("includes an encoded keyword in full account searches and skips blank keywords", () => {
  const filters = { page: 1, limit: 20, status: "ALL", sort: "newest" }
  const query = buildBankAccountsQuery({ ...filters, keyword: "  HDFC & Co  " })
  assert.equal(query.get("mode"), "FULL")
  assert.equal(query.get("keyword"), "HDFC & Co")
  assert.match(query.toString(), /keyword=HDFC\+%26\+Co/)
  assert.equal(buildBankAccountsQuery({ ...filters, keyword: "  " }).has("keyword"), false)
})

test("masks account numbers while preserving a useful suffix", () => {
  assert.equal(maskBankAccountNumber("50100123456789"), "•••• 6789")
  assert.equal(maskBankAccountNumber("1234"), "•••• 1234")
  assert.equal(maskBankAccountNumber(""), "Unavailable")
})

test("formats decimal-string balances as Indian rupees", () => {
  assert.equal(formatBankAccountMoney("25000.50"), "₹25,000.50")
  assert.equal(formatBankAccountMoney(0), "₹0.00")
  assert.equal(formatBankAccountMoney("invalid"), "Unavailable")
})

test("identifies Cash in Hand accounts without matching ordinary bank accounts", () => {
  assert.equal(isCashInHandAccount({ handlerName: " Cash in Hand ", bankName: null, ownerName: null }), true)
  assert.equal(isCashInHandAccount({ handlerName: null, bankName: "CASH IN HAND", ownerName: null }), true)
  assert.equal(isCashInHandAccount({ handlerName: null, bankName: null, ownerName: "cash in hand" }), true)
  assert.equal(isCashInHandAccount({ handlerName: "Petty Cash", bankName: "HDFC Bank", ownerName: "Siddheshwar Pearls" }), false)
})

test("finds the Cash in Hand account ID used for automatic cash ledger posting", () => {
  assert.equal(
    findCashInHandAccountId([
      { id: "bank-1", bankName: "HDFC Bank", name: "Current account" },
      { id: " cash-ledger ", bankName: "Cash in Hand", name: "Cash" },
    ]),
    "cash-ledger",
  )
  assert.equal(findCashInHandAccountId([{ id: "bank-1", bankName: "HDFC Bank" }]), "")
})

test("prefers the bank account whose account number ends in 0000 for cash", () => {
  assert.equal(
    findCashInHandAccountId([
      { id: "label-match", bankName: "Cash in Hand", accountNumber: "12345678" },
      { id: "cash-0000", bankName: "Cash account", accountNumber: "1234 0000" },
    ]),
    "cash-0000",
  )
})

test("accepts non-negative two-decimal opening amounts and positive transfers", () => {
  assert.equal(isValidBankAccountAmount("0", { allowZero: true }), true)
  assert.equal(isValidBankAccountAmount("1000.50", { allowZero: true }), true)
  assert.equal(isValidBankAccountAmount("0", { allowZero: false }), false)
  assert.equal(isValidBankAccountAmount("0.01", { allowZero: false }), true)
  assert.equal(isValidBankAccountAmount("12.345", { allowZero: true }), false)
  assert.equal(isValidBankAccountAmount("-1", { allowZero: true }), false)
})

test("page, API route, and navigation expose the bank-account management contract", () => {
  const routes = readFileSync(new URL("./api-routes.ts", import.meta.url), "utf8")
  const navigation = readFileSync(new URL("./navigation.ts", import.meta.url), "utf8")
  const page = readFileSync(new URL("../app/(app)/bank-accounts/page.tsx", import.meta.url), "utf8")

  assert.match(routes, /bankAccounts:\s*\{[\s\S]*base: "\/v1\/admin\/bank-account"/)
  assert.match(
    navigation,
    /title: "Bank Accounts"[\s\S]*url: "\/bank-accounts"[\s\S]*accessElements: \["bank-account-read", "Bank Accounts"\]/,
  )
  const roles = readFileSync(new URL("../app/(app)/roles-permissions/page.tsx", import.meta.url), "utf8")
  assert.match(roles, /const modules = \[[\s\S]*?"Bank Accounts"/)
  assert.match(page, /buildBankAccountsQuery/)
  assert.match(page, /maskBankAccountNumber\(account\.accountNumber\)/)
  assert.match(page, /bank-account-create/)
  assert.match(page, /accessibleElements\.has\("bank accounts"\)/)
  assert.match(page, /bank-account-update/)
  assert.doesNotMatch(page, /bank-account-delete|Delete account|method:\s*"DELETE"/i)
  assert.match(page, /bank-account-transfer/)
  assert.match(page, /Idempotency-Key/)
  assert.match(page, /mode:\s*"DROPDOWN"/)
  assert.match(page, /openingAmount/)
  assert.doesNotMatch(page, /openingAmount:\s*form\.openingAmount[\s\S]{0,250}method:\s*"PATCH"/)
})

test("bank accounts is a permission-gated top-level sidebar parent immediately after customers", () => {
  const navigation = readFileSync(new URL("./navigation.ts", import.meta.url), "utf8").replaceAll("\r\n", "\n")
  const customersGroupStart = navigation.indexOf('title: "Customers"')
  const bankAccountsGroupStart = navigation.indexOf('title: "Bank Accounts"')
  const administrationStart = navigation.indexOf('title: "Administration"')
  const administrationEnd = navigation.indexOf("  ],\n}", administrationStart)
  const customersGroupEnd = navigation.indexOf("\n    },\n    {", customersGroupStart)
  const nextGroupStart = customersGroupEnd + "\n    },\n    {".length
  const nextGroupTitle = navigation.indexOf("title:", nextGroupStart)

  assert.ok(customersGroupStart >= 0)
  assert.ok(bankAccountsGroupStart >= 0)
  assert.ok(administrationStart > bankAccountsGroupStart)
  assert.equal(nextGroupTitle, bankAccountsGroupStart)
  assert.match(
    navigation.slice(bankAccountsGroupStart, administrationStart),
    /title: "Bank Accounts"[\s\S]*accessElement: "Bank Accounts"[\s\S]*items: \[[\s\S]*title: "Bank Accounts"[\s\S]*url: "\/bank-accounts"[\s\S]*accessElements: \["bank-account-read", "Bank Accounts"\]/,
  )
  assert.doesNotMatch(
    navigation.slice(administrationStart, administrationEnd),
    /title: "Bank Accounts"|url: "\/bank-accounts"/,
  )
})

test("transfer funds is available globally and per account with row source preselection", () => {
  const page = readFileSync(new URL("../app/(app)/bank-accounts/page.tsx", import.meta.url), "utf8")

  assert.match(page, /const openTransfer = \(sourceAccount\?: BankAccount\)/)
  assert.match(page, /fromBankAccountId: sourceAccount\?\.id \|\| ""/)
  assert.match(page, /onClick=\{\(\) => openTransfer\(\)\}[\s\S]*Transfer funds/)
  assert.match(
    page,
    /<DropdownMenuContent\s+align="end"[^>]*>[\s\S]*openTransfer\(account\)[\s\S]*Transfer funds[\s\S]*<\/DropdownMenuContent>/,
  )
  assert.match(page, /const hasFundActions = canCreateTransactions \|\| canTransfer/)
  assert.match(page, /const hasAccountActions = hasBookAction \|\| hasFundActions \|\| canUpdate/)
  assert.match(page, /disabled=\{transferAccountsLoading \|\| transferSourceLocked\}/)
})

test("transfer selectors show account name with a muted bank and number suffix", () => {
  const listPage = readFileSync(new URL("../app/(app)/bank-accounts/page.tsx", import.meta.url), "utf8")
  const accountBookPage = readFileSync(new URL("../app/(app)/bank-accounts/[id]/account-book/page.tsx", import.meta.url), "utf8")
  const labelComponent = readFileSync(new URL("../components/bank-account-option-label.tsx", import.meta.url), "utf8")

  assert.match(labelComponent, /account\.name\?\.trim\(\) \|\| "Unnamed account"/)
  assert.match(labelComponent, /accountNumber\?\.slice\(-2\)/)
  assert.match(labelComponent, /text-xs text-muted-foreground/)
  assert.match(labelComponent, /\(\{bankDetail\}\)/)
  assert.match(listPage, /accountNumber\?: string \| null/)
  assert.match(accountBookPage, /accountNumber\?: string \| null/)
  assert.match(listPage, /<BankAccountOptionLabel account=\{account\} \/>/)
  assert.match(accountBookPage, /<BankAccountOptionLabel account=\{account\} \/>/)
  assert.doesNotMatch(listPage, /\[account\.bankName, account\.name\]/)
  assert.doesNotMatch(accountBookPage, /\[account\.bankName, account\.name\]/)
})

test("account actions are grouped as book, funds, and management", () => {
  const page = readFileSync(new URL("../app/(app)/bank-accounts/page.tsx", import.meta.url), "utf8")
  const menuStart = page.search(/<DropdownMenuContent\s+align="end"/)
  const menuEnd = page.indexOf("</DropdownMenuContent>", menuStart)
  const menu = page.slice(menuStart, menuEnd)

  assert.ok(menuStart >= 0 && menuEnd > menuStart)
  assert.match(
    menu,
    /Account book[\s\S]*DropdownMenuSeparator[\s\S]*Add Fund[\s\S]*Transfer funds[\s\S]*DropdownMenuSeparator[\s\S]*Edit account/,
  )
  assert.match(page, /hasBookAction && \(hasFundActions \|\| canUpdate\)/)
  assert.match(page, /hasFundActions && canUpdate/)
})

test("account table omits opening, credit, and debit columns while exposing a status toggle", () => {
  const page = readFileSync(new URL("../app/(app)/bank-accounts/page.tsx", import.meta.url), "utf8")
  const headerStart = page.indexOf("<TableHeader>")
  const headerEnd = page.indexOf("</TableHeader>", headerStart)
  const tableHeader = page.slice(headerStart, headerEnd)

  assert.ok(headerStart >= 0 && headerEnd > headerStart)
  assert.match(tableHeader, /<TableHead[^>]*>Name<\/TableHead>[\s\S]*<TableHead[^>]*>Account<\/TableHead>/)
  assert.match(tableHeader, />Current balance<\/TableHead>/)
  assert.match(tableHeader, />Status<\/TableHead>/)
  assert.doesNotMatch(tableHeader, />Opening<\/TableHead>|>Credits<\/TableHead>|>Debits<\/TableHead>/)

  assert.match(page, /import \{ Switch \} from "@\/components\/ui\/switch"/)
  assert.match(page, /const toggleAccountStatus = async \(account: BankAccount\)/)
  assert.match(page, /method: "PATCH"[\s\S]*body: JSON\.stringify\(\{ status: nextStatus \}\)/)
  assert.match(page, /checked=\{account\.status === "ACTIVE"\}/)
  assert.match(page, /onCheckedChange=\{\(\) => void toggleAccountStatus\(account\)\}/)
  assert.match(page, /aria-label=\{`Mark \$\{account\.bankName \|\| "bank account"\} as \$\{account\.status === "ACTIVE" \? "inactive" : "active"\}`\}/)
  assert.match(page, /disabled=\{!canUpdate \|\| isCashInHandAccount\(account\) \|\| statusUpdatingIds\.includes\(account\.id\)\}/)
  assert.match(page, /className=\{account\.status === "INACTIVE" \? "bg-muted\/50 text-muted-foreground" : undefined\}/)
})

test("account table shows name first and omits account holder", () => {
  const page = readFileSync(new URL("../app/(app)/bank-accounts/page.tsx", import.meta.url), "utf8")
  const tableStart = page.indexOf("<TableHeader>")
  const tableEnd = page.indexOf("</TableBody>", tableStart)
  const accountTable = page.slice(tableStart, tableEnd)

  assert.match(accountTable, /<TableHead[^>]*>Name<\/TableHead>[\s\S]*<TableHead[^>]*>Account<\/TableHead>/)
  assert.doesNotMatch(accountTable, /Owner \/ Handler/)
  assert.match(
    accountTable,
    /<TableCell>\s*<p[^>]*>\s*\{account\.handlerName \|\| "—"\}[\s\S]*?<\/p>\s*<\/TableCell>\s*<TableCell[^>]*>[\s\S]*?maskBankAccountNumber\(account\.accountNumber\)[\s\S]*?account\.bankName/,
  )
  assert.doesNotMatch(accountTable, /Account holder:|account\.ownerName/)
  assert.match(accountTable, /maskBankAccountNumber\(account\.accountNumber\)[\s\S]*?\{account\.upiId && \(\s*<p[^>]*>UPI ID: \{account\.upiId\}/)
  assert.match(page, /upiId: getBankAccountUpiId\(account\) \|\| null/)
})

test("account table replaces Cash in Hand bank details with a dash", () => {
  const page = readFileSync(new URL("../app/(app)/bank-accounts/page.tsx", import.meta.url), "utf8")

  assert.match(page, /account\.id === cashAccountId \|\| isCashInHandAccount\(account\) \? \([\s\S]*?<span className="text-muted-foreground">-<\/span>[\s\S]*?: \([\s\S]*?maskBankAccountNumber\(account\.accountNumber\)/)
})

test("sorts the full account list before pagination with Cash pinned first", () => {
  const page = readFileSync(new URL("../app/(app)/bank-accounts/page.tsx", import.meta.url), "utf8")
  const accounts = [
    { id: "new", createdAt: "2026-11-25T00:00:00Z" },
    { id: "old", createdAt: "2026-11-20T00:00:00Z" },
    { id: "cash", createdAt: "2026-11-23T00:00:00Z" },
  ]

  assert.deepEqual(sortBankAccounts(accounts, "newest", "cash").map(({ id }) => id), ["cash", "new", "old"])
  assert.deepEqual(sortBankAccounts(accounts, "oldest", "cash").map(({ id }) => id), ["cash", "old", "new"])
  assert.deepEqual(accounts.map(({ id }) => id), ["new", "old", "cash"])
  assert.match(page, /sortBankAccounts\(accounts, sort, cashAccountId\)/)
  assert.match(page, /const visibleAccounts = sortedAccounts\.slice\(pageStart, pageStart \+ pageSize\)/)
  assert.match(page, /visibleAccounts\.map\(\(account\) =>/)
  assert.match(page, /\{account\.handlerName \|\| "—"\}\s*\{account\.id === cashAccountId && \(\s*<>\s*<Pin\b/)
})

test("omits creator and updater columns from the bank account table", () => {
  const page = readFileSync(new URL("../app/(app)/bank-accounts/page.tsx", import.meta.url), "utf8")

  assert.doesNotMatch(page, /<TableHead[^>]*>Created By<\/TableHead>/)
  assert.doesNotMatch(page, /<TableHead[^>]*>Updated By<\/TableHead>/)
  assert.doesNotMatch(page, /account\.createdBy\?\.name\?\.trim\(\)/)
})

test("Cash in Hand cannot change status and protected accounts cannot be edited", () => {
  const page = readFileSync(new URL("../app/(app)/bank-accounts/page.tsx", import.meta.url), "utf8")

  assert.match(page, /if \(!canUpdate \|\| isCashInHandAccount\(account\) \|\| statusUpdatingIds\.includes\(account\.id\)\) return/)
  assert.match(page, /disabled=\{!canUpdate \|\| isCashInHandAccount\(account\) \|\| statusUpdatingIds\.includes\(account\.id\)\}/)
  assert.match(page, /onClick=\{\(\) => openEdit\(account\)\}\s*disabled=\{isProtectedBankAccount\(account\)\}/)
  assert.equal(isProtectedBankAccount({ accountNumber: "000" }), true)
  assert.equal(isProtectedBankAccount({ accountNumber: "0000" }), true)
  assert.equal(isProtectedBankAccount({ accountNumber: "1230000" }), false)
})

test("account table left-aligns names and accounts, centers balances and status, and right-aligns the last visible column", () => {
  const page = readFileSync(new URL("../app/(app)/bank-accounts/page.tsx", import.meta.url), "utf8")
  const tableStart = page.indexOf("<TableHeader>")
  const tableEnd = page.indexOf("</TableBody>", tableStart)
  const accountTable = page.slice(tableStart, tableEnd)

  assert.match(accountTable, /<TableHead className="min-w-40 text-left">Name<\/TableHead>/)
  assert.match(accountTable, /<TableHead className="min-w-64 text-left">Account<\/TableHead>/)
  assert.match(accountTable, /<TableHead className="min-w-40 text-center">Current balance<\/TableHead>/)
  assert.match(accountTable, /<TableHead className="min-w-44 text-center">Status<\/TableHead>/)
  assert.match(accountTable, /<TableCell className="whitespace-nowrap text-center font-semibold tabular-nums">\s*\{formatBankAccountMoney\(account\.currentBalance\)/)
  assert.match(accountTable, /<TableHead className="w-20 text-right">Actions<\/TableHead>/)
  assert.doesNotMatch(page, /createdByAlignment/)
})

test("account book is a full permission-gated page with history and popup fund actions", () => {
  const routes = readFileSync(new URL("./api-routes.ts", import.meta.url), "utf8")
  const listPage = readFileSync(new URL("../app/(app)/bank-accounts/page.tsx", import.meta.url), "utf8")
  const accountBookUrl = new URL("../app/(app)/bank-accounts/[id]/account-book/page.tsx", import.meta.url)

  assert.equal(existsSync(accountBookUrl), true, "the account book must have its own route")
  const page = readFileSync(accountBookUrl, "utf8")

  assert.match(routes, /transactions:\s*\(id: string\)/)
  assert.match(listPage, /bank-accounts\/\$\{encodeURIComponent\(account\.id\)\}\/account-book/)
  assert.doesNotMatch(listPage, /accountBookOpen|setAccountBookOpen/)
  assert.match(page, /Back to bank accounts/)
  assert.doesNotMatch(page, /<Landmark[^>]*>[\s\S]*Finance/)
  assert.match(page, /bank-account-transaction-read/)
  assert.match(page, /bank-account-transaction-create/)
  assert.match(page, /bank-account-transfer/)
  assert.match(page, /buildBankAccountTransactionsQuery/)
  assert.match(page, /Idempotency-Key/)
  assert.match(page, /buildBankAccountTransactionPayload/)
  assert.match(page, /onClick=\{openAddFund\}[\s\S]*Add Fund/)
  assert.match(page, /onClick=\{openTransfer\}[\s\S]*Transfer Fund/)
  assert.match(page, /<DialogTitle>Add fund<\/DialogTitle>/)
  assert.match(page, /direction:\s*"CREDIT"/)
  assert.match(page, /<DialogTitle>Transfer funds<\/DialogTitle>/)
  assert.match(page, /fromBankAccountId:\s*accountId/)
  assert.doesNotMatch(page, /<CardTitle>Record manual entry<\/CardTitle>/)
  assert.doesNotMatch(page, /transaction-direction|Record \{transactionForm\.direction/)
  assert.match(page, /Current balance/)
  assert.match(page, /Opening balance/)
  assert.match(page, /formatBankAccountMoney\(accountBookData\?\.account\?\.openingBalance\)/)
  assert.match(page, /grid gap-4 sm:grid-cols-2 lg:grid-cols-4/)
  assert.ok(page.indexOf("Current balance") < page.indexOf("Opening balance"))
  assert.match(page, /Total credits/)
  assert.match(page, /Total debits/)
  assert.match(page, /No transactions found/)
  assert.match(page, /createdBy\?: \{ id: string; name: string \} \| null/)
  assert.match(page, /<TableHead>Record Code<\/TableHead>/)
  assert.match(page, /transaction\.recordCode \|\| "—"/)
  assert.match(page, /<TableHead>Initiated By<\/TableHead>/)
  assert.match(page, /getBankAccountInitiatorName\(transaction\.createdBy\)/)
  assert.match(page, /<TableHead className="text-right">Credit<\/TableHead>/)
  assert.match(page, /<TableHead className="text-right">Debit<\/TableHead>/)
  assert.doesNotMatch(page, /<TableHead className="text-right">Amount<\/TableHead>/)
  assert.match(page, /transaction\.direction === "CREDIT"[\s\S]*formatBankAccountMoney\(transaction\.amount\)/)
  assert.match(page, /transaction\.direction === "DEBIT"[\s\S]*formatBankAccountMoney\(transaction\.amount\)/)
  assert.match(page, /const transactionColumnCount = showTransactionActions \? 9 : 8/)
  assert.match(page, /colSpan=\{transactionColumnCount\}/)
  assert.match(page, /transaction\.canDelete && \([\s\S]*?onClick=\{\(\) => setDeleteTarget\(transaction\)\}/)
  assert.match(page, /<AlertDialogTitle>Delete transaction\?<\/AlertDialogTitle>/)
  assert.match(page, /API_ROUTES\.bankAccounts\.transaction\(accountId, deleteTarget\.id\), \{ method: "DELETE" \}/)
  assert.doesNotMatch(page, /<TableFooter>/)
  assert.match(page, /<div className="my-4 overflow-x-auto">\s*<Table>/)
  assert.match(page, /formatBankAccountMoney\(accountBookData\?\.summary\?\.totalDebits \?\? "0"\)/)
  assert.match(page, /formatBankAccountMoney\(accountBookData\?\.summary\?\.totalCredits \?\? "0"\)/)
  assert.doesNotMatch(page, /calculateBankAccountCreditTotal|including opening balance/)
})

test("account book disables editing and deleting order-linked entries", () => {
  const page = readFileSync(new URL("../app/(app)/bank-accounts/[id]/account-book/page.tsx", import.meta.url), "utf8")
  assert.match(page, /Boolean\(transaction\.orderId \|\| transaction\.paymentId\)/)
  assert.match(page, /transaction\.type === "POS_PAYMENT" \|\|\s*transaction\.type === "RAZORPAY_PAYMENT"/)
  assert.match(page, /isOrderTransaction\(transaction\) \? \([\s\S]*?disabled aria-label="Edit transaction \(order-linked\)"[\s\S]*?disabled aria-label="Delete transaction \(order-linked\)"/)
  assert.match(page, /canDeleteTransactions \|\| accountBookData\?\.transactions\?\.some\(isOrderTransaction\)/)
  assert.match(page, /if \(!canDeleteTransactions \|\| !deleteTarget\?\.canDelete \|\| isOrderTransaction\(deleteTarget\) \|\| deleting\) return/)
})

test("account book offers preset, single-date, and custom-range filters", () => {
  const page = readFileSync(
    new URL("../app/(app)/bank-accounts/[id]/account-book/page.tsx", import.meta.url),
    "utf8",
  )

  assert.match(page, /aria-label="Filter transactions by date"/)
  for (const label of [
    "Today",
    "Yesterday",
    "Last 7 Days",
    "Last 30 Days",
    "This Month",
    "Last Month",
    "This month last year",
    "This Year",
    "Last Year",
    "Current financial year",
    "Last financial year",
    "Single Date",
    "Custom Range",
  ]) {
    assert.match(page, new RegExp(`>${label}<`))
  }
  assert.match(page, /datePreset === "SINGLE_DATE"[\s\S]*ariaLabel="Transaction date"/)
  assert.match(page, /datePreset === "CUSTOM_RANGE"[\s\S]*ariaLabel="Transactions from date"[\s\S]*ariaLabel="Transactions to date"/)
})

test("account-book date filters fill the desktop row in every mode", () => {
  const page = readFileSync(
    new URL("../app/(app)/bank-accounts/[id]/account-book/page.tsx", import.meta.url),
    "utf8",
  )

  assert.match(
    page,
    /const dateFilterGridColumns = datePreset === "SINGLE_DATE"\s*\? "xl:grid-cols-5"\s*:\s*datePreset === "CUSTOM_RANGE"\s*\? "xl:grid-cols-6"\s*:\s*"xl:grid-cols-4"/,
  )
  assert.match(page, /className=\{`grid gap-3 sm:grid-cols-2 \$\{dateFilterGridColumns\}`\}/)
  assert.doesNotMatch(page, /className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5"/)
})

test("Add Fund is available in each account action menu and opens a credit popup", () => {
  const listPage = readFileSync(new URL("../app/(app)/bank-accounts/page.tsx", import.meta.url), "utf8")
  const accountBookPage = readFileSync(new URL("../app/(app)/bank-accounts/[id]/account-book/page.tsx", import.meta.url), "utf8")

  assert.match(listPage, /const openAddFund = \(account: BankAccount\)/)
  assert.match(listPage, /canCreateTransactions[\s\S]*openAddFund\(account\)[\s\S]*Add Fund/)
  assert.match(listPage, /<DialogTitle>Add fund<\/DialogTitle>/)
  assert.match(listPage, /direction:\s*"CREDIT"/)
  assert.match(listPage, /headers:\s*\{ "Idempotency-Key": addFundKey \}/)
  assert.match(listPage, /buildBankAccountTransactionPayload/)
  assert.match(listPage, /<Label htmlFor="add-fund-counterparty">Payment source<\/Label>/)
  assert.match(accountBookPage, /<Label htmlFor="add-fund-counterparty">Payment source<\/Label>/)
  assert.doesNotMatch(listPage, /<Label htmlFor="add-fund-counterparty">Counterparty<\/Label>/)
  assert.doesNotMatch(accountBookPage, /<Label htmlFor="add-fund-counterparty">Counterparty<\/Label>/)
  assert.doesNotMatch(accountBookPage, /useSearchParams|addFundMode/)
})

test("account form presents people first, then bank details, balance, and note", () => {
  const page = readFileSync(new URL("../app/(app)/bank-accounts/page.tsx", import.meta.url), "utf8")
  const formStart = page.indexOf('<form onSubmit={saveAccount}')
  const formEnd = page.indexOf("</form>", formStart)
  const accountForm = page.slice(formStart, formEnd)

  const nameLabel = accountForm.indexOf('<Label htmlFor="handler-name">Name</Label>')
  const accountHolderLabel = accountForm.indexOf('<Label htmlFor="owner-name">Account holder</Label>')
  const bankNameLabel = accountForm.indexOf('<Label htmlFor="bank-name">Bank name</Label>')
  const accountNumberLabel = accountForm.indexOf('<Label htmlFor="account-number">Account number</Label>')
  const upiIdLabel = accountForm.indexOf('<Label htmlFor="upi-id">UPI ID</Label>')
  const openingBalanceLabel = accountForm.indexOf('<Label htmlFor="opening-amount">Opening balance</Label>')
  const noteLabel = accountForm.indexOf('<Label htmlFor="account-note">Note</Label>')

  assert.ok(formStart >= 0)
  assert.ok(nameLabel >= 0)
  assert.ok(nameLabel < accountHolderLabel)
  assert.ok(accountHolderLabel < bankNameLabel)
  assert.ok(bankNameLabel < accountNumberLabel)
  assert.ok(accountNumberLabel < upiIdLabel)
  assert.ok(upiIdLabel < openingBalanceLabel)
  assert.ok(openingBalanceLabel < noteLabel)
  assert.match(accountForm, /id="upi-id"[\s\S]*value=\{form\.upiId\}[\s\S]*placeholder="merchant@bank"/)
  assert.match(page, /upiId: string \| null/)
  assert.match(page, /upiId: optionalText\(form\.upiId\)/)
  assert.match(page, /if \(mutableValues\.upiId !== editingAccount\.upiId\) body\["upi_Id"\] = mutableValues\.upiId/)
  assert.doesNotMatch(page, /body\.upiId =/)
  assert.match(page, /const \{ upiId, \.\.\.createValues \} = mutableValues/)
  assert.match(page, /body = \{ \.\.\.createValues, "upi_Id": upiId, openingAmount: form\.openingAmount\.trim\(\) \}/)
  assert.doesNotMatch(page, /body = \{ \.\.\.mutableValues, openingAmount:/)
  assert.match(page, /const emptyAccountForm: AccountForm = \{[\s\S]*?openingAmount: "0"/)
  assert.doesNotMatch(accountForm, /Stored as text so leading zeroes are preserved\./)
  assert.doesNotMatch(accountForm, /Use a non-negative amount with up to two decimal places\./)
  assert.match(accountForm, /id="account-note"[\s\S]*value=\{form\.note\}[\s\S]*placeholder="Optional note"/)
})
