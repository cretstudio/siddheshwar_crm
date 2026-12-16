import assert from "node:assert/strict"
import { test } from "node:test"
import { isValidCodMaxOrderAmount, codMaxOrderAmountValue } from "./store-settings-cod.ts"

test("COD amounts preserve exact decimals, zero and the maximum", () => {
  for (const value of ["", "0", "0.00", "5000", "5000.10", "9999999999.99"]) {
    assert.equal(isValidCodMaxOrderAmount(value), true, value)
    assert.equal(codMaxOrderAmountValue(value), value === "" ? null : value)
  }
})

test("COD amounts reject invalid notation, whitespace and excess precision", () => {
  for (const value of ["-1", "1e3", "1,000", " 1", "1 ", " ", ".5", "1.", "1.001", "10000000000", "null"]) {
    assert.equal(isValidCodMaxOrderAmount(value), false, value)
  }
})
