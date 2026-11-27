export type StudentDocumentType = 'ndc' | 'demand-letter'

export interface NdcDocumentData {
  refNo: string
  date: string
  studentName: string
  passportNumber: string
  dob: string
  university: string
  academicYear: string
}

export interface DemandFeeRow {
  academicYear: string
  courseFeeUsd: string
}

export interface DemandLetterData {
  refNo: string
  date: string
  studentName: string
  dob: string
  courseDuration: string
  courseName: string
  university: string
  partnerName: string
  accountName: string
  bankName: string
  branch: string
  accountNo: string
  ifscCode: string
  feeRows: DemandFeeRow[]
}

export const DOCUMENT_PRINT_CSS = `
  @page {
    size: A4 portrait;
    margin: 10mm 12mm;
  }
  .ufmp-doc-page {
    width: 100%;
    max-width: 794px;
    margin: 0 auto;
    background: #ffffff;
    color: #111827;
    font-family: Georgia, "Times New Roman", serif;
    box-sizing: border-box;
    padding: 28px 34px 24px;
    line-height: 1.45;
  }
  .ufmp-doc-page * {
    box-sizing: border-box;
  }
  .ufmp-doc-frame {
    border: 1px solid #16a34a;
    padding: 18px 22px 14px;
  }
  .ufmp-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding-bottom: 10px;
    border-bottom: 1.5px solid #4b5563;
  }
  .ufmp-header-logo {
    height: 62px;
    width: auto;
    object-fit: contain;
  }
  .ufmp-header-meta {
    text-align: right;
    font-family: Arial, Helvetica, sans-serif;
    font-size: 11px;
    line-height: 1.38;
    color: #1f2937;
  }
  .ufmp-header-brand {
    font-family: Georgia, "Times New Roman", serif;
    font-size: 17px;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: #0284c7;
    margin-bottom: 2px;
  }
  .ufmp-ref-row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    margin-top: 22px;
    font-size: 13px;
    font-weight: 700;
    color: #111827;
  }
  .ufmp-ndc-title {
    text-align: center;
    font-size: 15px;
    font-weight: 700;
    text-decoration: underline;
    letter-spacing: 0.03em;
    margin: 34px 0 28px;
  }
  .ufmp-ndc-table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 28px;
  }
  .ufmp-ndc-table td {
    padding: 8px 6px;
    font-size: 13.5px;
    font-weight: 700;
    font-style: italic;
    vertical-align: top;
  }
  .ufmp-ndc-table td:first-child {
    width: 195px;
  }
  .ufmp-ndc-body {
    font-size: 13.5px;
    font-weight: 700;
    font-style: italic;
    line-height: 1.55;
    margin: 0 0 36px;
  }
  .ufmp-demand-title {
    text-align: center;
    font-size: 13.5px;
    font-weight: 700;
    letter-spacing: 0.02em;
    margin: 22px 0 18px;
  }
  .ufmp-demand-p {
    font-size: 12.5px;
    line-height: 1.5;
    margin: 0 0 12px;
    text-align: left;
  }
  .ufmp-bank-table {
    width: 100%;
    border-collapse: collapse;
    margin: 10px 0 14px;
    font-size: 13px;
  }
  .ufmp-bank-table td {
    border: 1px solid #374151;
    padding: 6px 10px;
  }
  .ufmp-bank-table td:first-child {
    width: 220px;
    text-align: right;
    font-weight: 700;
  }
  .ufmp-fee-table {
    width: 68%;
    margin: 10px auto 14px;
    border-collapse: collapse;
    font-size: 12.5px;
  }
  .ufmp-fee-table th,
  .ufmp-fee-table td {
    border: 1px solid #374151;
    padding: 6px 12px;
    text-align: center;
  }
  .ufmp-fee-table th {
    font-weight: 700;
  }
  .ufmp-signatory-wrap {
    margin: 20px 0 12px;
  }
  .ufmp-signatory-img {
    height: 112px;
    width: auto;
    object-fit: contain;
  }
  .ufmp-footer {
    margin-top: 14px;
    border-top: 1px solid #6b7280;
    padding-top: 8px;
    text-align: center;
    font-family: Arial, Helvetica, sans-serif;
  }
  .ufmp-footer-address {
    font-size: 11px;
    color: #1f2937;
    margin-bottom: 6px;
  }
  .ufmp-footer-branches {
    background: #84b819;
    color: #ffffff;
    font-size: 9.5px;
    font-weight: 700;
    line-height: 1.45;
    padding: 7px 10px;
    letter-spacing: 0.01em;
  }
  @media print {
    body {
      margin: 0;
      background: #ffffff;
    }
    .ufmp-doc-page {
      max-width: none;
      padding: 0;
    }
  }
`

export function printStudentDocumentHtml(html: string, title: string) {
  const iframe = document.createElement('iframe')
  iframe.style.position = 'fixed'
  iframe.style.right = '0'
  iframe.style.bottom = '0'
  iframe.style.width = '0'
  iframe.style.height = '0'
  iframe.style.border = '0'
  iframe.setAttribute('aria-hidden', 'true')
  document.body.appendChild(iframe)

  const doc = iframe.contentDocument
  const win = iframe.contentWindow
  if (!doc || !win) {
    iframe.remove()
    return
  }

  const safeTitle = title.replace(/[<>&"]/g, '')
  doc.open()
  doc.write(`<!doctype html><html><head><meta charset="utf-8" /><title>${safeTitle}</title><style>${DOCUMENT_PRINT_CSS}</style></head><body>${html}</body></html>`)
  doc.close()

  const triggerPrint = () => {
    win.focus()
    win.print()
    window.setTimeout(() => iframe.remove(), 1500)
  }

  const images = Array.from(doc.images)
  if (images.length === 0) {
    window.setTimeout(triggerPrint, 60)
    return
  }

  let settled = 0
  let printed = false
  const finish = () => {
    if (printed) return
    printed = true
    window.setTimeout(triggerPrint, 60)
  }
  const onAssetDone = () => {
    settled += 1
    if (settled >= images.length) finish()
  }

  for (const img of images) {
    if (img.complete) {
      onAssetDone()
    } else {
      img.addEventListener('load', onAssetDone, { once: true })
      img.addEventListener('error', onAssetDone, { once: true })
    }
  }
  window.setTimeout(finish, 2000)
}
