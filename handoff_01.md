# Handoff 01 - Laxminarayan_FE_2

Date: 19 June 2026

## Revision Note - 20 June 2026

This document remains the historical record for the first implementation phase. It was re-audited against the current workspace on 20 June 2026.

For the complete current route inventory, API integration coverage, removals, and post-phase changes, use `handoff-03.md` and `/dashboard/apis` as the authoritative current-state references.

Important changes since this handoff was originally written:

- Employees are now the single staff master and include employee code, department, role, phone, and status.
- Sales representatives are not managed through a separate master page.
- POS Billing requires a Sales Representative selected from active Sales employees.
- Sales Performance and V1 Sales, Inventory, and Customer Reports were added.
- Reports navigation now uses `/dashboard/reports`, `/dashboard/reports/inventory`, and `/dashboard/reports/customers`.
- SMS Logs was removed, while SMS sending and `/dashboard/sms/settings` remain.
- The API Registry was rewritten to distinguish mocked endpoints, frontend-only contracts, and page integration status.
- Several routes described below still use local/mock data and are not backend-integrated; see `handoff-03.md` for exact coverage.

## Project Summary

`Laxminarayan_FE_2` is the frontend admin dashboard project for LN & Co. The work completed today focused on turning the dashboard into a more complete commerce-admin system with production-style workflows for catalogue, inventory, customers, referrals, wallet, reviews, blogs, and admin authentication.

The main direction was to move away from generic CRUD screens and toward operational admin layouts similar to Shopify, Saleor, Amazon Seller, and Trustpilot.

## Work Completed Today

### Branding

- Replaced `Nano POS`, `NanoPOS`, and related references with `LN & Co.`
- Updated visible admin branding and sample email/domain references to `lnco.test` where applicable.

### Admin Authentication

- Added OTP-only admin authentication flow.
- Created:
  - `/admin/login`
  - `/admin/verify-otp`
  - `/admin/access-denied`
  - `/admin/dashboard`
- Login is now mobile-number based only.
- Removed email/password style login affordances from the admin OTP flow.
- Removed example number from the login input placeholder.
- Added loading, validation, resend countdown, error, and success states.

### Error Pages

- Added reusable error-page component.
- Created:
  - `app/not-found.tsx`
  - `/bad-request`
  - `/400`
- Added page-not-found and bad-request experiences aligned with the dashboard style.

### Product Management

- Updated `/dashboard/products` table.
- Added product image column before product details.
- Added row selection checkboxes and bulk action button.
- Added bulk action menu:
  - Activate
  - Deactivate
  - Delete
- Added CSV import popup with upload button and download-template hyperlink.
- Redesigned action column to use view icon plus three-dot menu.
- Moved Edit, Duplicate, Status, Delete into the three-dot menu.
- Centered eye and three-dot action icons.
- Removed brand column.
- Removed reset filters and more filters.
- Added Status and Stocks dropdown filters.
- Redesigned status column.
- Removed stock badge by default; only low/no-stock states receive background and border treatment.
- Applied Indian currency formatting.
- Fixed Stock table title alignment.

### Add Product Page

- Removed popup-based Add Product flow.
- Created a dedicated Add Product page.
- Refactored to a Shopify-style 70/30 admin layout.
- Left column sections:
  - Basic Information
  - Media
  - Pricing
  - Inventory
  - Variants
  - SEO accordion
- Right sticky sidebar:
  - Product Status
  - Product Organization
  - Sales Channels
  - Stock Summary
  - Product Preview
- Moved Category and Status out of Basic Information.
- Added drag-and-drop image uploader.
- Added image preview controls:
  - Set Primary Image
  - Remove Image
  - Reorder Images
- Added SKU auto-generate and Barcode generate buttons with improved CTA visibility.
- Removed Track Quantity.
- Added inventory status preview:
  - In Stock
  - Low Stock
  - Out of Stock
- Replaced Visibility card with Sales Channels.
- Added variants workflow:
  - Enable Variants
  - Option Name
  - Option Values
  - Generate Variants
  - Variant table
