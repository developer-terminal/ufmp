process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = 'test-jwt-secret-value-32chars-min!!'
process.env.JWT_EXPIRES_IN = '8h'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/unused-import-test'
process.env.CORS_ORIGIN = 'http://localhost:5173'

import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { parseStudyYear, parseProgram, resolveYearOfStudy } from './importYear.js'
import { resolveUniversity } from './importUniversities.js'
import { extractBulkErrors, importFromRows, assertDestructiveAllowed } from './studentImport.js'
import { readSpreadsheetRows, validateSpreadsheetRows } from './studentImportParse.js'
import path from 'node:path'
import fs from 'node:fs'

const HEADER = [
  'S.No.', 'Session', 'Course', 'Branch', 'Counsellor', 'Student Name', 'Admission Type',
  'SDM ID', 'Mode', 'Currency', 'Fixed', 'Received', 'Pending', 'Phone', 'Email', 'University', 'Year',
]

function sheet(rows: unknown[][]): unknown[][] {
  return [HEADER, ...rows]
}

function studentRow(overrides: Record<string, unknown> = {}): unknown[] {
  const data = {
    sno: '1',
    session: '2024-2030',
    course: 'MBBS',
    branch: 'Delhi',
    counsellor: 'Agent',
    name: 'Ada Student',
    admissionType: 'Fresh',
    sdmId: '14726',
    mode: 'Per Year',
    currency: 'USD',
    fixed: 1000,
    received: 200,
    pending: 800,
    phone: '9876543210',
    email: 'ada@test.local',
    university: 'MSU',
    year: '',
    ...overrides,
  }
  return HEADER.map((key) => {
    const map: Record<string, string> = {
      'S.No.': 'sno',
      Session: 'session',
      Course: 'course',
      Branch: 'branch',
      Counsellor: 'counsellor',
      'Student Name': 'name',
      'Admission Type': 'admissionType',
      'SDM ID': 'sdmId',
      Mode: 'mode',
      Currency: 'currency',
      Fixed: 'fixed',
      Received: 'received',
      Pending: 'pending',
      Phone: 'phone',
      Email: 'email',
      University: 'university',
      Year: 'year',
    }
    return data[map[key] as keyof typeof data]
  })
}

