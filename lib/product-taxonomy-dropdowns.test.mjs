import { readFileSync } from "node:fs"
import test from "node:test"
import assert from "node:assert/strict"

const productFormSource = readFileSync(
  new URL("../app/(app)/products/add/page.tsx", import.meta.url),
  "utf8",
)
const pageBuilderSource = readFileSync(
  new URL("../app/(app)/page-builder/page.tsx", import.meta.url),
  "utf8",
)
const headerNavigationFormSource = readFileSync(
  new URL("../app/(app)/page-builder/header-navigation/components/header-navigation-form.tsx", import.meta.url),
  "utf8",
)

test("tag and collection dropdowns preload every API page", () => {
  assert.match(productFormSource, /const allTags = await fetchAllPages<TagOption>/)
  assert.match(productFormSource, /const allCollections = await fetchAllPages<CollectionOption>/)
})

test("tag and collection dropdowns do not expose load-more pagination", () => {
  assert.doesNotMatch(productFormSource, /tagsLoadingMore|tagsPage|tagsPages/)
  assert.doesNotMatch(productFormSource, /collectionsLoadingMore|collectionsPage|collectionsPages/)
})

test("every page-builder collection dropdown preloads every API page", () => {
  assert.match(pageBuilderSource, /fetchAllPages<CollectionOption>/)
  assert.match(headerNavigationFormSource, /fetchAllPages<Option>[\s\S]*API_ROUTES\.collections\.base/)
})
