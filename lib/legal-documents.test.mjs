import assert from "node:assert/strict"
import { registerHooks } from "node:module"
import test from "node:test"
import { API_ROUTES } from "./api-routes.ts"
import { formatDisplayDateTime12Hour } from "./date.ts"
import { changedLegalDraftFields, getDefaultLegalConsentWording, isLegalDocumentId, legalDocumentRoute } from "./legal-documents.ts"

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/lib/")) {
      return nextResolve(new URL(`./${specifier.slice("@/lib/".length)}.ts`, import.meta.url).href, context)
    }
    return nextResolve(specifier, context)
  },
})
const { canAccessRouteByUser, canEditLegalDocuments, filterNavigationByUser } = await import("./navigation.ts")
const {
  approveLegalPublication, canConfirmLegalPublication, createLegalDocument, getLegalDocuments,
  LegalRequestError, legalPublicationNeedsNewPreview, parseLegalDocumentList, previewLegalDocument, publishLegalDocument,
} = await import("../app/(app)/page-builder/legal-document/legal-document-api.ts")
hooks.deregister()

const records = ["TERMS_AND_CONDITIONS", "REFUND_POLICY"].map((type, index) => ({
  id: `document-${index}`, type, title: type, slug: type.toLowerCase().replaceAll("_", "-"),
  isActive: false, isPublic: false, publishedVersionId: null,
  createdAt: "2026-12-08T06:30:00.000Z", createdBy: { id: "admin", fullName: "Publishing Admin" },
  updatedAt: "2026-12-08T06:30:00.000Z", updatedBy: null,
}))
const pagination = { page: 1, limit: 10, totalItems: 2, totalPages: 1, hasNextPage: false, hasPreviousPage: false }
const legacyPreview = {
  canPublish: true, draftRevision: 2, currentPublishedVersionId: null,
  snapshotHash: "a".repeat(64), requiresReacceptance: true,
}

const userWithAccess = (...elements) => ({
  id: "admin",
  role: { name: "Custom role", permissions: elements.map((accessElement) => ({ accessElement })) },
})

test("sidebar and direct access require backend legal document permissions", () => {
  assert.ok(records.every(({ id }) => isLegalDocumentId(id)))
  assert.equal(isLegalDocumentId("invalid?id"), false)
  const editorPath = `${legalDocumentRoute}/${records[0].id}`
  for (const user of [userWithAccess("static-page-view"), { id: "admin", userType: "admin" }]) {
    const group = filterNavigationByUser(user).groups.find(({ title }) => title === "Page Builder")
    assert.ok(group?.items.some(({ title, url }) => title === "Legal Documents" && url === legalDocumentRoute))
    assert.ok(canAccessRouteByUser(user, editorPath))
  }
  assert.equal(canAccessRouteByUser(userWithAccess("Page Builder"), editorPath), false)
  assert.equal(canEditLegalDocuments(userWithAccess("static-page-view")), false)
  assert.equal(canEditLegalDocuments(userWithAccess("static-page-update")), false)
  assert.equal(canEditLegalDocuments(userWithAccess("static-page-view", "static-page-update")), true)
})

test("the full list retains unpublished and custom documents, audit fields and pagination", () => {
  assert.deepEqual(parseLegalDocumentList({ documents: records, pagination }), { documents: records, pagination })
  assert.deepEqual(parseLegalDocumentList({ documents: [], pagination: { ...pagination, totalItems: 0 } }).documents, [])
  assert.equal(formatDisplayDateTime12Hour(records[0].createdAt), "08/12/2026, 12:00 PM")
  assert.equal(formatDisplayDateTime12Hour("2026-12-08T18:30:00.000Z"), "09/12/2026, 12:00 AM")
  for (const badResponse of [{ data: { documents: records } }, { documents: records }, { documents: [{ ...records[0], isActive: null }], pagination }]) {
    assert.throws(() => parseLegalDocumentList(badResponse), LegalRequestError)
  }
})

test("list fetch uses the same-origin authenticated proxy and distinguishes API failure", async (context) => {
  let fail = false
  context.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, `/v1/admin/legal-documents?page=${fail ? 2 : 1}&limit=10&sortBy=desc&mode=full`)
    assert.equal(options.credentials, "same-origin")
    assert.equal(options.cache, "no-store")
    assert.equal(options.headers.get("accept"), "application/json")
    return fail ? Response.json({ message: "Forbidden" }, { status: 403 }) : Response.json({ documents: records, pagination })
  })
  assert.deepEqual((await getLegalDocuments()).documents, records)
  fail = true
  await assert.rejects(() => getLegalDocuments(2), (error) => error instanceof LegalRequestError && error.status === 403)
})

