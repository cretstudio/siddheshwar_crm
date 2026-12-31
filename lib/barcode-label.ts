import { BRAND_NAME } from "./brand.js"

/**
 * CODE128-B label rendering for the 2in x 1in barcode stickers used by the
 * Barcode Printing page. Labels are emitted as standalone SVG markup so the
 * same string can be used for on-screen preview, browser printing and PDF
 * rasterisation without re-encoding the barcode.
 */

/** Physical sticker + roll geometry, matching the configured printer setup. */
export const BARCODE_STICKER_WIDTH_IN = 2
export const BARCODE_STICKER_HEIGHT_IN = 1
export const BARCODE_ROLL_TOP_MARGIN_IN = 0.925
export const BARCODE_ROLL_LEFT_MARGIN_IN = 0
export const BARCODE_STICKERS_PER_ROW = 2
export const BARCODE_ROW_GAP_IN = 0
/** Printer layout supplied by the shop; keep paper width independent of label pitch. */
export const BARCODE_COLUMN_GAP_IN = 0.225
export const BARCODE_ROLL_WIDTH_IN = 4

/**
 * Label geometry, kept identical to the sticker rendered by the product and
 * inventory "View Barcode" panels so printed output matches the established
 * house style. The 240x120 viewBox is exactly the 2:1 sticker aspect ratio.
 */
const LABEL_VIEWBOX_WIDTH = 240
const LABEL_VIEWBOX_HEIGHT = 120

/** Horizontal quiet zone kept clear on both sides so scanners can lock on. */
const QUIET_ZONE = 12
const BARS_TOP = 52
const BARS_HEIGHT = 35

export type BarcodeLabelContent = {
  value: string
  productName?: string
  /** Second line of the label; printed only when provided. */
  productDetails?: string
  variantName?: string
  sku?: string
  /** Printed bottom-right when known, matching the existing label. */
  price?: string | number
}

/** Store name printed at the top of every sticker, as on the existing label. */
const STORE_NAME = BRAND_NAME

const CODE128_PATTERNS = [
  "11011001100", "11001101100", "11001100110", "10010011000", "10010001100", "10001001100", "10011001000", "10011000100", "10001100100", "11001001000",
  "11001000100", "11000100100", "10110011100", "10011011100", "10011001110", "10111001100", "10011101100", "10011100110", "11001110010", "11001011100",
  "11001001110", "11011100100", "11001110100", "11101101110", "11101001100", "11100101100", "11100100110", "11101100100", "11100110100", "11100110010",
  "11011011000", "11011000110", "11000110110", "10100011000", "10001011000", "10001000110", "10110001000", "10001101000", "10001100010", "11010001000",
  "11000101000", "11000100010", "10110111000", "10110001110", "10001101110", "10111011000", "10111000110", "10001110110", "11101110110", "11010001110",
  "11000101110", "11011101000", "11011100010", "11011101110", "11101011000", "11101000110", "11100010110", "11101101000", "11101100010", "11100011010",
  "11101111010", "11001000010", "11110001010", "10100110000", "10100001100", "10010110000", "10010000110", "10000101100", "10000100110", "10110010000",
  "10110000100", "10011010000", "10011000010", "10000110100", "10000110010", "11000010010", "11001010000", "11110111010", "11000010100", "10001111010",
  "10100111100", "10010111100", "10010011110", "10111100100", "10011110100", "10011110010", "11110100100", "11110010100", "11110010010", "11011011110",
  "11011110110", "11110110110", "10101111000", "10100011110", "10001011110", "10111101000", "10111100010", "11110101000", "11110100010", "10111011110",
  "10111101110", "11101011110", "11110101110", "11010000100", "11010010000", "11010011100", "1100011101011",
]

const CODE128_START_B = 104
const CODE128_STOP = 106

/**
 * Encodes a value as a CODE128-B bit string. Returns an empty string when the
 * value contains characters outside the printable ASCII range CODE128-B covers.
 */
export function encodeCode128B(value: string) {
  const codes = Array.from(value).map((character) => character.charCodeAt(0))
  if (!codes.length || codes.some((code) => code < 32 || code > 126)) return ""

  const dataCodes = codes.map((code) => code - 32)
  const checksum =
    (CODE128_START_B + dataCodes.reduce((total, code, index) => total + code * (index + 1), 0)) % 103
  return [CODE128_START_B, ...dataCodes, checksum, CODE128_STOP]
    .map((code) => CODE128_PATTERNS[code])
    .join("")
}

