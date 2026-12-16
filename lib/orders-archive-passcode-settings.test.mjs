import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { test } from "node:test"

const legacySettingsPage = readFileSync(
  new URL("../app/(app)/settings/page.tsx", import.meta.url),
  "utf8",
)
const storeSettingsPage = readFileSync(
  new URL("../app/(app)/settings/store/page.tsx", import.meta.url),
  "utf8",
)
const archivePasscodeComponentUrl = new URL(
  "../components/settings/ArchivePasscodeSettings.tsx",
  import.meta.url,
)
const archivePasscodeComponent = existsSync(archivePasscodeComponentUrl)
  ? readFileSync(archivePasscodeComponentUrl, "utf8")
  : ""
const apiRoutes = readFileSync(new URL("./api-routes.ts", import.meta.url), "utf8")

test("archive passcode management lives on the actual store settings route", () => {
  assert.match(storeSettingsPage, /<ArchivePasscodeSettings\s*\/?>/)
  assert.match(archivePasscodeComponent, /Archive Passcode/)
  assert.doesNotMatch(legacySettingsPage, /Archive Passcode|archivePasscode/)
})

test("settings patches only the new archive passcode", () => {
  assert.match(apiRoutes, /archivePasscode:\s*"\/v1\/orders\/archive\/passcode"/)
  assert.match(archivePasscodeComponent, /apiFetch\(API_ROUTES\.orders\.archivePasscode,\s*\{[\s\S]*method:\s*"PATCH"/)
  assert.match(archivePasscodeComponent, /body:\s*JSON\.stringify\(\{ newPasscode: archivePasscode \}\)/)
  assert.doesNotMatch(archivePasscodeComponent, /"X-Archive-Key"/)
})

test("settings validates and confirms the archive passcode", () => {
  assert.match(archivePasscodeComponent, /archivePasscode\.length < 8 \|\| archivePasscode\.length > 128/)
  assert.match(archivePasscodeComponent, /archivePasscode !== archivePasscodeConfirmation/)
  assert.match(archivePasscodeComponent, /type="password"/)
  assert.match(archivePasscodeComponent, /setArchivePasscode\(""\)/)
  assert.match(archivePasscodeComponent, /setArchivePasscodeConfirmation\(""\)/)
})
