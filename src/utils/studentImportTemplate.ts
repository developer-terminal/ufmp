import { downloadCsv } from '@/utils/csv'

export const STUDENT_IMPORT_HEADERS = [
  'S.No.',
  'Session',
  'Course',
  'Branch',
  'Counsellor',
  'Student Name',
  'Admission Type',
  'SDM ID',
  'Mode',
  'Currency',
  'Total Due',
  'Pending',
  'Received',
  'Phone',
  'Email',
  'University',
  'Year',
]

/**
 * Example row — replace with real students.
 * Session / University / Year can stay blank; set them in Import Data or CLI:
 *   --university-code=MARSU --session=2024-2030 --year=1
 *
 * Alternate headers also work, e.g. Full Name, SDM No, Total Fees,
 * Amount Received, Due Amount, University Name.
 */
const SAMPLE_ROW: Array<string | number> = [
  1,
  '',
  'MBBS',
  'Delhi',
  'Agent Name',
  'Ada Sharma',
  'Fresh',
  '14726',
  'Per Year',
  'USD',
  6500,
  6500,
  0,
  '9876543210',
  'ada.sharma@example.com',
  '',
  '',
]

export function downloadStudentImportSample() {
  downloadCsv('student-import-sample.csv', STUDENT_IMPORT_HEADERS, [SAMPLE_ROW])
}
