import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

import { formatDisplayDate, formatDisplayDateTime } from "./date.ts"

test("formats every full date as DD/MM/YYYY", () => {
  assert.equal(formatDisplayDate("2026-11-19"), "19/11/2026")
  assert.equal(formatDisplayDate("2026-11-19T18:45:00.000Z"), "20/11/2026")
  assert.equal(formatDisplayDate("not-a-date"), "—")
  assert.equal(formatDisplayDate(null, "N/A"), "N/A")
})

test("formats date-time values with the same date order", () => {
  assert.equal(formatDisplayDateTime("2026-11-19T18:45:00.000Z"), "20/11/2026, 00:15")
  assert.equal(formatDisplayDateTime(undefined), "—")
})

test("application forms do not use browser-locale-dependent date inputs", () => {
  const files = collectSourceFiles(fileURLToPath(new URL("../app", import.meta.url)))
  const nativeDateInputs = files.filter((file) => /type=["']date["']/.test(readFileSync(file, "utf8")))

  assert.deepEqual(nativeDateInputs, [])
})

function collectSourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name)
    if (entry.isDirectory()) return collectSourceFiles(fullPath)
    return /\.(tsx?|jsx?)$/.test(entry.name) ? [fullPath] : []
  })
}
