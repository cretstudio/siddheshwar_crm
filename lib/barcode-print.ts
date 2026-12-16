export type BarcodeLabelItem = { value: string; labelSvg: string }

export const BARCODE_LABEL_WIDTH_MM = 50
export const BARCODE_LABEL_HEIGHT_MM = 25
export const BARCODE_LABEL_GAP_MM = 2.5

function buildLabelSheetMarkup(items: BarcodeLabelItem[], gapMm: number, fillLast?: boolean) {
  const labelWidth = BARCODE_LABEL_WIDTH_MM
  const labelHeight = BARCODE_LABEL_HEIGHT_MM
  const pageWidth = labelWidth * 2 + gapMm
  const rightOffset = labelWidth + gapMm

  const rows: string[] = []
  for (let index = 0; index < items.length; index += 2) {
    const left = items[index]
    if (!left?.labelSvg) continue
    const rightSvg = items[index + 1]?.labelSvg || (fillLast ? left.labelSvg : "")
    rows.push(`<div class="label-row"><div class="sticker left">${left.labelSvg}</div><div class="sticker right">${rightSvg}</div></div>`)
  }

  return `<!doctype html><html><head><title>Barcode labels</title><style>
@page{size:${pageWidth}mm ${labelHeight}mm;margin:0}
html,body{margin:0;padding:0;width:${pageWidth}mm}
.label-row{position:relative;width:${pageWidth}mm;height:${labelHeight}mm;overflow:hidden}
.sticker{position:absolute;top:0;width:${labelWidth}mm;height:${labelHeight}mm;overflow:hidden}
.sticker.left{left:0}
.sticker.right{left:${rightOffset}mm}
svg{display:block;width:${labelWidth}mm;height:${labelHeight}mm}
</style></head><body>${rows.join("")}<script>window.onload=()=>{window.print();window.onafterprint=()=>window.close()}</script></body></html>`
}

export function printBarcodeLabels(items: BarcodeLabelItem[], options?: { gapMm?: number; fillLast?: boolean }) {
  const gapMm = options?.gapMm ?? BARCODE_LABEL_GAP_MM
  const printWindow = window.open("", "_blank", "width=640,height=480")
  if (!printWindow) return
  printWindow.document.write(buildLabelSheetMarkup(items, gapMm, options?.fillLast))
  printWindow.document.close()
}

export function printBarcodeLabel(item: BarcodeLabelItem) {
  printBarcodeLabels([item], { gapMm: BARCODE_LABEL_GAP_MM, fillLast: false })
}