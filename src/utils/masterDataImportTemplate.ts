import { downloadCsv } from '@/utils/csv'

/**
 * Sample matches the Pskov sheet:
 *   Total Due      = Tuition + Hostel + Mess + Admin (due)
 *   Total Received = Tuition + Hostel + Mess + Admin (received)
 *   Pending        = Total Due − Total Received  (negative = excess)
 * Do not fill Total / Pending columns. Installment Amount is INR when Rate is filled.
 */
export const MASTER_DATA_IMPORT_HEADERS = [
  'S.No.',
  'SDM ID',
  'Student Name',
  'Branch',
  'Counsellor',
  'Scheme',
  'University Code',
  'University',
  'Session',
  'Year',
  'Currency',
  'Tuition Due',
  'Hostel Due',
  'Mess Due',
  'Admin Due',
  'Received Tuition',
  'Received Hostel',
  'Received Mess',
  'Received Admin',
  'Installment 1 Rate',
  'Installment 1 Date',
  'Installment 1 Amount',
  'Installment 1 Mode',
  'Installment 1 Informed By',
  'Installment 2 Rate',
  'Installment 2 Date',
  'Installment 2 Amount',
  'Installment 2 Mode',
  'Installment 2 Informed By',
] as const

const SAMPLE: Record<(typeof MASTER_DATA_IMPORT_HEADERS)[number], string | number> = {
  'S.No.': 1,
  'SDM ID': '21334',
  'Student Name': 'Prachi Verma',
  Branch: 'Neha Team',
  Counsellor: 'Neha Bishnoi',
  Scheme: 'Per Year',
  'University Code': 'PSU',
  University: 'Pskov State University',
  Session: '2026-2032',
  Year: '1',
  Currency: 'USD',
  'Tuition Due': 4500,
  'Hostel Due': 0,
  'Mess Due': 1500,
  'Admin Due': 1500,
  'Received Tuition': 4500,
  'Received Hostel': 0,
  'Received Mess': 1500,
  'Received Admin': 1500,
  'Installment 1 Rate': 98,
  'Installment 1 Date': '2026-08-26',
  'Installment 1 Amount': 500000,
  'Installment 1 Mode': 'Bank',
  'Installment 1 Informed By': 'Quick',
  'Installment 2 Rate': 98,
  'Installment 2 Date': '2026-09-03',
  'Installment 2 Amount': 231954,
  'Installment 2 Mode': 'Bank',
  'Installment 2 Informed By': 'Quick',
}

export function downloadMasterDataImportSample() {
  const row = MASTER_DATA_IMPORT_HEADERS.map((header) => SAMPLE[header])
  downloadCsv('master-data-student-sample.csv', [...MASTER_DATA_IMPORT_HEADERS], [row])
}