export const isPrintableBarcodeValue = (value: string) => Boolean(encodeCode128B(value))

const escapeXml = (value: string) =>
  value.replace(/[&<>"']/g, (character) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[character] || character,
  )

const collapseSpace = (value: string) => value.replace(/\s+/g, " ").trim()

const formatPrice = (value?: string | number) => {
  if (value === undefined || value === null || value === "") return ""
  const amount = Number(value)
  if (!Number.isFinite(amount) || amount <= 0) return ""
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(amount)
}

/** Title-cases the product name the same way the existing label does. */
const toTitleCase = (value: string) =>
  value
    .toLocaleLowerCase("en-IN")
    .replace(/\b[\p{L}\p{N}]/gu, (character) => character.toLocaleUpperCase("en-IN"))

/**
 * Builds the sticker markup in the same house style as the product detail
 * variant barcode view: store name, product name, a detail line, the barcode
 * graphic, the human-readable barcode number and the price. Content stays
 * minimal because the physical sticker is only 2in x 1in and the barcode must
 * dominate.
 */
export function createBarcodeLabelSvg(content: BarcodeLabelContent) {
  const value = collapseSpace(content.value || "")
  const bits = encodeCode128B(value)

  // Only the free-form product details are shown under the product name, and
  // only when available - the variant value/name is never printed.
  const detailSource = collapseSpace(content.productDetails || "")
  const heading = toTitleCase(collapseSpace(content.productName || "")).slice(0, 34)
  const detail = detailSource.slice(0, 44)
  const price = formatPrice(content.price)

  const barsWidth = LABEL_VIEWBOX_WIDTH - QUIET_ZONE * 2
  const barWidth = bits.length ? barsWidth / bits.length : 0
  // Adjacent same-colour modules are merged into single rects so the rendered
  // SVG stays small and printers do not seam between abutting bars.
  const bars: string[] = []
  let index = 0
  while (index < bits.length) {
    if (bits[index] === "1") {
      let run = 1
      while (bits[index + run] === "1") run += 1
      bars.push(
        `<rect x="${(QUIET_ZONE + index * barWidth).toFixed(3)}" y="${BARS_TOP}" width="${(run * barWidth).toFixed(3)}" height="${BARS_HEIGHT}" fill="#000000"/>`,
      )
      index += run
      continue
    }
    index += 1
  }

  const centre = LABEL_VIEWBOX_WIDTH / 2
  const storeText = `<text x="${centre}" y="13" text-anchor="middle" font-family="Georgia,'Times New Roman',serif" font-size="9" font-weight="700" fill="#000000">${escapeXml(STORE_NAME)}</text>`
  const headingText = heading
    ? `<text x="${centre}" y="29" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="12" font-weight="800" fill="#000000">${escapeXml(heading)}</text>`
    : ""
  const detailText = detail
    ? `<text x="${centre}" y="43" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="9.5" font-weight="700" fill="#000000">${escapeXml(detail)}</text>`
    : ""
  // Barcode number sits bottom-left and the price bottom-right, as on the
  // existing sticker. The price is omitted entirely when unknown rather than
  // printing a misleading zero.
  const valueText = bits
    ? `<text x="${QUIET_ZONE}" y="112" text-anchor="start" font-family="Arial,Helvetica,sans-serif" font-size="12" font-weight="700" fill="#000000" letter-spacing="1">#${escapeXml(value)}</text>`
    : `<text x="${centre}" y="70" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="10" font-weight="700" fill="#000000">${escapeXml(value || "No barcode")}</text>`
  const priceText = price
    ? `<text x="${LABEL_VIEWBOX_WIDTH - QUIET_ZONE}" y="112" text-anchor="end" font-family="Arial,Helvetica,sans-serif" font-size="12" font-weight="700" fill="#000000">Price: ${escapeXml(price)}</text>`
    : ""

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LABEL_VIEWBOX_WIDTH} ${LABEL_VIEWBOX_HEIGHT}" width="${BARCODE_STICKER_WIDTH_IN}in" height="${BARCODE_STICKER_HEIGHT_IN}in" preserveAspectRatio="xMidYMid meet" shape-rendering="crispEdges" role="img" aria-label="Barcode label ${escapeXml(value)}"><rect width="100%" height="100%" fill="#ffffff"/>${storeText}${headingText}${detailText}${bars.join("")}${valueText}${priceText}</svg>`
}
