import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import test from "node:test"

import {
  buildExpenseHistoryQuery,
  buildTransactionCategoriesQuery,
  buildExpensePayload,
  formatExpenseAmountInput,
  formatExpenseMoney,
  getExpenseEditMode,
  isExpenseTransaction,
  isValidExpenseAmount,
} from "./expenses.ts"

test("expenses keep only category edits after 30 days when lifetime access applies", () => {
  const createdAt = "2026-01-01T00:00:00.000Z"
  const cutoff = Date.parse("2026-01-31T00:00:00.000Z")
  const expense = { createdAt, hasLifetimeCategoryEdit: true }
  assert.equal(getExpenseEditMode(expense, cutoff - 1), "full")
  assert.equal(getExpenseEditMode(expense, cutoff), "category")
  assert.equal(getExpenseEditMode(expense, Date.parse("2030-01-01T00:00:00.000Z")), "category")
  assert.equal(getExpenseEditMode({ createdAt }, cutoff), "locked")
  assert.equal(getExpenseEditMode(null, cutoff), "full")

  const page = readFileSync(new URL("../app/(app)/expenses/page.tsx", import.meta.url), "utf8")
  assert.match(page, /currentEditMode === "category"\s*\? \{ transactionCategoryId: formCategoryId \}/)
})

test("builds the documented transaction-category list query parameters", () => {
  assert.equal(
    buildTransactionCategoriesQuery({
      mode: "full",
      page: 1,
      limit: 10,
      sort: "newest",
      search: "  travel  ",
    }).toString(),
    "mode=full&page=1&limit=10&sort=newest&search=travel",
  )

  assert.equal(
    buildTransactionCategoriesQuery({ mode: "dropdown", page: 2, limit: 100, sort: "oldest" }).toString(),
    "mode=dropdown&page=2&limit=100&sort=oldest",
  )
})

test("normalizes bank transaction payloads with an optional receiver name", () => {
  assert.deepEqual(
    buildExpensePayload({
      categoryId: " category-id ",
      amount: " 1250.00 ",
      counterpartyName: " ABC Traders ",
      referenceNumber: " INV-1042 ",
      description: " Packaging material ",
    }),
    {
      direction: "DEBIT",
      amount: "1250.00",
      counterpartyName: "ABC Traders",
      transactionCategoryId: "category-id",
      referenceNumber: "INV-1042",
      description: "Packaging material",
    },
  )

  assert.deepEqual(
    buildExpensePayload({
      categoryId: " ",
      amount: "25",
      counterpartyName: " Local courier ",
      referenceNumber: " ",
      description: " ",
    }),
    {
      direction: "DEBIT",
      amount: "25",
      counterpartyName: "Local courier",
    },
  )

  assert.deepEqual(
    buildExpensePayload({
      categoryId: "",
      amount: "500",
      counterpartyName: "",
      referenceNumber: "",
      description: "",
    }),
    { direction: "DEBIT", amount: "500" },
  )
})

test("leaves an unchanged receiver untouched and supports replacing or clearing it", () => {
  const form = { categoryId: "", amount: "500", counterpartyName: " ABC Traders ", referenceNumber: "", description: "" }
  const base = { direction: "DEBIT", amount: "500" }
  assert.deepEqual(buildExpensePayload(form, { counterpartyName: "ABC Traders" }), base)
  assert.deepEqual(buildExpensePayload(form, { counterpartyName: "Other receiver" }), { ...base, counterpartyName: "ABC Traders" })
  assert.deepEqual(buildExpensePayload({ ...form, counterpartyName: "" }, { counterpartyId: "receiver-1" }), { ...base, counterpartyName: null })
  assert.deepEqual(buildExpensePayload({ ...form, counterpartyId: " receiver-1 " }), { ...base, counterpartyId: "receiver-1" })
  assert.deepEqual(buildExpensePayload(form, { counterpartyId: "receiver-1", counterpartyName: "ABC Traders" }), { ...base, counterpartyName: "ABC Traders" })
})

