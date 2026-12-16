import { test } from "node:test"
import assert from "node:assert/strict"

import {
  buildLeadSourceCreateFields,
  excludeAdminLeadSources,
  getOrderLeadSourceIds,
  normalizeLeadSources,
  sortLeadSourcesSelectedFirst,
} from "./lead-source.ts"

const sources = [
  { id: "source-google", name: "google ads", slug: "google-ads" },
  { id: "source-meta", name: "meta", slug: "meta" },
  { id: "source-walkin", name: "walk in", slug: "walk-in" },
]

test("admin source is excluded without hiding similarly named or other system sources", () => {
  assert.deepEqual(excludeAdminLeadSources([
    { id: "admin-id", name: "Admin", slug: "admin", type: "SYSTEM" },
    { id: "referral-id", name: "Admin Referral", slug: "admin-referral", type: "CUSTOM" },
    { id: "walkin-id", name: "Walk In", slug: "walk-in", type: "SYSTEM" },
  ]).map((source) => source.id), ["referral-id", "walkin-id"])

  assert.deepEqual(excludeAdminLeadSources([
    { id: "legacy-admin", name: "ADMIN" },
    { id: "google", name: "Google" },
  ]).map((source) => source.id), ["google"])
})

test("selected lead sources sort before unchecked sources without changing group order", () => {
  assert.deepEqual(
    sortLeadSourcesSelectedFirst(sources, ["source-meta", "source-walkin"]).map((source) => source.id),
    ["source-meta", "source-walkin", "source-google"],
  )
  assert.deepEqual(sortLeadSourcesSelectedFirst(sources, []).map((source) => source.id), sources.map((source) => source.id))
})

test("POS submits ordered unique leadSourceIds without admin fields", () => {
  assert.deepEqual(
    buildLeadSourceCreateFields([" source-meta ", "source-google", "source-meta"], sources, "  Campaign mix  "),
    {
      leadSourceIds: ["source-meta", "source-google"],
      leadSourceNote: "Campaign mix",
    },
  )
})

test("source selection requires at least one available catalog source", () => {
  assert.throws(() => buildLeadSourceCreateFields([], sources, ""), /Select at least one source/)
  assert.throws(() => buildLeadSourceCreateFields(["missing"], sources, ""), /no longer available/)
  assert.deepEqual(buildLeadSourceCreateFields(["source-walkin"], sources, "  "), {
    leadSourceIds: ["source-walkin"],
  })
})

test("order source IDs prefer new arrays and retain legacy single-source compatibility", () => {
  assert.deepEqual(getOrderLeadSourceIds({
    leadSourceIds: ["source-meta", "source-google", "source-meta"],
    leadSources: [{ id: "ignored-array-fallback" }],
    leadSourceId: "ignored-single",
  }), ["source-meta", "source-google"])
  assert.deepEqual(getOrderLeadSourceIds({
    leadSources: [{ id: "source-meta" }, { id: "source-google" }],
  }), ["source-meta", "source-google"])
  assert.deepEqual(getOrderLeadSourceIds({
    leadSourceId: "legacy-single",
    leadSource: { id: "legacy-object" },
  }), ["legacy-single"])
  assert.deepEqual(getOrderLeadSourceIds({
    leadSourceHistory: [{ leadSourceId: "history-source" }],
  }), ["history-source"])
})

test("catalog options normalize the dropdown response and discard invalid records", () => {
  assert.deepEqual(normalizeLeadSources({ data: [
    { id: "source-1", name: "  Google Ads ", slug: "google-ads" },
    { id: "source-2", name: "", slug: "walk-in" },
    { name: "Missing id", slug: "missing" },
  ] }), [
    { id: "source-1", name: "Google Ads", slug: "google-ads", type: undefined, isActive: undefined },
    { id: "source-2", name: "walk-in", slug: "walk-in", type: undefined, isActive: undefined },
  ])
})