test("creating a legal document sends only the title and surfaces duplicate conflicts", async (context) => {
  let duplicate = false
  context.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "/v1/admin/legal-documents")
    assert.equal(options.method, "POST")
    assert.equal(options.credentials, "same-origin")
    assert.equal(options.headers.get("content-type"), "application/json")
    assert.deepEqual(JSON.parse(options.body), { title: "Warranty Policy" })
    return duplicate
      ? Response.json({ code: "LEGAL_DOCUMENT_TITLE_CONFLICT", message: "A legal document with an equivalent title already exists" }, { status: 409 })
      : Response.json({ document: records[1] }, { status: 201 })
  })
  assert.equal((await createLegalDocument(" Warranty Policy ")).id, records[1].id)
  duplicate = true
  await assert.rejects(() => createLegalDocument("Warranty Policy"), { status: 409, code: "LEGAL_DOCUMENT_TITLE_CONFLICT" })
})

test("conflict reconciliation keeps local edits and takes the latest untouched fields", () => {
  const saved = { title: "Privacy Policy", content: "<p>Saved</p>", consentWording: "Saved wording" }
  const edited = { ...saved, content: "<p>Local edits</p>" }
  const latest = { ...saved, consentWording: "Updated wording" }
  assert.deepEqual(changedLegalDraftFields(saved, edited), { content: edited.content })
  assert.deepEqual({ ...latest, ...changedLegalDraftFields(saved, edited) }, {
    title: saved.title, content: edited.content, consentWording: latest.consentWording,
  })
})

test("missing consent wording defaults only for privacy and terms before preview", () => {
  assert.equal(getDefaultLegalConsentWording("privacy-policy", ""), "I acknowledge the Privacy Policy.")
  assert.equal(getDefaultLegalConsentWording("terms-and-conditions", "  "), "I agree to the Terms & Conditions.")
  assert.equal(getDefaultLegalConsentWording("terms-and-conditions", "Previously saved wording"), undefined)
  assert.equal(getDefaultLegalConsentWording("refund-policy", ""), undefined)
})

test("preview requires reacceptance for the privacy and terms slugs only", async (context) => {
  const calls = []
  context.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, method: options.method, body: JSON.parse(options.body) })
    return Response.json({ preview: legacyPreview })
  })
  const endpoint = API_ROUTES.legalDocuments.byId(records[0].id)
  for (const [slug, requiresReacceptance] of [
    ["privacy-policy", true],
    ["terms-and-conditions", true],
    ["refund-policy", false],
    ["privacy-policy-summary", false],
  ]) {
    await previewLegalDocument(endpoint, slug)
    assert.deepEqual(calls.at(-1), { url: `${endpoint}/preview`, method: "POST", body: { requiresReacceptance } })
  }
})

test("confirmation maps the deployed contract and accepts only one request format", () => {
  assert.equal(canConfirmLegalPublication({ ...legacyPreview, canPublish: false, publishToken: "signed" }), false)
  assert.equal(canConfirmLegalPublication({ ...legacyPreview, snapshotHash: null }), false)
  assert.equal(canConfirmLegalPublication(legacyPreview), true)
  const first = JSON.parse(approveLegalPublication(legacyPreview))
  assert.match(first.publicationKey, /^[\da-f-]{36}$/)
  assert.deepEqual(first, {
    expectedDraftRevision: 2, expectedPublishedVersionId: null, expectedSnapshotHash: legacyPreview.snapshotHash,
    requiresReacceptance: true, publicationKey: first.publicationKey,
  })
  const later = JSON.parse(approveLegalPublication({ ...legacyPreview, currentPublishedVersionId: "prior-version" }))
  assert.equal(later.expectedPublishedVersionId, "prior-version")
  assert.notEqual(later.publicationKey, first.publicationKey)
  assert.deepEqual(JSON.parse(approveLegalPublication({ ...legacyPreview, publishToken: "exact-token" })), { publishToken: "exact-token" })
})

test("timeouts and a later retry of the same approval preserve the exact request and key", async (context) => {
  const sent = []
  context.mock.method(globalThis, "fetch", async (url, options) => {
    sent.push(options.body)
    assert.equal(url, `/v1/admin/legal-documents/${records[1].id}/publish`)
    if (sent.length < 3) throw new DOMException("Timed out", "TimeoutError")
    return Response.json({ version: { versionNumber: 2 } })
  })
  const endpoint = API_ROUTES.legalDocuments.byId(records[1].id)
  const approved = approveLegalPublication(legacyPreview)
  await assert.rejects(() => publishLegalDocument(endpoint, approved), { name: "TimeoutError" })
  assert.equal((await publishLegalDocument(endpoint, approved)).version.versionNumber, 2)
  assert.deepEqual(sent, [approved, approved, approved])
})

test("a publication conflict leaves retrying to a newly confirmed preview", async (context) => {
  let attempts = 0
  context.mock.method(globalThis, "fetch", async () => {
    attempts += 1
    return Response.json({ message: "Draft changed", code: "LEGAL_DRAFT_REVISION_CONFLICT" }, { status: 409 })
  })
  const endpoint = API_ROUTES.legalDocuments.byId(records[0].id)
  await assert.rejects(() => publishLegalDocument(endpoint, approveLegalPublication(legacyPreview)), legalPublicationNeedsNewPreview)
  assert.equal(attempts, 1)
})
