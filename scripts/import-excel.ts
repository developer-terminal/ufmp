/**
 * Bulk import students from `73 STUDENTS DATA.xlsx`.
 *
 * Usage:
 *   npm run import:students -- --confirm
 *
 * Steps:
 *  1. Backup existing MSU students
 *  2. Wipe MSU students (full reset to avoid duplicates)
 *  3. Import rows from Excel Sheet1
 *  4. Print summary (imported / skipped / duplicates)
 */
import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import XLSX from 'xlsx'
import { connectDatabase } from '../server/db.js'
import { Student } from '../server/models.js'
import {
  calculateFees,
  derivePaymentStatusFromFees,
  normalizeCurrency,
} from '../server/feeCalc.js'

const EXCEL_PATH = path.resolve('73 STUDENTS DATA.xlsx')
const BACKUP_DIR = path.resolve('server/seed/backups')
const SKIP_LOG_PATH = path.resolve('server/seed/backups/import-skipped.json')

const studentListFilter = {
  $or: [
    { universityCode: 'MSU' },
    { 'yearFees.0': { $exists: true } },
  ],
}

interface SkipRow {
  excelRow: number
  reason: string
  studentName?: string
  sdmId?: string
}

function normalizeSdmId(raw: string): string {
  const clean = String(raw || '').trim().replace(/^rus-sdm-/i, '')
  return clean ? `rus-sdm-${clean}` : ''
}

function cell(row: unknown[], idx: number): string {
  return String(row[idx] ?? '').trim()
}

function parseNumber(raw: string): number | null {
  if (raw === '' || raw == null) return null
  const cleaned = String(raw).replace(/,/g, '').trim()
  if (cleaned === '') return null
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : null
}