test("validates positive two-decimal expense amounts and formats INR", () => {
  assert.equal(formatExpenseAmountInput("1250"), "1250.00")
  assert.equal(formatExpenseAmountInput("1250.5"), "1250.5")
  assert.equal(formatExpenseAmountInput("1250.50"), "1250.50")
  assert.equal(formatExpenseAmountInput(""), "")
  assert.equal(isValidExpenseAmount("0"), false)
  assert.equal(isValidExpenseAmount("0.01"), true)
  assert.equal(isValidExpenseAmount("1250.00"), true)
  assert.equal(isValidExpenseAmount("12.345"), false)
  assert.equal(isValidExpenseAmount("-1"), false)
  assert.equal(formatExpenseMoney("125000.50"), "₹1,25,000.50")
  assert.equal(formatExpenseMoney("bad"), "—")
})

test("keeps only standalone manual debits out of mixed bank entries", () => {
  const manualDebit = { direction: "DEBIT", type: "WITHDRAWAL", transferId: null, orderId: null, paymentId: null, reversalOfTransactionId: null }
  assert.equal(isExpenseTransaction(manualDebit), true)
  assert.equal(isExpenseTransaction({ ...manualDebit, direction: "CREDIT" }), false)
  assert.equal(isExpenseTransaction({ direction: "DEBIT" }), false)

  for (const type of ["TRANSFER_OUT", "TRANSFER_IN", "POS_PAYMENT", "OPENING_BALANCE", "ADJUSTMENT", "REVERSAL"]) {
    assert.equal(isExpenseTransaction({ ...manualDebit, type }), false, type)
  }
  for (const key of ["transferId", "orderId", "paymentId", "reversalOfTransactionId"]) {
    assert.equal(isExpenseTransaction({ ...manualDebit, [key]: "linked-record" }), false, key)
  }
})

test("builds paged expense history queries and omits unset filters", () => {
  assert.equal(buildExpenseHistoryQuery({ page: 1, limit: 20 }).toString(), "page=1&limit=20")
  assert.deepEqual(Object.fromEntries(buildExpenseHistoryQuery({
    page: 2,
    limit: 50,
    transactionCategoryId: "category-id",
    bankAccountId: "bank-id",
    keyword: "hello",
    startDate: "2026-11-01",
    endDate: "2026-11-30",
  })), {
    page: "2",
    limit: "50",
    transactionCategoryId: "category-id",
    bankAccountId: "bank-id",
    keyword: "hello",
    startDate: "2026-11-01",
    endDate: "2026-11-30",
  })
})

test("expense history displays the API transaction initiator", () => {
  const page = readFileSync(new URL("../app/(app)/expenses/page.tsx", import.meta.url), "utf8")

  assert.match(page, /createdBy\?: \{ id: string; name: string \} \| null/)
  assert.match(page, /<TableHead className="text-center">Initiated By<\/TableHead>/)
  assert.match(page, /<TableHead className="text-left">Record Code<\/TableHead>/)
  assert.match(page, /transaction\.recordCode \|\| "—"/)
  assert.match(page, /getBankAccountInitiatorName\(transaction\.createdBy\)/)
  assert.match(page, /<TableHead className="text-center">Category<\/TableHead>/)
  assert.match(page, /colSpan=\{canUpdate \|\| canDelete \? 9 : 8\}/)
})

