export const API_BASE_URL = "/v1";

export const API_ROUTES = {
  auth: {
    base: "/v1/auth",
  },
  roles: {
    base: "/v1/roles",
  },
  users: {
    base: "/v1/users",
    customersExport: "/v1/users/customers/export",
  },
  admin: {
    needsActionCount: "/v1/admin/needs-action/count",
    abandonedCarts: "/v1/admin/abandoned-carts",
  },
  bankAccounts: {
    base: "/v1/admin/bank-account",
    transfer: "/v1/admin/bank-account/transfer",
    transactions: (id: string) => `/v1/admin/bank-account/${encodeURIComponent(id)}/transactions`,
    transactionsExport: (id: string) => `/v1/admin/bank-account/${encodeURIComponent(id)}/transactions/export`,
    transaction: (id: string, transactionId: string) => `/v1/admin/bank-account/${encodeURIComponent(id)}/transactions/${encodeURIComponent(transactionId)}`,
  },
  counterparties: {
    base: "/v1/admin/counterparties",
    byId: (id: string) => `/v1/admin/counterparties/${encodeURIComponent(id)}`,
    status: (id: string) => `/v1/admin/counterparties/${encodeURIComponent(id)}/status`,
  },
  transactionCategories: {
    base: "/v1/admin/transaction-categories",
    transactions: "/v1/admin/transaction-categories/transactions",
    transactionsExport: "/v1/admin/transaction-categories/transactions/export",
    byId: (id: string) => `/v1/admin/transaction-categories/${encodeURIComponent(id)}`,
  },
  categories: {
    base: "/v1/categories",
  },
  collections: {
    base: "/v1/collection",
  },
  products: {
    base: "/v1/products",
  },
  productImport: {
    base: "/v1/product-import",
    template: "/v1/product-import/template",
    init: "/v1/product-import/init",
    // The two row scoped paths carry the ids in the URL, so they are built
    // from the literal prefix plus the ids rather than stored as constants.
    rowPrefix: "/v1/product-import",
  },
  media: {
    base: "/v1/media",
  },
  cms: {
    base: "/v1/cms",
  },
  staticPages: {
    base: "/v1/static-page",
  },
  legalDocuments: {
    base: "/v1/admin/legal-documents",
    byId: (id: string) => `/v1/admin/legal-documents/${encodeURIComponent(id)}`,
    publicById: (id: string) => `/v1/public/legal-documents/${encodeURIComponent(id)}`,
  },
  headerNavigation: {
    base: "/v1/header-navigation",
  },
  blogs: {
    base: "/v1/blogs",
  },
  tags: {
    base: "/v1/tags",
  },
  barcodes: {
    base: "/v1/barcodes",
  },
  gst: {
    base: "/v1/gst",
  },
  serviceAreas: {
    base: "/v1/service-areas",
  },
  coupons: {
    base: "/v1/coupons",
  },
  addresses: {
    base: "/v1/addresses",
  },
  wallet: {
    base: "/v1/wallet",
  },
  dashboard: {
    base: "/v1/dashboard",
  },
  salesPerformance: {
    base: "/v1/sales-performance",
  },
  reports: {
    base: "/v1/reports",
  },
  leadRequests: {
    base: "/v1/leadRequests",
  },
  contactUs: {
    base: "/v1/contact-us",
  },
  notifyMe: {
    base: "/v1/notify-me",
  },
  inventory: {
    base: "/v1/inventory",
    // Single stock movement, e.g. /v1/inventory/transactions/{transactionId}.
    // Distinct from the per-variant list route, /v1/inventory/{inventoryId}/transaction.
    transactions: "/v1/inventory/transactions",
  },
  stockAudits: {
    base: "/v1/stock-audits",
  },
  stockAdjustments: {
    base: "/v1/stock-adjustments",
  },
  reviews: {
    base: "/v1/reviews",
  },
  referrals: {
    base: "/v1/referrals",
  },
  settings: {
    base: "/v1/settings",
  },
  appVersions: {
    base: "/v1/platform/app-version",
  },
  notifications: {
    base: "/v1/notifications",
    adminUnreadCount: "/v1/notifications/admin/unread-count",
    adminEvents: "/v1/notifications/admin/events",
    adminList: "/v1/notifications/admin/list",
    adminMarkRead: (notificationId: string) =>
      `/v1/notifications/admin/${encodeURIComponent(notificationId)}/read`,
    adminReadAll: "/v1/notifications/admin/read-all",
  },
  pos: {
    base: "/v1/pos",
    leadSourceHistory: (adminId: string) =>
      `/v1/pos/lead-source/history/${encodeURIComponent(adminId)}`,
    updateOrder: (orderId: string) =>
      `/v1/pos/order/${encodeURIComponent(orderId)}`,
    recordPayment: (orderId: string) =>
      `/v1/pos/order/${encodeURIComponent(orderId)}/recordPayment`,
  },
  leadSources: {
    base: "/v1/admin/lead-sources",
    summary: "/v1/admin/lead-sources/summary",
    summaryExport: "/v1/admin/lead-sources/summary/export",
    dropdown: (page = 1) => `/v1/admin/lead-sources?view=dropdown&page=${Math.max(1, Math.trunc(page) || 1)}&limit=100&sort=newest`,
    history: (id: string) => `/v1/admin/lead-sources/${encodeURIComponent(id)}/history`,
    status: (id: string) => `/v1/admin/lead-sources/${encodeURIComponent(id)}/status`,
    byId: (id: string) => `/v1/admin/lead-sources/${encodeURIComponent(id)}`,
  },
  orders: {
    base: "/v1/orders",
    markDelivered: (id: string) => `/v1/orders/admin/${encodeURIComponent(id)}/mark-delivered`,
    export: "/v1/orders/export",
    cancellationRequests: "/v1/orders/cancellation-requests",
    archive: "/v1/orders/archive",
    archivePasscode: "/v1/orders/archive/passcode",
    stats: "/v1/orders/stats",
  },
  shipping: {
    base: "/v1/shipping",
  },
  search: {
    base: "/v1/search",
  },
} as const;
