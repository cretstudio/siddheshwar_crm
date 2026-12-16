import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

import {
  buildVariantImagesEndpoint,
  deleteVariantImages,
  getVariantImageDeletions,
} from "./product-variant-images.ts"

test("builds the variant images endpoint with encoded identifiers", () => {
  assert.equal(
    buildVariantImagesEndpoint("/v1/products", "product / 1", "variant / 2"),
    "/v1/products/product%20%2F%201/variants/variant%20%2F%202/images",
  )
})

test("groups removed media ids by existing variant", () => {
  assert.deepEqual(
    getVariantImageDeletions(
      [
        { id: "variant-1", mediaIds: ["media-1", "media-2", "media-3"] },
        { id: "variant-2", mediaIds: ["media-4"] },
      ],
      [
        { id: "variant-1", mediaIds: ["media-2"] },
        { id: "variant-2", mediaIds: ["media-4"] },
      ],
    ),
    [{ variantId: "variant-1", mediaIds: ["media-1", "media-3"] }],
  )
})

test("does not issue image deletion for a variant being deleted", () => {
  assert.deepEqual(
    getVariantImageDeletions(
      [{ id: "removed-variant", mediaIds: ["media-1"] }],
      [],
    ),
    [],
  )
})

test("dispatches the documented DELETE request for each affected variant", async () => {
  const requests = []

  await deleteVariantImages({
    base: "/v1/products",
    productId: "product-1",
    deletions: [
      { variantId: "variant-1", mediaIds: ["media-1", "media-2"] },
      { variantId: "variant-2", mediaIds: ["media-3"] },
    ],
    send: async (url, method, body) => requests.push({ url, method, body }),
  })

  assert.deepEqual(requests, [
    {
      url: "/v1/products/product-1/variants/variant-1/images",
      method: "DELETE",
      body: { mediaIds: ["media-1", "media-2"] },
    },
    {
      url: "/v1/products/product-1/variants/variant-2/images",
      method: "DELETE",
      body: { mediaIds: ["media-3"] },
    },
  ])
})

test("the product edit flow dispatches variant image deletions during save", () => {
  const productFormSource = readFileSync(
    new URL("../app/(app)/products/add/page.tsx", import.meta.url),
    "utf8",
  )

  assert.match(productFormSource, /removedVariantImages = getVariantImageDeletions/)
  assert.match(productFormSource, /await deleteVariantImages\(\{/)
})