describe('Phase 3 import parsing', () => {
  it('normalizes year labels and keeps source course', () => {
    assert.equal(parseStudyYear('1st Year'), 1)
    assert.equal(parseStudyYear('Year 3'), 3)
    assert.equal(parseStudyYear('MBBS'), null)
    assert.equal(parseProgram('MBBS 1st Year'), 'MBBS')
    const derived = resolveYearOfStudy({ courseRaw: 'MBBS', sessionRaw: '2024-2030' })
    assert.equal(derived.ok, true)
    if (derived.ok) {
      assert.equal(derived.program, 'MBBS')
      assert.equal(derived.sourceCourse, 'MBBS')
      assert.match(derived.yearLabel, /Year$/)
      assert.ok(derived.currentYearOfStudy >= 1)
    }
  })

  it('rejects ambiguous universities instead of defaulting to MSU', () => {
    const unknown = resolveUniversity('State University')
    assert.equal(unknown.ok, false)
    const mari = resolveUniversity('Mari State University')
    assert.equal(mari.ok, true)
    if (mari.ok) assert.equal(mari.university.code, 'MARSU')
    const missing = resolveUniversity('')
    assert.equal(missing.ok, false)
  })

  it('detects duplicate SDM IDs in the spreadsheet', () => {
    const parsed = validateSpreadsheetRows(sheet([
      studentRow({ sdmId: '123', name: 'One' }),
      studentRow({ sdmId: 'RUS-SDM-123', name: 'Two', sno: '2' }),
    ]), { universityCode: 'MARSU' })
    assert.equal(parsed.valid.length, 1)
    assert.equal(parsed.duplicateSdmIds.length, 1)
    assert.equal(parsed.duplicateSdmIds[0].sdmId, 'rus-sdm-123')
  })

  it('does not invent credentials for empty phones', () => {
    const parsed = validateSpreadsheetRows(sheet([
      studentRow({ phone: '', email: '' }),
    ]), { universityCode: 'MARSU' })
    assert.equal(parsed.valid.length, 1)
    assert.equal(parsed.valid[0].phone, '')
    assert.equal(parsed.valid[0].email, '')
    assert.equal(parsed.valid[0].accountSetupRequired, true)
  })

  it('defaults empty branch and agent and allows a missing SDM ID', () => {
    const parsed = validateSpreadsheetRows(sheet([
      studentRow({ sdmId: '', branch: '', counsellor: '', name: 'No Ids Yet' }),
    ]), { universityCode: 'MARSU' })
    assert.equal(parsed.valid.length, 1)
    assert.equal(parsed.valid[0].sdmId, '')
    assert.equal(parsed.valid[0].branch, 'Other Branch')
    assert.equal(parsed.valid[0].counsellor, 'Other Agent')
  })

  it('maps common Excel fee-sheet headers and hyphenated columns', () => {
    const parsed = validateSpreadsheetRows([
      ['Full Name', 'SDM No', 'Total Fees', 'Amount Received', 'Due Amount', 'University Name', 'Admission Session', 'Current Year of Study', 'E-mail', 'Inst 1 Amount'],
      ['Priya Patel', '88002', '8000', '2000', '9999', 'Mari State University', '2024-2030', '1', 'priya@test.local', '2000'],
    ], {})
    assert.equal(parsed.valid.length, 1)
    const row = parsed.valid[0]
    assert.equal(row.name, 'Priya Patel')
    assert.equal(row.sdmId, 'rus-sdm-88002')
    assert.equal(row.fees.fixed, 8000)
    assert.equal(row.fees.received, 2000)
    assert.equal(row.fees.pending, 9999)
    assert.equal(row.university.code, 'MARSU')
    assert.equal(row.session, '2024-2030')
    assert.equal(row.enrollmentYearOfStudy, 1)
    assert.equal(row.email, 'priya@test.local')
    assert.equal(row.installments.length, 1)
    assert.equal(row.installments[0].amount, 2000)
    assert.equal(parsed.warnings.some((w) => w.message.includes('Pending')), true)
  })

  it('reads Pskov Batch Updated Details Tuition/Mess/OTAC due and paid columns', { skip: !fs.existsSync(path.resolve(process.cwd(), 'PSKOV Batch Updated Details.xlsx')) }, () => {
    const file = path.resolve(process.cwd(), 'PSKOV Batch Updated Details.xlsx')
    const parsed = validateSpreadsheetRows(readSpreadsheetRows(file), {
      universityCode: 'PSU',
      session: '2026-2032',
      year: '1',
      applyPlacement: true,
    })
    const bySdm = new Map(parsed.valid.map((row) => [row.sdmId.replace(/^rus-sdm-/i, ''), row]))
    const prachi = bySdm.get('21334')
    assert.ok(prachi)
    assert.equal(prachi.fees.fixed, 7500)
    assert.equal(prachi.fees.received, 7500)
    assert.equal(prachi.fees.pending, 0)
    assert.equal(prachi.messCharges, 1500)
    assert.equal(prachi.otac, 1500)
    assert.equal(prachi.messReceived, 1500)
    assert.equal(prachi.sheetPaidSplit, true)
    assert.equal(prachi.tuitionReceived, 4500)
    assert.equal(prachi.installments.length, 2)
    assert.equal(String(prachi.installments[0].retainBy || ''), 'Quick')
    assert.ok(Number(prachi.installments[0].amountUsd) > 4000)
    assert.ok(Number(prachi.installments[1].amountUsd) > 2000)

    const dadi = bySdm.get('21711')
    assert.ok(dadi)
    assert.equal(dadi.fees.fixed, 7500)
    assert.equal(dadi.fees.received, 6750)
    assert.equal(dadi.fees.pending, 750)
    assert.equal(dadi.messReceived, 750)
    assert.equal(dadi.otacReceived, 1500)

    const swaraj = bySdm.get('21402')
    assert.ok(swaraj)
    assert.equal(swaraj.fees.fixed, 23000)
    assert.equal(swaraj.fees.received, 13000)
    assert.equal(swaraj.fees.pending, 10000)
    assert.match(String(swaraj.mode), /package/i)

    const praphul = bySdm.get('22149')
    assert.ok(praphul)
    assert.equal(praphul.fees.fixed, 7500)
    assert.equal(praphul.fees.received, 7515)
    assert.equal(praphul.fees.pending, -15)
  })

  it('keeps a negative Fixed column as a credit and does not flip it for Total', () => {
    const parsed = validateSpreadsheetRows(sheet([
      studentRow({
        name: 'Neg Fixed',
        sdmId: '99001',
        email: 'negfixed@test.local',
        fixed: -1,
        received: 2,
        pending: -1,
      }),
    ]), { universityCode: 'MARSU' })
    assert.equal(parsed.valid.length, 1)
    assert.equal(parsed.valid[0].fees.fixed, -1)
    assert.equal(parsed.valid[0].fees.received, 2)
    assert.equal(parsed.valid[0].fees.pending, -1)
  })

  it('keeps a negative sheet Pending as excess even when Fixed is negative', () => {
    const parsed = validateSpreadsheetRows(sheet([
      studentRow({
        name: 'Orenburg Credit',
        sdmId: '18749',
        email: 'gauri@test.local',
        university: 'ORSMU',
        fixed: -232,
        received: 0,
        pending: -232,
      }),
    ]), { universityCode: 'ORSMU' })
    assert.equal(parsed.valid.length, 1)
    assert.equal(parsed.valid[0].fees.fixed, -232)
    assert.equal(parsed.valid[0].fees.received, 0)
    assert.equal(parsed.valid[0].fees.pending, -232)
  })

  it('applies selected university, session, and year to every row', () => {
    const parsed = validateSpreadsheetRows(sheet([
      studentRow({
        session: '',
        year: '',
        university: '',
        sdmId: '88001',
      }),
    ]), {
      universityCode: 'ORSMU',
      session: '2025-2031',
      year: '2',
      applyPlacement: true,
    })
    assert.equal(parsed.valid.length, 1)
    assert.equal(parsed.valid[0].university.code, 'ORSMU')
    assert.equal(parsed.valid[0].session, '2025-2031')
    assert.equal(parsed.valid[0].enrollmentYearOfStudy, 2)
    assert.equal(parsed.valid[0].yearLabel, '2nd Year')
  })

  it('extracts bulk write errors', () => {
    const errors = extractBulkErrors({ writeErrors: [{ errmsg: 'E11000 duplicate' }] })
    assert.deepEqual(errors, ['E11000 duplicate'])
  })

  it('refuses replace without the destructive gate', () => {
    assert.throws(
      () => assertDestructiveAllowed({ mode: 'replace', confirmDelete: 'yes' }),
      /disabled/,
    )
  })
})

