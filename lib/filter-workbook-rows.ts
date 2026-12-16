const XLSX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

export async function filterWorkbookRows(workbookBlob: Blob, columnHeader: string, matches: (value: string) => boolean) {
  const XLSX = await import("xlsx")
  const workbook = XLSX.read(await workbookBlob.arrayBuffer(), { cellNF: true, cellStyles: true })
  let matchedRows = 0
  let removedRows = false

  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name]
    const range = XLSX.utils.decode_range(sheet["!ref"] || "A1")
    let filterColumn = range.s.c
    while (filterColumn <= range.e.c && sheet[XLSX.utils.encode_cell({ r: range.s.r, c: filterColumn })]?.v !== columnHeader) {
      filterColumn++
    }
    if (filterColumn > range.e.c) throw new Error("The Excel export is missing the " + columnHeader + " column.")

    let nextRow = range.s.r + 1
    for (let row = nextRow; row <= range.e.r; row++) {
      const value = sheet[XLSX.utils.encode_cell({ r: row, c: filterColumn })]?.v
      const keep = typeof value === "string" && matches(value)
      if (!keep) removedRows = true
      if (keep && row === nextRow) {
        nextRow++
        continue
      }
      for (let column = range.s.c; column <= range.e.c; column++) {
        const address = XLSX.utils.encode_cell({ r: row, c: column })
        const cell = sheet[address]
        if (keep && cell) sheet[XLSX.utils.encode_cell({ r: nextRow, c: column })] = cell
        delete sheet[address]
      }
      if (sheet["!rows"]) {
        if (keep) sheet["!rows"][nextRow] = sheet["!rows"][row]
        delete sheet["!rows"][row]
      }
      if (keep) nextRow++
    }

    matchedRows += nextRow - range.s.r - 1
    range.e.r = nextRow - 1
    sheet["!ref"] = XLSX.utils.encode_range(range)
    sheet["!autofilter"] = { ref: sheet["!ref"] }
  }

  if (!matchedRows) return null
  if (!removedRows) return workbookBlob
  return new Blob([XLSX.write(workbook, { bookType: "xlsx", type: "array" })], { type: XLSX_CONTENT_TYPE })
}
