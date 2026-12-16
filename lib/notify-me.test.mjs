import { test } from "node:test"
import assert from "node:assert/strict"

import {
  buildNotifyMeDetailUrl,
  buildNotifyMeListUrl,
  getLatestNotifyMeRequestDate,
  getNotifyMeMarkNotifiedUrl,
  normalizeNotifyMeDetail,
  normalizeNotifyMeList,
} from "./notify-me.ts"

test("builds the supported notify-me API URLs", () => {
  assert.equal(
    buildNotifyMeListUrl({ page: 2, itemPerPage: 20, sortBy: "z_to_a" }),
    "/v1/notify-me?page=2&itemPerPage=20&sortBy=z_to_a",
  )
  assert.equal(
    buildNotifyMeDetailUrl("variant/one", { page: 3, itemPerPage: 50, sortBy: "old_to_new" }),
    "/v1/notify-me/variant%2Fone?page=3&itemPerPage=50&sortBy=old_to_new",
  )
  assert.equal(
    getNotifyMeMarkNotifiedUrl("notify/one"),
    "/v1/notify-me/notify%2Fone/mark-notified",
  )
  for (const sortBy of ["a_to_z", "z_to_a", "new_to_old", "old_to_new", "highest_to_lowest", "lowest_to_highest"]) {
    assert.equal(
      buildNotifyMeListUrl({ page: 1, itemPerPage: 10, sortBy }),
      `/v1/notify-me?page=1&itemPerPage=10&sortBy=${sortBy}`,
    )
  }
})

test("normalizes the product variants that have customer queries", () => {
  const result = normalizeNotifyMeList({
    data: {
      productVariants: [{
        productVariantId: "variant-1",
        queryCount: 4,
        productVariant: {
          id: "variant-1",
          name: "Size",
          value: "18",
          sku: "RING-18",
          imageUrls: ["https://example.com/ring.jpg"],
          product: { id: "product-1", name: "Classic Ring" },
        },
      }],
      total: 1,
      pages: 1,
    },
  })

  assert.deepEqual(result.items[0], {
    id: "variant-1",
    productId: "product-1",
    productName: "Classic Ring",
    variantName: "Size - 18",
    sku: "RING-18",
    imageUrl: "https://example.com/ring.jpg",
    requestCount: 4,
  })
  assert.equal(result.total, 1)
  assert.equal(result.pages, 1)
})

test("prefers a variant image and falls back to the product image", () => {
  const withVariantImage = normalizeNotifyMeList({
    productVariants: [{
      productVariant: {
        id: "variant-1",
        mediaVarient: [{ mediaUrl: "https://example.com/variant.jpg" }],
        product: {
          name: "Classic Ring",
          images: [{ imageUrl: "https://example.com/product.jpg" }],
        },
      },
    }],
  })
  const withProductImageOnly = normalizeNotifyMeList({
    productVariants: [{
      productVariant: {
        id: "variant-2",
        product: {
          name: "Classic Chain",
          images: [{ imageUrl: "https://example.com/product-only.jpg" }],
        },
      },
    }],
  })

  assert.equal(withVariantImage.items[0].imageUrl, "https://example.com/variant.jpg")
  assert.equal(withProductImageOnly.items[0].imageUrl, "https://example.com/product-only.jpg")
})

test("normalizes the live list response returned under data.product", () => {
  const result = normalizeNotifyMeList({
    message: "Pending Notify Me products fetched successfully",
    data: {
      product: [{
        productId: "705b1171-a9c3-4166-8223-15eecc0d9bfe",
        productVariantId: "6b18a566-d5e7-49b0-a413-8294cfd47f7b",
        productName: "Antique Green Pearl Necklace Set",
        productVariantName: "standard: standard",
        productImageUrl: "https://example.com/product.png",
        productVariantImageUrl: null,
        count: 1,
      }],
    },
    pagination: {
      total: 4,
      pages: 1,
      currentPage: 1,
      itemPerPage: 10,
    },
  })

  assert.deepEqual(result, {
    items: [{
      id: "6b18a566-d5e7-49b0-a413-8294cfd47f7b",
      productId: "705b1171-a9c3-4166-8223-15eecc0d9bfe",
      productName: "Antique Green Pearl Necklace Set",
      variantName: "Standard",
      sku: "",
      imageUrl: "https://example.com/product.png",
      requestCount: 1,
    }],
    total: 4,
    pages: 1,
  })
})

test("normalizes customer queries and notification state for a variant", () => {
  const result = normalizeNotifyMeDetail({
    productVariant: {
      id: "variant-1",
      name: "Size",
      value: "18",
      sku: "RING-18",
      product: { id: "product-1", name: "Classic Ring" },
    },
    notifyMeQueries: [{
      notifyID: "notify-1",
      name: "Asha",
      mobile: "9876543210",
      email: "asha@example.com",
      isNotified: false,
      createdAt: "2026-10-31T12:00:00.000Z",
    }],
    total: 1,
    pages: 1,
  })

  assert.equal(result.variant?.productName, "Classic Ring")
  assert.deepEqual(result.requests[0], {
    id: "notify-1",
    customerName: "Asha",
    mobile: "9876543210",
    email: "asha@example.com",
    notified: false,
    requestedAt: "2026-10-31T12:00:00.000Z",
    notifiedAt: "",
  })
  assert.equal(result.total, 1)
})

test("uses the first newest-first request as the latest request date", () => {
  const response = {
    data: {
      notifyMeQueries: [
        { notifyID: "notify-2", createdAt: "2026-11-01T14:30:00.000Z" },
        { notifyID: "notify-1", createdAt: "2026-10-31T12:00:00.000Z" },
      ],
    },
  }

  assert.equal(getLatestNotifyMeRequestDate(response), "2026-11-01T14:30:00.000Z")
  assert.equal(getLatestNotifyMeRequestDate({ data: { notifyMeQueries: [] } }), "")
})