- Added SEO fields:
  - Meta Title
  - Meta Description
  - URL Slug
  - Search Preview
- Added validation, unsaved-changes warning, success toast, desktop sticky sidebar, mobile single-column layout, and mobile sticky action bar.

### Edit/View Product

- Changed edit product popup into a dedicated page.
- Ensured edit product covers the same detail surface as Add Product.
- Updated View Product popup/drawer so it covers the information filled on the Add Product detail page.

### Review Management

- Built `/dashboard/reviews`.
- Added review moderation workflow with:
  - KPI cards
  - Search
  - Status filter
  - Rating filter
  - Product searchable dropdown
  - Export Reviews
  - Review table
  - Bulk approve/reject
  - Review detail drawer/modal
  - Image gallery and preview support
  - Confirmation modal
  - Toast states
  - Responsive layout
- Removed date range filter and replaced it with product dropdown search.

### Blog Management

- Built V1 Blog Management module.
- Created list/add/edit/view blog routes.
- Blog list includes:
  - Stats cards
  - Search
  - Status filter
  - Table with cover image, title, date, status, and actions
- Add/Edit Blog includes:
  - Basic Information
  - Rich text editor
  - Cover image preview
  - Related products multi-select
  - Publishing fields
- View Blog displays:
  - Cover image
  - Title
  - Publish date
  - Status
  - Short description
  - Full content
  - Related products
- Refined action column to show only View inline and move remaining actions into three-dot menu.

### Inventory Management

- Refactored Inventory Management page.
- Header actions:
  - Stock Report
  - Stock Adjustment
- KPI cards:
  - Total Inventory Value
  - Products In Stock
  - Low Stock Products
  - Out of Stock Products
- Removed Stock Movements KPI card.
- Removed Inventory Alert Banner and later removed the attention-needed alert block entirely.
- Removed Inventory Health Summary strip.
- Removed Minimum Stock column.
- Added filters:
  - Search Products
  - Category Filter
  - Stock Status Filter
  - Reset Filters
- Reworked table columns:
  - Product Image
  - Product Name
  - SKU
  - Current Stock
  - Category
  - Status
  - Actions
- Replaced large Adjust Stock buttons with three-dot action menu:
  - Adjust Stock
  - View Stock Movement
  - Print Barcode
  - Start Stock Audit
- Added row selection and bulk actions:
  - Stock Adjustment
  - Print Barcode
  - Export
- Added responsive mobile card layout.

### Stock Adjustment

- Built `/dashboard/stock-adjustments`.
- Created single stock adjustment workflow:
  - Product search
  - Product details auto-population
  - Adjustment type
  - Quantity
  - Reason
  - Remarks
  - Real-time stock preview
  - Validation
  - Confirmation modal
  - Success toast
  - Redirect to Inventory
- Recent Adjustments section was moved to full width and kept below the adjustment workflow.
- Added tab switcher:
  - Single Adjustment
  - Bulk Adjustment
- Added Bulk Adjustment mode:
  - Add Product button
  - Optional CSV Import button
  - Editable table with Product Search, SKU, Current Stock, Adjustment Type, Quantity, Reason, New Stock, Remarks, Remove Row
  - Duplicate product prevention
  - Per-row validation
  - Summary cards for total products, stock in, stock out, corrections
  - Save Bulk Adjustment confirmation flow
  - Adjustment batch payload with multiple line items

### Stock Audits

- Added stock audit related pages/routes used from Inventory actions.
- Added scan/detail style audit pages for operational stock checking.

### Customer Management

- Refactored `/dashboard/customers` as V1 Customer Management.
- Removed CRM/loyalty/VIP style features.
- Header:
  - Customer Management
  - Manage online and in-store customers
  - Add Customer
- KPI cards:
  - Total Customers
  - Active Customers
  - Total Wallet Balance
  - Successful Referrals
- Filters:
  - Search by name/mobile/email
  - Source
  - Status
  - Reset
- Table columns:
  - Customer
  - Contact
  - Location
  - Source
  - Total Orders
  - Amount Spent
  - Wallet Balance
  - Status
  - Actions