async function main() {
  if (!process.argv.includes('--confirm')) {
    console.error('Refusing to run without --confirm.')
    console.error('Usage: npm run import:students -- --confirm')
    process.exit(1)
  }

  if (!fs.existsSync(EXCEL_PATH)) {
    console.error(`Excel file not found: ${EXCEL_PATH}`)
    process.exit(1)
  }

  await connectDatabase()
  fs.mkdirSync(BACKUP_DIR, { recursive: true })

  const existing = await Student.find(studentListFilter).lean()
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backupPath = path.join(BACKUP_DIR, `students-backup-before-import-${timestamp}.json`)
  fs.writeFileSync(backupPath, JSON.stringify(existing, null, 2))
  console.log(`[import] Backed up ${existing.length} student(s) → ${backupPath}`)

  const deleteResult = await Student.deleteMany(studentListFilter)
  console.log(`[import] Wiped ${deleteResult.deletedCount} MSU student record(s)`)

  const wb = XLSX.readFile(EXCEL_PATH)
  const sheet = wb.Sheets[wb.SheetNames[0]]
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false }) as unknown[][]

  // Header is row index 2: S.No, Session, Course, Branch, Counsellor, Student Name, ...
  const header = (rows[2] || []).map(String)
  const expected = ['Session', 'Course', 'Branch', 'Counsellor', 'Student Name', 'Admission Type', 'SDM ID', 'Mode', 'Currency', 'Fixed', 'Received', 'Pending']
  for (const col of expected) {
    if (!header.includes(col)) {
      console.error(`[import] Missing expected column "${col}" in header row. Found:`, header)
      process.exit(1)
    }
  }

  const idx = {
    session: header.indexOf('Session'),
    course: header.indexOf('Course'),
    branch: header.indexOf('Branch'),
    counsellor: header.indexOf('Counsellor'),
    name: header.indexOf('Student Name'),
    admissionType: header.indexOf('Admission Type'),
    sdmId: header.indexOf('SDM ID'),
    mode: header.indexOf('Mode'),
    currency: header.indexOf('Currency'),
    fixed: header.indexOf('Fixed'),
    received: header.indexOf('Received'),
    pending: header.indexOf('Pending'),
    sno: header.indexOf('S.No.'),
  }

  const skipped: SkipRow[] = []
  const seenSdm = new Map<string, number>()
  const duplicates: Array<{ sdmId: string; excelRows: number[] }> = []
  const payloads: Record<string, unknown>[] = []

  for (let i = 3; i < rows.length; i++) {
    const row = rows[i] || []
    const excelRow = i + 1 // 1-based spreadsheet row
    const isBlank = row.every((c) => String(c ?? '').trim() === '')
    if (isBlank) continue

    const studentName = cell(row, idx.name)
    const sdmRaw = cell(row, idx.sdmId)
    const sdmId = normalizeSdmId(sdmRaw)

    if (!studentName && !sdmId) {
      skipped.push({ excelRow, reason: 'Missing Student Name and SDM ID' })
      continue
    }
    if (!studentName) {
      skipped.push({ excelRow, reason: 'Missing Student Name', sdmId: sdmRaw || undefined })
      continue
    }
    if (!sdmId) {
      skipped.push({ excelRow, reason: 'Missing SDM ID', studentName })
      continue
    }

    if (seenSdm.has(sdmId)) {
      const first = seenSdm.get(sdmId)!
      const existingDup = duplicates.find((d) => d.sdmId === sdmId)
      if (existingDup) existingDup.excelRows.push(excelRow)
      else duplicates.push({ sdmId, excelRows: [first, excelRow] })
      skipped.push({ excelRow, reason: `Duplicate SDM ID (first seen at row ${first})`, studentName, sdmId })
      continue
    }
    seenSdm.set(sdmId, excelRow)

    const fixedRaw = parseNumber(cell(row, idx.fixed))
    const receivedRaw = parseNumber(cell(row, idx.received))
    const fees = calculateFees(fixedRaw ?? 0, receivedRaw ?? 0)
    const currency = normalizeCurrency(cell(row, idx.currency))
    const session = cell(row, idx.session) || '2024-2030'
    const course = cell(row, idx.course) || 'MBBS'
    const branch = cell(row, idx.branch)
    const counsellor = cell(row, idx.counsellor)
    const admissionType = cell(row, idx.admissionType) || 'Fresh'
    const mode = cell(row, idx.mode) || 'Per Year'
    const paymentStatus = derivePaymentStatusFromFees(fees.fixed, fees.received, fees.pending)

    payloads.push({
      srNo: cell(row, idx.sno) || String(payloads.length + 1),
      sdmId,
      name: studentName,
      studentName,
      email: `${sdmRaw || 'student'}@ruseducation.in`,
      phone: '',
      contact: '',
      session,
      sessionId: session,
      course,
      yearOfStudy: course,
      branch,
      branchName: branch,
      counsellor,
      agentName: counsellor,
      admissionType,
      mode,
      packageType: mode,
      currency,
      university: 'Mari State University',
      universityId: 'mari-state-university',
      universityCode: 'MSU',
      academicFee: fees.fixed,
      hostelFee: 0,
      messCharges: 0,
      otherCharges: 0,
      totalFee: fees.fixed,
      paidFee: fees.received,
      pendingFee: fees.pending,
      paymentStatus,
      status: 'Studying',
      adminId: 'admin-1',
      remark: '',
      yearFees: [],
      installments: [],
      paymentHistory: [],
      feeRecords: [{
        id: `fee-${sdmId}-package`,
        feeType: 'Package',
        amount: fees.fixed,
        paid: fees.received,
        pending: fees.pending,
        dueDate: new Date().toISOString(),
        status: paymentStatus,
      }],
    })
  }

  if (payloads.length > 0) {
    await Student.insertMany(payloads)
  }

  fs.writeFileSync(SKIP_LOG_PATH, JSON.stringify({ skipped, duplicates }, null, 2))

  const finalCount = await Student.countDocuments(studentListFilter)
  console.log('\n========== IMPORT SUMMARY ==========')
  console.log(`Source: ${EXCEL_PATH}`)
  console.log(`Rows imported: ${payloads.length}`)
  console.log(`Rows skipped:  ${skipped.length}`)
  console.log(`Duplicates:    ${duplicates.length}`)
  console.log(`DB MSU count:  ${finalCount}`)
  if (skipped.length) {
    console.log('\nSkipped rows:')
    for (const s of skipped.slice(0, 20)) {
      console.log(`  row ${s.excelRow}: ${s.reason}${s.studentName ? ` (${s.studentName})` : ''}${s.sdmId ? ` [${s.sdmId}]` : ''}`)
    }
    if (skipped.length > 20) console.log(`  ... and ${skipped.length - 20} more`)
    console.log(`Full skip log: ${SKIP_LOG_PATH}`)
  }
  if (duplicates.length) {
    console.log('\nDuplicate SDM IDs:')
    for (const d of duplicates) console.log(`  ${d.sdmId} at rows ${d.excelRows.join(', ')}`)
  }
  console.log('====================================\n')

  if (finalCount === 0) {
    console.error('[import] FAILED: no students in database after import')
    process.exit(1)
  }

  console.log('[import] SUCCESS')
  process.exit(0)
}

main().catch((err) => {
  console.error('[import] error:', err.message)
  process.exit(1)
})