describe('Phase 3 safe Excel student import', { timeout: 120_000 }, () => {
  let mongod: MongoMemoryServer
  let Student: typeof import('./models.js')['Student']
  let User: typeof import('./models.js')['User']
  let ImportRun: typeof import('./models.js')['ImportRun']

  before(async () => {
    mongod = await MongoMemoryServer.create()
    await mongoose.connect(mongod.getUri())
    ;({ Student, User, ImportRun } = await import('./models.js'))
  })

  after(async () => {
    await mongoose.disconnect()
    await mongod.stop()
  })

  async function reset() {
    await Student.deleteMany({})
    await User.deleteMany({})
    await ImportRun.deleteMany({})
  }

  it('dry-run performs zero writes', async () => {
    await reset()
    await Student.create({
      name: 'Existing',
      sdmId: 'rus-sdm-100',
      universityCode: 'MARSU',
      university: 'Mari State University',
    })
    const before = JSON.stringify(await Student.find({}).lean())
    const report = await importFromRows(sheet([studentRow({ sdmId: '200', name: 'New' })]), {
      mode: 'dry-run',
      universityCode: 'MARSU',
      sourceFileName: 'dry.xlsx',
    })
    assert.equal(report.dryRun, true)
    assert.equal(report.inserted, 1)
    assert.equal(report.deleted, 0)
    assert.equal(await Student.countDocuments(), 1)
    assert.equal(JSON.stringify(await Student.find({}).lean()), before)
    assert.equal(await ImportRun.countDocuments(), 0)
    assert.equal(await User.countDocuments(), 0)
  })

  it('normal import does not delete unrelated students', async () => {
    await reset()
    await Student.create({
      name: 'OSMU Student',
      sdmId: 'rus-sdm-90002',
      universityCode: 'OSMU',
      university: 'Orenburg State Medical University',
      yearFees: [{ academicYear: '2025-26', tuitionFixed: 1 }],
    })
    const report = await importFromRows(sheet([studentRow({ sdmId: '14726', university: 'MSU' })]), {
      mode: 'upsert',
      universityCode: 'MARSU',
      sourceFileName: 'msu.xlsx',
    })
    assert.equal(report.inserted, 1)
    assert.equal(report.deleted, 0)
    assert.equal(await Student.countDocuments({ universityCode: 'OSMU' }), 1)
    assert.equal(await Student.countDocuments({ 'yearFees.0': { $exists: true } }), 1)
    assert.equal(await Student.countDocuments({ universityCode: 'MARSU' }), 1)
  })

  it('repeated import is idempotent', async () => {
    await reset()
    const rows = sheet([studentRow({ sdmId: '555', name: 'Same Person', fixed: 1500, received: 500 })])
    const first = await importFromRows(rows, { mode: 'upsert', universityCode: 'MARSU', sourceFileName: 'once.xlsx' })
    const second = await importFromRows(rows, { mode: 'upsert', universityCode: 'MARSU', sourceFileName: 'once.xlsx' })
    assert.equal(first.inserted, 1)
    assert.equal(second.inserted, 0)
    assert.equal(second.updated, 0)
    assert.equal(second.unchanged, 1)
    assert.equal(await Student.countDocuments(), 1)
  })

  it('duplicate SDM IDs are handled without creating two records', async () => {
    await reset()
    const report = await importFromRows(sheet([
      studentRow({ sdmId: '123', name: 'First' }),
      studentRow({ sdmId: 'rus-sdm-123', name: 'Second', sno: '2' }),
    ]), { mode: 'upsert', universityCode: 'MARSU', sourceFileName: 'dupes.xlsx' })
    assert.equal(report.duplicate, 1)
    assert.equal(report.inserted, 1)
    assert.equal(await Student.countDocuments({ sdmId: 'rus-sdm-123' }), 1)
    const doc = await Student.findOne({ sdmId: 'rus-sdm-123' }).lean()
    assert.equal(doc?.name, 'First')
  })

  it('invalid rows do not corrupt existing records', async () => {
    await reset()
    await Student.create({
      name: 'Keep Me',
      sdmId: 'rus-sdm-777',
      universityCode: 'MARSU',
      totalFee: 9000,
      paidFee: 1000,
      pendingFee: 8000,
    })
    const report = await importFromRows(sheet([
      studentRow({ sdmId: '777', name: 'Keep Me', fixed: 'not-a-number' }),
    ]), { mode: 'upsert', universityCode: 'MARSU', sourceFileName: 'bad.xlsx' })
    assert.equal(report.invalid, 1)
    assert.equal(report.updated, 0)
    const doc = await Student.findOne({ sdmId: 'rus-sdm-777' }).lean()
    assert.equal(doc?.name, 'Keep Me')
    assert.equal(doc?.totalFee, 9000)
  })

  it('MSU records are not reassigned to another university', async () => {
    await reset()
    await Student.create({
      name: 'MSU Student',
      sdmId: 'rus-sdm-14726',
      universityCode: 'MARSU',
      university: 'Mari State University',
    })
    const report = await importFromRows(sheet([
      studentRow({ sdmId: '14726', name: 'MSU Student', university: 'OSMU', email: 'new@test.local', phone: '9999999999' }),
    ]), { mode: 'upsert', sourceFileName: 'reassign.xlsx' })
    assert.equal(report.conflicts.length, 1)
    assert.equal(await Student.countDocuments({ sdmId: 'rus-sdm-14726' }), 1)
    const doc = await Student.findOne({ sdmId: 'rus-sdm-14726' }).lean()
    assert.equal(doc?.universityCode, 'MARSU')
    assert.equal(doc?.name, 'MSU Student')
    assert.equal(doc?.phone, '9999999999')
  })

  it('fills only missing portal fields and never duplicates an SDM', async () => {
    await reset()
    await Student.create({
      name: 'Portal Name',
      sdmId: 'rus-sdm-14726',
      universityCode: 'MARSU',
      university: 'Mari State University',
      email: 'portal@test.local',
      totalFee: 9000,
      paidFee: 1000,
      pendingFee: 8000,
    })
    const report = await importFromRows(sheet([
      studentRow({
        sdmId: '14726',
        name: 'File Name',
        email: 'file@test.local',
        phone: '9811111111',
        fixed: 1500,
        received: 200,
      }),
    ]), { mode: 'upsert', universityCode: 'MARSU', sourceFileName: 'merge.xlsx' })
    assert.equal(report.inserted, 0)
    assert.equal(report.updated, 1)
    assert.equal(await Student.countDocuments({ sdmId: 'rus-sdm-14726' }), 1)
    const doc = await Student.findOne({ sdmId: 'rus-sdm-14726' }).lean()
    assert.equal(doc?.name, 'Portal Name')
    assert.equal(doc?.email, 'portal@test.local')
    assert.equal(doc?.phone, '9811111111')
    assert.equal(doc?.totalFee, 9000)
    assert.equal(doc?.paidFee, 1000)
  })

  it('generates unique SDM IDs and fills empty branch/agent', async () => {
    await reset()
    const report = await importFromRows(sheet([
      studentRow({ sdmId: '', branch: '', counsellor: '', name: 'Auto One' }),
      studentRow({ sdmId: '', branch: '', counsellor: '', name: 'Auto Two', sno: '2' }),
    ]), { mode: 'upsert', universityCode: 'MARSU', sourceFileName: 'auto-sdm.xlsx' })
    assert.equal(report.inserted, 2)
    assert.equal(await Student.countDocuments(), 2)
    const docs = await Student.find({}).sort({ name: 1 }).lean()
    assert.match(String(docs[0].sdmId), /^rus-marsu-\d+$/)
    assert.match(String(docs[1].sdmId), /^rus-marsu-\d+$/)
    assert.notEqual(docs[0].sdmId, docs[1].sdmId)
    assert.equal(docs[0].branch, 'Other Branch')
    assert.equal(docs[0].counsellor, 'Other Agent')
    assert.ok(report.warnings.some((w) => /assigned RUS-MARSU-/i.test(w.message)))
  })

  it('missing phones do not create insecure credentials', async () => {
    await reset()
    const report = await importFromRows(sheet([
      studentRow({ sdmId: '888', phone: '', email: '' }),
    ]), { mode: 'upsert', universityCode: 'MARSU', sourceFileName: 'nophone.xlsx' })
    assert.equal(report.accountSetupRequired, 1)
    assert.equal(report.usersCreated, 0)
    assert.equal(await User.countDocuments(), 0)
    const doc = await Student.findOne({ sdmId: 'rus-sdm-888' }).lean()
    assert.equal(doc?.phone, '')
    assert.equal(doc?.accountSetupRequired, true)
    assert.equal(doc?.email, '')
  })

  it('imported year/course maps onto year-of-study fields', async () => {
    await reset()
    await importFromRows(sheet([
      studentRow({ sdmId: '321', course: 'MBBS', year: '2nd Year', session: '2024-2030' }),
    ]), { mode: 'upsert', universityCode: 'MARSU', sourceFileName: 'year.xlsx' })
    const doc = await Student.findOne({ sdmId: 'rus-sdm-321' }).lean() as Record<string, unknown>
    assert.equal(doc.yearOfStudy, '2nd Year')
    assert.equal(doc.course, '2nd Year')
    assert.equal(doc.currentYearOfStudy, 2)
    assert.equal(doc.program, 'MBBS')
    assert.equal(doc.sourceCourse, 'MBBS')
    assert.equal(doc.sourceYearOfStudy, '2nd Year')
  })

  it('6,000-row import works within reasonable memory', async () => {
    await reset()
    const rows: unknown[][] = []
    for (let i = 1; i <= 6000; i++) {
      rows.push(studentRow({
        sno: String(i),
        sdmId: String(20000 + i),
        name: `Student ${i}`,
        phone: i % 7 === 0 ? '' : '9876543210',
      }))
    }
    const before = process.memoryUsage().heapUsed
    const report = await importFromRows(sheet(rows), {
      mode: 'upsert',
      universityCode: 'MARSU',
      sourceFileName: '6k.xlsx',
      batchSize: 500,
    })
    const used = process.memoryUsage().heapUsed - before
    assert.equal(report.inserted, 6000)
    assert.equal(await Student.countDocuments(), 6000)
    assert.ok(used < 400 * 1024 * 1024, `memory delta ${used}`)
  })

  it('batch failures are reported correctly', async () => {
    await reset()
    const original = Student.bulkWrite.bind(Student)
    Student.bulkWrite = (async () => {
      const err = Object.assign(new Error('simulated batch failure'), {
        writeErrors: [{ errmsg: 'simulated batch failure' }],
      })
      throw err
    }) as typeof Student.bulkWrite
    try {
      const report = await importFromRows(sheet([studentRow({ sdmId: '999' })]), {
        mode: 'upsert',
        universityCode: 'MARSU',
        sourceFileName: 'fail.xlsx',
      })
      assert.equal(report.failed >= 1, true)
      assert.equal(report.errors.some((item) => item.includes('simulated batch failure')), true)
    } finally {
      Student.bulkWrite = original
    }
  })

  it('replace without confirmation cannot wipe students', async () => {
    await reset()
    await Student.create({ name: 'Keep', sdmId: 'rus-sdm-1', universityCode: 'MARSU' })
    await assert.rejects(
      () => importFromRows(sheet([studentRow()]), {
        mode: 'replace',
        universityCode: 'MARSU',
        sourceFileName: 'wipe.xlsx',
      }),
      /disabled/,
    )
    assert.equal(await Student.countDocuments({ universityCode: 'MARSU' }), 1)
  })
})