- Removed Rewards Earned column.
- Added Location and Amount Spent columns.
- Three-dot actions:
  - View Customer
  - Edit Customer
  - Deactive Customer
- Renamed Deactivate to Deactive where requested.
- Customer details drawer includes:
  - Overview
  - Orders
  - Wallet
  - Referrals
- Add/Edit Customer modal updated:
  - Removed Source field because source is system-generated
  - Added Wallet Opening Balance
  - Added Address fields
  - Kept Customer Name, Mobile Number, Email, Status

### Referral Management

- Built and then fully refactored `/dashboard/referrals`.
- Final direction: referral analytics dashboard, not workflow management.
- Removed workflow-heavy controls such as manual reward credit and approval-like flows.
- Removed Referral Rules card after request, then retained only program information where still useful.
- Removed Referral Funnel.
- Replaced Top Referrer KPI with Referral Revenue.
- Reworked page layout to prevent large blank/broken content blocks.
- Current dashboard includes:
  - Total Referrals
  - Qualified Referrals
  - Total Rewards Generated
  - Referral Revenue
  - Referral Program summary
  - Top Referrers widget with All Time / This Month toggle
  - Flat Referral Relationships table
- Referral table columns:
  - Referrer
  - Referred Customer
  - Registration Date
  - First Purchase Date
  - Purchase Amount
  - Reward Generated
- Removed action column from referral table.
- Customer names are clickable and open a customer detail drawer.
- Customer detail drawer was cloned/enriched to match the customer details experience:
  - Overview
  - Orders
  - Wallet
  - Referrals
- Referral tab refinements across both customer and referral pages:
  - Renamed Successful Referrals to Qualified Referrals
  - Added Referral Revenue
  - Removed referral status from referral history
  - Added Referral Code section with Copy Code
  - Removed Referral Link URL and Copy Link
  - Referral history columns:
    - Referred Customer
    - Joined Date
    - First Purchase Date
    - Purchase Amount
    - Reward Earned
  - Customer names in referral history are clickable
  - Clicking referral history customers opens directly to the Referrals tab

### Wallet Management

- Built `/dashboard/wallet`.
- Initial V1 wallet management included:
  - Credit Wallet
  - Debit Wallet
  - KPI cards
  - Transaction table
  - Credit/debit modals
  - Transaction detail drawer
  - Customer wallet summary
- Later refactored to a ledger-style system.
- Removed customer wallet card grid because it does not scale.
- Added tabs:
  - Wallet Transactions
  - Wallet Balances
- Kept KPI cards:
  - Total Wallet Balance
  - Total Credits
  - Total Debits
  - Total Redemptions
- Wallet Transactions tab includes:
  - Search
  - Transaction type filter
  - Date filters
  - Reset filters
  - Transaction table
  - Pagination
- Wallet Balances tab includes:
  - Search
  - Sort by customer/balance/credits/debits/redemptions/last activity
  - Ascending/Descending toggle
  - Paginated customer wallet balances table
  - Actions:
    - View Customer
    - Credit Wallet
    - Debit Wallet
    - View Wallet History
- Customer names open wallet/customer detail drawer.
- Credit and Debit modals are preserved and can be prefilled from customer rows.

## Information Architecture

### Public / System-Level Routes

- `/`
- `/not-found`
- `/bad-request`
- `/400`

### Admin Authentication

- `/admin/login`
  - Mobile OTP request
- `/admin/verify-otp`
  - OTP verification
  - Resend OTP
  - Change mobile
- `/admin/access-denied`
  - Permission fallback page
- `/admin/dashboard`
  - Admin landing after OTP success

### Dashboard Shell

- `/dashboard`
  - Main admin dashboard shell
  - Shared sidebar navigation
  - Shared header search/admin profile

### Catalogue / Products

- `/dashboard/products`
  - Product list
  - Filters
  - Bulk actions
  - CSV import
  - Action menus
- `/dashboard/products/add`
  - Shopify-style Add Product page
- `/dashboard/products/[id]`
  - Product view/edit detail page

### Reviews

- `/dashboard/reviews`
  - Review moderation
  - Review status/rating/product filters
  - Bulk moderation
  - Detail drawer
  - Image preview

