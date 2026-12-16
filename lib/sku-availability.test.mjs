import { test } from "node:test"
import assert from "node:assert/strict"
import { checkSkuAvailability } from "./sku-availability.ts"

test("posts the trimmed SKU and allows an available response", async () => {
  const error = await checkSkuAvailability(" ABC ", async (body) => {
    assert.deepEqual(body, { sku: "ABC" })
    return Response.json({ available: true, message: "SKU is available" })
  })
  assert.equal(error, "")
})

test("HTTP 200 with available false shows a duplicate warning", async () => {
  assert.match(await checkSkuAvailability("ABC", async () => Response.json({ available: false, productName: "Pearl Necklace" })), /already exists.*Pearl Necklace/)
})

test("only the owning variant may keep its existing SKU", async () => {
  const request = async () => Response.json({ available: false, variantId: "existing" })
  assert.equal(await checkSkuAvailability("ABC", request, "existing"), "")
  assert.match(await checkSkuAvailability("ABC", request, "other"), /already exists/)
})

test("blank SKU does not call the backend", async () => {
  assert.match(await checkSkuAvailability(" ", async () => { throw new Error("Unexpected request") }), /required/)
})

test("failed or malformed responses do not pass validation", async () => {
  for (const request of [
    async () => Response.json({ message: "Unauthorized" }, { status: 401 }),
    async () => Response.json({ message: "OK" }),
    async () => { throw new Error("Offline") },
  ]) assert.match(await checkSkuAvailability("ABC", request), /Unable to check/)
})