test("expenses expose two child pages, routes, permissions, and atomic create wiring", () => {
  const navigation = readFileSync(new URL("./navigation.ts", import.meta.url), "utf8")
  const routes = readFileSync(new URL("./api-routes.ts", import.meta.url), "utf8")
  const pagePath = new URL("../app/(app)/expenses/page.tsx", import.meta.url)
  const categoriesPath = new URL("../app/(app)/expenses/categories/page.tsx", import.meta.url)

  assert.equal(existsSync(pagePath), true)
  assert.equal(existsSync(categoriesPath), true)
  assert.match(
    navigation,
    /title: "Expenses"[\s\S]*accessElement: "Expenses"[\s\S]*title: "Expenses"[\s\S]*url: "\/expenses"[\s\S]*title: "Expense Categories"[\s\S]*url: "\/expenses\/categories"/,
  )
  const roles = readFileSync(new URL("../app/(app)/roles-permissions/page.tsx", import.meta.url), "utf8")
  assert.match(roles, /const modules = \[[\s\S]*?"Expenses"/)
  assert.match(navigation, /accessElements: \["expense-read", "Expenses"\]/)
  assert.match(navigation, /accessElements: \["expense-category-read", "Expenses"\]/)
  assert.doesNotMatch(routes, /base: "\/v1\/admin\/expenses"/)
  assert.match(routes, /counterparties:\s*\{[\s\S]*base: "\/v1\/admin\/counterparties"/)
  assert.match(routes, /transactionCategories:\s*\{[\s\S]*base: "\/v1\/admin\/transaction-categories"[\s\S]*byId:/)
  assert.match(routes, /transactions: "\/v1\/admin\/transaction-categories\/transactions"/)
  assert.doesNotMatch(routes, /\/v1\/admin\/expense-categories/)

  const page = readFileSync(pagePath, "utf8")
  assert.match(page, /<Button onClick=\{openCreate\}>[\s\S]*Add Expense<\/Button>/)
  assert.match(page, /transactionsExport\}\?\$\{query\.toString\(\)\}/)
  assert.match(page, /application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet/)
  assert.match(page, /Idempotency-Key/)
  assert.match(page, /fetchEveryPage<BankAccountOption>[\s\S]*?mode: "DROPDOWN", page: String\(page\), limit: "100", sort: "newest"[\s\S]*?API_ROUTES\.bankAccounts\.base/)
  assert.match(page, /fetchEveryPage<TransactionCategory>[\s\S]*mode: "dropdown"[\s\S]*API_ROUTES\.transactionCategories\.base/)
  assert.match(page, /hasNextPage = Boolean\(data\.pagination\?\.hasNextPage\)[\s\S]*page \+= 1/)
  assert.match(page, /fetchEveryPage<Counterparty>[\s\S]*?mode: "DROPDOWN"[\s\S]*?API_ROUTES\.counterparties\.base/)
  assert.match(page, /API_ROUTES\.transactionCategories\.base/)
  assert.doesNotMatch(page, /<Label>Direction \*<\/Label>/)
  assert.doesNotMatch(page, /<SelectItem value="CREDIT">Credit<\/SelectItem>/)
  assert.match(page, /<Label htmlFor="expense-receiver">Receiver<\/Label>[\s\S]*?<SelectTrigger id="expense-receiver">/)
  assert.match(page, /<Dialog open=\{createOpen\}[^>]*[\s\S]*?<DialogContent[^]*?onPointerDownOutside=\{\(event\) => event\.preventDefault\(\)\}/)
  assert.match(page, /<SelectItem value=\{CUSTOM_RECEIVER\}>Custom<\/SelectItem>/)
  assert.doesNotMatch(page, /sm:col-span-2"><Label>Category<\/Label>/)
  assert.match(page, /<Label>Category<\/Label>/)
  assert.doesNotMatch(page, /Category \(optional\)/)
  assert.match(page, /counterpartyName/)
  assert.match(page, /API_ROUTES\.bankAccounts\.transactions\(form\.bankAccountId\)/)
  assert.match(page, /bankAccounts\.transaction\(form\.bankAccountId, editingTransaction\.id\)\}\/update`[\s\S]*?method: "POST"/)
  assert.match(page, /bankAccounts\.transaction\(deleteTarget\.bankAccountId, deleteTarget\.id\), \{ method: "DELETE" \}/)
  assert.match(page, /await loadTransactions\(true\)/)
  assert.match(page, /const ALL_BANKS = "ALL_BANKS"/)
  assert.match(page, /useState\(ALL_BANKS\)/)
  assert.match(page, /<SelectItem value=\{ALL_BANKS\}>All banks<\/SelectItem>/)
  assert.match(page, /bankAccountId: historyAccountId === ALL_BANKS \? "" : historyAccountId/)
  assert.match(page, /getBankAccountDateRange\("LAST_7_DAYS"\)/)
  assert.match(page, /buildExpenseHistoryQuery\(\{[\s\S]*?limit: pageSize,[\s\S]*?bankAccountId: historyAccountId === ALL_BANKS \? undefined : historyAccountId,[\s\S]*?transactionCategoryId: historyCategoryId === ALL_CATEGORIES \? undefined : historyCategoryId,[\s\S]*?startDate: fromDate,\s*endDate: toDate/)
  assert.match(page, /searchParams\.get\("transactionCategoryId"\)/)
  assert.match(page, /setHistoryCategoryId\] = useState\(initialCategoryId\)/)
  assert.match(page, /apiFetchDeduped\(\S*\$\{API_ROUTES\.transactionCategories\.transactions\}\?\$\{query\}/)
  assert.doesNotMatch(page, /bankAccounts\.transactions\(account\.id\)/)
  assert.match(page, /<SelectItem value="CUSTOM_RANGE">Custom Range<\/SelectItem>/)
  assert.match(page, /<SelectItem value="ALL_TIME">All Time<\/SelectItem>/)
  assert.match(page, /value === "ALL_TIME" \? \{ fromDate: "", toDate: "" \} : getBankAccountDateRange\(value\)/)
  assert.match(page, /Expenses from date/)
  assert.match(page, /Expenses to date/)
  assert.match(page, /\.filter\(isExpenseTransaction\)/)
  assert.match(page, /<TableHead className="text-left">Date<\/TableHead>/)
  assert.match(page, /<TableHead className="text-center">Description<\/TableHead>/)
  assert.match(page, /<TableHead className="text-center">Receiver<\/TableHead>/)
  assert.match(page, /const amountAlignment = canUpdate \|\| canDelete \? "text-center" : "text-right"/)
  assert.match(page, /<TableHead className="text-right">Actions<\/TableHead>/)
  assert.doesNotMatch(page, /<TableHead>Counterparty<\/TableHead>/)
  assert.doesNotMatch(page, /<TableHead>Reference<\/TableHead>/)
  assert.doesNotMatch(page, /<TableHead>Direction<\/TableHead>/)
  assert.match(page, /Page \{page\} of \{totalPages\}/)
  assert.match(page, /data\.pagination\?\.totalPages/)
  assert.match(page, /summary\?\.filteredTotalExpenseAmount/)
  assert.match(page, /formatExpenseMoney\(filteredTotalExpenseAmount\)/)
  assert.match(page, /refreshSummary && page > 1 \? fetchExpenseHistory\(firstPageQuery\)/)
  assert.doesNotMatch(page, /API_ROUTES\.expenses/)
  assert.doesNotMatch(page, /Reverse expense|reverseTarget/)
  assert.doesNotMatch(page, /expenseDate/)
  assert.match(page, /expense-create/)

  const categories = readFileSync(categoriesPath, "utf8")
  assert.match(categories, /href=\{\{ pathname: "\/expenses", query: \{ transactionCategoryId: category\.id \} \}\}[\s\S]*?\{category\.name\}\s*<\/Link>/)
  assert.match(categories, /Create Category/)
  assert.match(categories, /API_ROUTES\.transactionCategories\.byId/)
  assert.match(categories, /API_ROUTES\.transactionCategories\.base/)
  assert.match(categories, /const rows = Array\.isArray\(query\.data\?\.data\) \? query\.data\.data : \[\]\r?\n/)
  assert.doesNotMatch(categories, /category\.type/)
  assert.match(categories, /mode: "full", page: 1, limit, sort, search: appliedKeyword/)
  assert.match(categories, /totalQuery\.data\?\.totalExpenseAmount/)
  assert.match(categories, /formatExpenseMoney\(totalExpenseAmount\)/)
  assert.doesNotMatch(categories, /name: normalizedName, type:\s*"EXPENSE"/)
  assert.match(categories, /body:\s*JSON\.stringify\(\{ isActive \}\)/)
  assert.doesNotMatch(categories, /API_ROUTES\.counterparties/)
  assert.match(categories, /method:\s*"DELETE"/)
  assert.match(categories, /expense-category-create/)
  assert.match(categories, /expense-category-update/)
  assert.match(categories, /expense-category-delete/)
})