### Blogs

- `/dashboard/blogs`
  - Blog list and management
- `/dashboard/blogs/add`
  - Add blog
- `/dashboard/blogs/[id]`
  - View blog
- `/dashboard/blogs/[id]/edit`
  - Edit blog

### Inventory

- `/dashboard/inventory`
  - Inventory overview
  - Product stock table
  - Stock status filtering
  - Bulk inventory actions
- `/dashboard/stock-adjustments`
  - Single stock adjustment
  - Bulk stock adjustment
  - Recent adjustments
- `/dashboard/stock-audits`
  - Stock audit list/workflow
- `/dashboard/stock-audits/[id]`
  - Stock audit detail
- `/dashboard/stock-audits/[id]/scan`
  - Stock audit scanning/counting workflow

### Customers

- `/dashboard/customers`
  - Unified online/POS customer database
  - Add/Edit customer modal
  - Customer detail drawer
  - Overview, Orders, Wallet, Referrals tabs

### Referrals

- `/dashboard/referrals`
  - Referral performance dashboard
  - Referral revenue
  - Program summary
  - Top performers
  - Flat referral relationship table
  - Customer detail drawer with Referrals tab

### Wallet

- `/dashboard/wallet`
  - Wallet ledger management
  - Wallet Transactions tab
  - Wallet Balances tab
  - Credit/debit wallet modals
  - Transaction detail drawer
  - Customer wallet history drawer

### SMS / Settings / Existing Areas

- `/dashboard/sms/settings`
  - Existing settings page touched for branding consistency
- Other dashboard areas remain in the existing app structure and should be reviewed before further refactors.

## UX / Design Direction Established

- Use compact, operational admin layouts instead of marketing-style sections.
- Use tables for scalable datasets rather than card grids when volume can grow.
- Use drawer/modal details for quick inspection.
- Use three-dot menus for secondary row actions.
- Keep destructive actions behind confirmations.
- Use Indian currency formatting for rupee values.
- Use badges for statuses, but avoid excessive badge-heavy UI where analytics is the goal.
- Keep mobile responsive by converting dense tables into card layouts where needed.
- Prefer sticky sidebars/action bars only where they improve admin workflows.

## Verification Performed

Several targeted route checks were run during the work. Routes verified with `200` responses included:

- `/dashboard/products`
- `/dashboard/reviews`
- `/dashboard/blogs`
- `/dashboard/inventory`
- `/dashboard/stock-adjustments`
- `/dashboard/customers`
- `/dashboard/referrals`
- `/dashboard/wallet`
- Admin authentication pages

Focused TypeScript scans were run repeatedly against changed pages. The repo still has broader pre-existing TypeScript issues in unrelated areas, so checks were filtered to the pages being changed.

`tsconfig.tsbuildinfo` was restored after TypeScript checks when it was modified by the compiler.

## Important Notes For Next Developer

- Many new routes/files are currently untracked in git. Review `git status --short` before committing.
- Do not assume all modules are API-backed yet. Several pages use mock/local data shapes or existing mock API hooks.
- Referral and customer detail drawers now overlap conceptually. A future cleanup could extract shared customer detail components.
- Wallet and referral modules are intentionally V1 scope. Avoid adding banking, loyalty tiers, affiliate systems, approvals, or advanced analytics unless explicitly requested.
- Stock adjustment bulk save currently posts a batch-shaped payload to `/api/inventory/adjust/bulk`; backend support should be confirmed.
- CSV import buttons are UI placeholders unless backend/import parsing is added later.
- The current design direction favors operational density, clear filters, scalable tables, and drawer-based detail inspection.

## Suggested Next Steps

- Review all untracked files and create a clean commit plan by module.
- Connect mock flows to real backend endpoints where missing.
- Extract repeated detail-table and customer-drawer patterns into shared components.
- Add route-level tests or Playwright smoke tests for the newly created admin pages.
- Confirm backend contracts for:
  - Bulk stock adjustments
  - Wallet credit/debit transactions
  - Referral analytics
  - Blog CRUD
  - Review moderation
