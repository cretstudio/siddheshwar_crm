# Needed API Notes

Use this file to track backend/API work discovered while building or adjusting UI.

## Rules

- Do not call a new API from a page or component when an existing page API is available.
- Reuse the existing page API contract for UI work.
- If the UI needs data or behavior that no existing page API provides, add a note here instead of creating or calling a new API.
- Keep each note specific enough for backend implementation: page, UI need, expected request, expected response, and any known validation or permission requirements.

## Pending APIs

### Product Draft Status Support

- Page: `app/(app)/products/add/page.tsx` and `app/(app)/products/page.tsx`
- Existing API reused: `POST /v1/products`, `PATCH /v1/products/:id`, `GET /v1/products`
- UI need: admins can save products as drafts, publish products, filter drafted products, and see a `Drafted` status badge in the product catalog.
- Expected create/update request: accept `status: "DRAFT"` on the existing product create/update payload.
- Expected list request: accept `status=DRAFT` on the existing product list query and return draft products with `status: "DRAFT"`.
- Expected response: product list/detail responses should include `status: "DRAFT"` for drafted products.
- Validation note: draft saves should allow incomplete publish-only fields where possible, especially category, price, stock, and variants. If the backend still requires those fields for `POST /v1/products`, draft save will need backend support on the existing products API rather than a new endpoint.

### Product MP4 Media Support

- Page: `app/(app)/products/add/page.tsx`
- Existing APIs reused: `POST /v1/media/upload-intent`, `POST /v1/media/:id/complete`, `POST /v1/products`, `POST /v1/products/:id/images`, `PATCH /v1/products/:id/variants`
- UI need: admins can upload MP4 files along with images for add/edit product media and variant media.
- Expected upload request: accept `mimeType: "video/mp4"` and the MP4 file size on the existing media upload intent endpoint.
- Expected product request: existing product `images`/media association payloads should accept MP4 `mediaId` values without a separate video endpoint.
- Expected response: product detail should return enough media metadata for videos, ideally `mimeType` or `mediaType`, plus the public URL. If no metadata is returned, the UI falls back to `.mp4` URL detection.

### Product Media Alt Text Support

- Page: `app/(app)/products/add/page.tsx`
- Existing APIs reused: `POST /v1/products`, `POST /v1/products/:id/images`, `DELETE /v1/products/:id/images`
- UI need: admins can enter alt text for each product media item in the add/edit product media grid.
- Expected create request: accept `images[].altText` alongside existing `mediaId`, `isThumbnail`, and `sortOrder`.
- Expected update request: accept `images[].altText` on the existing product image association endpoint when media is added or reordered.
- Expected response: product detail should return `altText` for each product media item so the edit page can prefill the field.

### Product Variant Multiple Media Support

- Page: `app/(app)/products/add/page.tsx`
- Existing APIs reused: `POST /v1/products`, `PATCH /v1/products/:id/variants`
- UI need: admins can upload multiple media files for each product variant, arrange their order, and use the first media item as the variant thumbnail.
- Expected create/update request: accept multiple ordered IDs in existing `variants[].mediaIds`.
- Expected response: product detail should return all variant media in order, ideally with URL, media ID, media type/MIME type, and alt text if supported.
- Validation note: the UI still sends variant media through the existing variant payload. If variant media order or alt text is not persisted yet, add support to the existing variant create/update/detail contract rather than adding a separate endpoint.

### Product SEO Focus Keywords Support

- Page: `app/(app)/products/add/page.tsx`
- Existing APIs reused: `POST /v1/products`, `PATCH /v1/products/:id`, `GET /v1/products/:id`
- UI need: admins can enter multiple SEO focus keywords in a single comma-separated input on the add/edit product page.
- Expected create/update request: accept `focusKeywords: string[]` on the existing product create/update payload.
- Expected response: product detail should return `focusKeywords` as a string array so the edit page can prefill the input. A comma-separated string can also be tolerated by the UI, but an array is preferred.
- Validation note: trim keywords, ignore empty values, and prevent duplicate keyword values.

### Category Parent/Subcategory Support

- Page: `app/(app)/categories/page.tsx`
- Existing APIs reused: `GET /v1/categories`, `POST /v1/categories`, `PATCH /v1/categories/:id`
- UI need: admins can select a parent category when creating or editing a category, and the categories table can show whether a category is a parent category or a subcategory.
- Expected create/update request: accept `parentId: string | null` on the existing category create/update payload. `null` means the category has no parent.
- Expected list response: return each category with `parentId` and/or parent details such as `parent` or `parentCategory` containing the parent category ID and name.
- Validation note: the frontend currently reuses categories from the existing page list as parent options. If parent selection must include categories outside the current page, the existing list API should support returning enough parent option data without adding a separate endpoint.

### Category Subcategory Removal

- Page: `components/categories/category-form-page.tsx`
- Existing API reused: `PATCH /v1/categories/:id`
- UI need: in edit mode, admins can remove existing subcategories (that already have an `id`) from a category.
- Expected update request: accept `removedSubCategoryIds: string[]` on the existing category update payload so the backend can delete those subcategories.
- Expected response: after removal, the category detail should reflect the removal so the edit page shows the updated list. Subcategories that are removed should no longer be returned in the category's `subCategories`.

### Collection Focus Keywords Support

- Pages: `app/(app)/collections/page.tsx` (add/edit dialog), `app/(app)/collections/add/page.tsx`
- Existing APIs reused: `POST /v1/collections`, `PATCH /v1/collections/:id`, `GET /v1/collections/list`, `GET /v1/collections/:slug`
- UI need: admins can enter multiple SEO focus keywords in a single comma-separated input when adding or editing a collection.
- Expected create/update request: accept `focusKeywords: string[]` on the existing collection create/update payload.
- Expected response: collection list/detail should return `focusKeywords` as a string array so the edit form can prefill the input. A comma-separated string can also be tolerated, but an array is preferred.
- Validation note: trim keywords, ignore empty values, and prevent duplicate keyword values.

### Product Variant Unit Type Support

- Page: `app/(app)/products/add/page.tsx`
- Existing APIs reused: `POST /v1/products`, `PATCH /v1/products/:id/variants`, `GET /v1/products/:id`
- UI need: the unit selection is a shared "Unit Type" picker on the add/edit product page (once per product, used by all variants), and the selected unit is shown as the placeholder on stock quantity and low stock quantity fields to clarify the measuring unit of inventory.
- Expected create/update request: accept `unitType` and `unit` on each existing `variants[]` payload. The UI sends `unitType` from a select restricted to `WEIGHT` | `COUNT` | `LENGTH` and `unit` as a free-text string entered next to it (e.g. `GRAM`, `PIECE`, `CARAT`). The same unit text is shown as the placeholder on the stock quantity and low stock alert fields. The product-level `unit` field is no longer sent.
- Expected response: product detail should return the variant `unit` (and `unitType` if available) so the edit page can prefill the Unit Type picker. When only the first variant value is available it is used.
- Validation note: stock quantity (`availableQuantity`) and low stock limit (`reorderLevel`) are expressed in the selected `unit`. In edit mode the picker and stock fields are read-only for the UI because stock is managed from the Inventory section.
