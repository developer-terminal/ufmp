export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean>>,
  leadingRows: Array<Array<string | number | boolean>> = [],
) {
  const escapeValue = (value: string | number | boolean) => {
    const stringValue = String(value ?? '')
    if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
      return `"${stringValue.replace(/"/g, '""')}"`
    }
    return stringValue
  }

  const body = [
    ...leadingRows,
    headers,
    ...rows,
  ]

  // Prepend UTF-8 BOM (\uFEFF) for proper Excel/CSV character encoding
  const csvContent = '\uFEFF' + body
    .map((row) => row.map(escapeValue).join(','))
    .join('\n')

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function downloadExcel(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean>>,
  leadingRows: Array<Array<string | number | boolean>> = [],
) {
  const escapeXml = (val: string | number | boolean) => {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;')
  }

  const renderRow = (row: Array<string | number | boolean>) => {
    const cells = row.map((val) => {
      const type = typeof val === 'number' ? 'Number' : 'String'
      return `<Cell><Data ss:Type="${type}">${escapeXml(val)}</Data></Cell>`
    }).join('')
    return `<Row>${cells}</Row>`
  }

  const headerCells = headers.map(h => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`).join('')
  const leadingXml = leadingRows.map(renderRow).join('')
  const dataRows = rows.map(renderRow).join('')

  const xmlContent = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:x="urn:schemas-microsoft-com:office:excel"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Worksheet ss:Name="Sheet1">
    <Table>
      ${leadingXml}
      <Row>${headerCells}</Row>
      ${dataRows}
    </Table>
  </Worksheet>
</Workbook>`

  const blob = new Blob([xmlContent], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  const excelFilename = filename.replace(/\.(csv|pdf|xlsx)$/i, '') + '.xlsx'
  link.download = excelFilename
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
