import fs from 'node:fs'
import path from 'node:path'
import { Student, ImportRun, ActivityLog } from './models.js'
import { canonicalSdmId, assignMissingSdmIds } from './sdmId.js'
import { expandUniversityCodes, getUniversityByCode } from './importUniversities.js'
import {
  readSpreadsheetBuffer,
  readSpreadsheetRows,
  validateSpreadsheetRows,
  type ImportIssue,
  type ImportWarning,
  type ValidatedStudentRow,
} from './studentImportParse.js'
import { applySheetPaidSplitPatch, mergeIncomingIntoExisting } from './importMerge.js'
import { convertSheetInstallmentToUsd, normalizeInstallments } from './feeModel.js'
import { resolveComponentReceived } from './feeAddOns.js'

export const DESTRUCTIVE_CONFIRMATION = 'DELETE-STUDENTS'
export const DEFAULT_BATCH_SIZE = 500

export type ImportMode = 'dry-run' | 'upsert' | 'insert-only' | 'replace'

export type ImportOptions = {
  mode: ImportMode
  dryRun?: boolean
  universityCode?: string
  session?: string
  year?: string
  applyPlacement?: boolean
  sheet?: string | number
  batchSize?: number
  actor?: string
  actorEmail?: string
  allowDestructive?: boolean
  confirmDelete?: string
  sourceFileName?: string
  now?: Date
}

export type PlannedChange = {
  action: 'insert' | 'update' | 'unchanged' | 'skip'
  excelRow: number
  sdmId: string
  name: string
  reason?: string
}

export type ImportReport = {
  dryRun: boolean
  mode: ImportMode
  sourceFileName: string
  universityCode: string
  startedAt: string
  finishedAt: string
  durationMs: number
  rowsRead: number
  inserted: number
  updated: number
  unchanged: number
  skipped: number
  invalid: number
  duplicate: number
  failed: number
  deleted: number
  wouldDelete: number
  missingRequired: ImportIssue[]
  invalidRows: ImportIssue[]
  duplicateSdmIds: Array<{ sdmId: string; excelRows: number[] }>
  conflicts: ImportIssue[]
  warnings: ImportWarning[]
  wouldChange: PlannedChange[]
  errors: string[]
  accountSetupRequired: number
  usersCreated: number
}

type ExistingStudent = Record<string, unknown> & {
  _id: unknown
  sdmId?: string
  universityCode?: string
}

export function assertDestructiveAllowed(options: ImportOptions) {
  if (options.mode !== 'replace') return
  if (options.allowDestructive !== true && process.env.IMPORT_ALLOW_DESTRUCTIVE !== 'true') {
    throw new Error('Replace mode is disabled. Set IMPORT_ALLOW_DESTRUCTIVE=true and pass --confirm-delete=DELETE-STUDENTS.')
  }
  if (options.confirmDelete !== DESTRUCTIVE_CONFIRMATION) {
    throw new Error(`Replace mode requires --confirm-delete=${DESTRUCTIVE_CONFIRMATION}`)
  }
  if (!options.universityCode) {
    throw new Error('Replace mode requires --university-code so it cannot wipe every student.')
  }
  if (!getUniversityByCode(options.universityCode)) {
    throw new Error(`Unknown --university-code "${options.universityCode}"`)
  }
}

function emptyReport(partial: Partial<ImportReport> & Pick<ImportReport, 'mode' | 'sourceFileName' | 'startedAt'>): ImportReport {
  return {
    dryRun: partial.mode === 'dry-run',
    universityCode: '',
    finishedAt: '',
    durationMs: 0,
    rowsRead: 0,
    inserted: 0,
    updated: 0,
    unchanged: 0,
    skipped: 0,
    invalid: 0,
    duplicate: 0,
    failed: 0,
    deleted: 0,
    wouldDelete: 0,
    missingRequired: [],
    invalidRows: [],
    duplicateSdmIds: [],
    conflicts: [],
    warnings: [],
    wouldChange: [],
    errors: [],
    accountSetupRequired: 0,
    usersCreated: 0,
    ...partial,
  }
}

function isUnchanged(row: ValidatedStudentRow, existing: ExistingStudent): boolean {
  return Object.keys(toUpdatePatch(row, existing)).length === 0
}

export function toInsertDocument(row: ValidatedStudentRow): Record<string, unknown> {
  const installments = normalizeInstallments(
    (row.installments || []).map((inst) => convertSheetInstallmentToUsd(inst)),
    row.currency,
    { totalDue: row.fees.fixed, sheetAmountsAreInr: row.currency === 'INR' },
  )
  const messDue = row.messOptedIn ? Number(row.messCharges || 0) : 0
  const otacDue = row.otacOptedIn ? Number(row.otac || 0) : 0
  const split = row.sheetPaidSplit
    ? {
        mess: Math.round(Number(row.messReceived || 0)),
        otac: Math.round(Number(row.otacReceived || 0)),
        tuition: Math.round(Number(
          row.tuitionReceived != null
            ? row.tuitionReceived
            : Number(row.fees.received || 0) - Number(row.messReceived || 0) - Number(row.otacReceived || 0),
        )),
      }
    : resolveComponentReceived({
        installments,
        totalReceived: row.fees.received,
        messDue,
        otacDue,
        currency: row.currency,
      })
  return {
    srNo: row.srNo,
    sdmId: row.sdmId,
    name: row.name,
    studentName: row.name,
    email: row.email,
    phone: row.phone,
    contact: row.phone,
    session: row.session,
    sessionId: row.session,
    program: row.program,
    sourceCourse: row.sourceCourse,
    sourceYearOfStudy: row.sourceYearOfStudy,
    course: row.yearLabel,
    yearOfStudy: row.yearLabel,
    enrollmentYearOfStudy: row.enrollmentYearOfStudy,
    currentYearOfStudy: row.currentYearOfStudy,
    yearManualOverride: row.yearManualOverride,
    branch: row.branch,
    branchName: row.branch,
    counsellor: row.counsellor,
    agentName: row.counsellor,
    admissionType: row.admissionType,
    mode: row.mode,
    packageType: row.mode,
    currency: row.currency,
    university: row.university.name,
    universityId: row.university.id,
    universityCode: row.university.code,
    academicFee: Math.max(0, row.fees.fixed - (row.messCharges || 0) - (row.otac || 0) - Number(row.hostelFee || 0)),
    hostelFee: Number(row.hostelFee || 0),
    messCharges: row.messCharges || 0,
    messOptedIn: Boolean(row.messOptedIn),
    messReceived: split.mess,
    messPending: messDue - split.mess,
    otac: row.otac || 0,
    otacOptedIn: Boolean(row.otacOptedIn),
    otacReceived: split.otac,
    otacPending: otacDue - split.otac,
    tuitionReceived: split.tuition,
    tuitionPending: Math.max(0, row.fees.fixed - (row.messCharges || 0) - (row.otac || 0) - Number(row.hostelFee || 0)) - split.tuition,
    otherCharges: row.otac || 0,
    totalFee: row.fees.fixed,
    paidFee: row.fees.received,
    pendingFee: row.fees.pending,
    paymentStatus: row.paymentStatus,
    status: 'Studying',
    accountSetupRequired: row.accountSetupRequired,
    remark: '',
    installments,
    paymentHistory: installments,
    feeRecords: [{
      id: `fee-${row.sdmId}-package`,
      feeType: 'Package',
      amount: row.fees.fixed,
      paid: row.fees.received,
      pending: row.fees.pending,
      dueDate: new Date().toISOString(),
      status: row.paymentStatus,
    }],
  }
}

export function toUpdatePatch(row: ValidatedStudentRow, existing: ExistingStudent): Record<string, unknown> {
  const incoming = toInsertDocument(row)
  return {
    ...mergeIncomingIntoExisting(existing, incoming),
    ...applySheetPaidSplitPatch(existing, incoming, row.sheetPaidSplit),
  }
}

async function loadExistingBySdm(sdmIds: string[]): Promise<Map<string, ExistingStudent>> {
  const found = new Map<string, ExistingStudent>()
  for (let i = 0; i < sdmIds.length; i += 1000) {
    const chunk = sdmIds.slice(i, i + 1000)
    const bare = chunk.map((id) => id.replace(/^rus-sdm-/i, ''))
    const docs = await Student.find({
      $or: [
        { sdmId: { $in: chunk } },
        { sdmId: { $in: bare } },
      ],
    }).lean()
    for (const doc of docs as ExistingStudent[]) {
      const key = canonicalSdmId(String(doc.sdmId || ''))
      if (key) found.set(key, doc)
    }
  }
  return found
}

export function extractBulkErrors(err: unknown): string[] {
  const anyErr = err as {
    message?: string
    writeErrors?: Array<{ errmsg?: string }>
    result?: { getWriteErrors?: () => Array<{ errmsg?: string }> }
  }
  const writeErrors = anyErr.writeErrors || anyErr.result?.getWriteErrors?.() || []
  const errors = writeErrors.map((item) => item.errmsg || 'bulk write error')
  if (errors.length === 0 && anyErr.message) errors.push(anyErr.message)
  return errors
}

async function writeAudit(report: ImportReport, options: ImportOptions) {
  if (options.dryRun || options.mode === 'dry-run') return
  const actor = options.actor || process.env.IMPORT_ACTOR || 'cli'
  const actorEmail = options.actorEmail || process.env.IMPORT_ACTOR_EMAIL || 'cli@import.local'
  await ImportRun.create({
    startedBy: actor,
    startedByEmail: actorEmail,
    startedAt: report.startedAt,
    finishedAt: report.finishedAt,
    durationMs: report.durationMs,
    sourceFileName: report.sourceFileName,
    mode: report.mode,
    universityCode: report.universityCode,
    rows: report.rowsRead,
    inserted: report.inserted,
    updated: report.updated,
    skipped: report.skipped,
    invalid: report.invalid,
    duplicate: report.duplicate,
    unchanged: report.unchanged,
    failed: report.failed,
    deleted: report.deleted,
  }).catch((err: Error) => {
    console.warn('[import] import audit row not written:', err.message)
  })
  await ActivityLog.create({
    id: `import-${Date.now()}`,
    adminName: actor,
    adminEmail: actorEmail,
    action: 'STUDENT_IMPORT',
    description: `${report.mode} ${report.sourceFileName}: inserted=${report.inserted} updated=${report.updated} skipped=${report.skipped} invalid=${report.invalid} failed=${report.failed} durationMs=${report.durationMs}`,
    timestamp: report.finishedAt,
  }).catch((err: Error) => {
    console.warn('[import] activity log not written:', err.message)
  })
}

type Planned = {
  inserts: ValidatedStudentRow[]
  updates: Array<{ row: ValidatedStudentRow; existing: ExistingStudent }>
  conflicts: ImportIssue[]
  wouldChange: PlannedChange[]
  unchanged: number
  skipped: number
}

function planRows(
  parsed: ReturnType<typeof validateSpreadsheetRows>,
  existing: Map<string, ExistingStudent>,
  mode: ImportMode,
): Planned {
  const inserts: ValidatedStudentRow[] = []
  const updates: Array<{ row: ValidatedStudentRow; existing: ExistingStudent }> = []
  const conflicts: ImportIssue[] = []
  const wouldChange: PlannedChange[] = []
  let unchanged = 0
  let skipped = parsed.invalidRows.length

  for (const row of parsed.valid) {
    const current = existing.get(row.sdmId)
    if (!current) {
      inserts.push(row)
      wouldChange.push({ action: 'insert', excelRow: row.excelRow, sdmId: row.sdmId, name: row.name })
      continue
    }
    if (current.universityCode && current.universityCode !== row.university.code) {
      conflicts.push({
        excelRow: row.excelRow,
        sdmId: row.sdmId,
        studentName: row.name,
        reason: `SDM already belongs to ${current.universityCode}; university from file ignored`,
      })
    }
    if (mode === 'insert-only') {
      skipped += 1
      wouldChange.push({ action: 'skip', excelRow: row.excelRow, sdmId: row.sdmId, name: row.name, reason: 'already exists' })
      continue
    }
    if (isUnchanged(row, current)) {
      unchanged += 1
      wouldChange.push({ action: 'unchanged', excelRow: row.excelRow, sdmId: row.sdmId, name: row.name })
      continue
    }
    updates.push({ row, existing: current })
    wouldChange.push({ action: 'update', excelRow: row.excelRow, sdmId: row.sdmId, name: row.name })
  }

  return { inserts, updates, conflicts, wouldChange, unchanged, skipped }
}

export async function importFromRows(rows: unknown[][], options: ImportOptions): Promise<ImportReport> {
  const started = options.now || new Date()
  const sourceFileName = options.sourceFileName || 'workbook.xlsx'
  const batchSize = Math.max(50, options.batchSize || DEFAULT_BATCH_SIZE)
  const plan: Exclude<ImportMode, 'dry-run'> = options.mode === 'dry-run' ? 'upsert' : options.mode
  const dryRun = options.mode === 'dry-run' || options.dryRun === true
  if (plan === 'replace' && !dryRun) assertDestructiveAllowed({ ...options, mode: 'replace' })
  if (plan === 'replace' && dryRun) {
    if (!options.universityCode) {
      throw new Error('Replace dry-run requires --university-code')
    }
  }

  const parsed = validateSpreadsheetRows(rows, {
    universityCode: options.universityCode,
    session: options.session,
    year: options.year,
    applyPlacement: options.applyPlacement,
  })
  const generated = await assignMissingSdmIds(parsed.valid)
  for (const item of generated) {
    const row = parsed.valid[item.index]
    parsed.warnings.push({
      excelRow: row.excelRow,
      message: `SDM ID was empty; assigned ${item.sdmId.toUpperCase()}`,
    })
  }
  const existing = await loadExistingBySdm(parsed.valid.map((row) => row.sdmId).filter(Boolean))
  const planned = planRows(parsed, existing, plan)

  const universityCode = options.universityCode
    || [...new Set(parsed.valid.map((row) => row.university.code))].join(',')
    || ''

  const report = emptyReport({
    mode: dryRun ? 'dry-run' : plan,
    dryRun,
    sourceFileName,
    startedAt: started.toISOString(),
    universityCode,
    rowsRead: parsed.rowsRead,
    inserted: dryRun && plan !== 'replace' ? planned.inserts.length : 0,
    updated: dryRun && plan !== 'replace' ? planned.updates.length : 0,
    unchanged: planned.unchanged,
    skipped: planned.skipped,
    invalid: parsed.invalidRows.length,
    duplicate: parsed.duplicateSdmIds.reduce((sum, item) => sum + item.excelRows.length - 1, 0),
    missingRequired: parsed.missingRequired,
    invalidRows: parsed.invalidRows,
    duplicateSdmIds: parsed.duplicateSdmIds,
    conflicts: planned.conflicts,
    warnings: parsed.warnings,
    wouldChange: planned.wouldChange.slice(0, 100),
    accountSetupRequired: parsed.valid.filter((row) => row.accountSetupRequired).length,
  })

  if (plan === 'replace') {
    const scopeCodes = expandUniversityCodes([options.universityCode])
    report.wouldDelete = await Student.countDocuments({ universityCode: { $in: scopeCodes } })
    const replaceInserts = parsed.valid.filter((row) => {
      const current = existing.get(row.sdmId)
      return !(current && current.universityCode && !scopeCodes.includes(String(current.universityCode).toUpperCase()))
    })
    report.inserted = replaceInserts.length
    report.updated = 0
    report.unchanged = 0
    report.wouldChange = replaceInserts.slice(0, 100).map((row) => ({
      action: 'insert',
      excelRow: row.excelRow,
      sdmId: row.sdmId,
      name: row.name,
    }))
  }

  if (dryRun) {
    const finished = new Date()
    report.finishedAt = finished.toISOString()
    report.durationMs = finished.getTime() - started.getTime()
    return report
  }

  let inserted = 0
  let updated = 0
  let failed = 0
  let deleted = 0
  const errors: string[] = []
  let inserts = planned.inserts
  let updates = planned.updates

  if (plan === 'replace') {
    const scopeCodes = expandUniversityCodes([options.universityCode])
    const del = await Student.deleteMany({ universityCode: { $in: scopeCodes } })
    deleted = del.deletedCount || 0
    inserts = []
    updates = []
    for (const row of parsed.valid) {
      const current = existing.get(row.sdmId)
      if (current && current.universityCode && !scopeCodes.includes(String(current.universityCode).toUpperCase())) continue
      inserts.push(row)
    }
  }

  for (let i = 0; i < inserts.length; i += batchSize) {
    const chunk = inserts.slice(i, i + batchSize)
    try {
      const result = await Student.bulkWrite(
        chunk.map((row) => ({ insertOne: { document: toInsertDocument(row) } })),
        { ordered: false },
      )
      inserted += result.insertedCount || chunk.length
    } catch (err) {
      const batchErrors = extractBulkErrors(err)
      errors.push(...batchErrors)
      failed += Math.max(batchErrors.length, 1)
      const partial = err as { result?: { insertedCount?: number } }
      inserted += partial.result?.insertedCount || 0
    }
    console.log(`[import] insert ${Math.min(i + chunk.length, inserts.length)}/${inserts.length}`)
  }

  if (plan === 'upsert') {
    for (let i = 0; i < updates.length; i += batchSize) {
      const chunk = updates.slice(i, i + batchSize)
      try {
        const result = await Student.bulkWrite(
          chunk.map(({ row, existing: doc }) => ({
            updateOne: { filter: { _id: doc._id }, update: { $set: toUpdatePatch(row, doc) } },
          })),
          { ordered: false },
        )
        updated += result.modifiedCount || chunk.length
      } catch (err) {
        const batchErrors = extractBulkErrors(err)
        errors.push(...batchErrors)
        failed += Math.max(batchErrors.length, 1)
        const partial = err as { result?: { modifiedCount?: number } }
        updated += partial.result?.modifiedCount || 0
      }
      console.log(`[import] update ${Math.min(i + chunk.length, updates.length)}/${updates.length}`)
    }
  }

  const finished = new Date()
  report.inserted = inserted
  report.updated = updated
  report.failed = failed
  report.deleted = deleted
  report.errors = errors
  report.usersCreated = 0
  report.finishedAt = finished.toISOString()
  report.durationMs = finished.getTime() - started.getTime()
  await writeAudit(report, { ...options, mode: plan, dryRun: false })
  return report
}

export async function importStudentsFromBuffer(
  buffer: Buffer,
  options: ImportOptions,
): Promise<ImportReport> {
  const rows = readSpreadsheetBuffer(buffer, options.sourceFileName, options.sheet)
  return importFromRows(rows, options)
}

export async function importStudentsFromFile(
  filePath: string,
  options: ImportOptions,
): Promise<ImportReport> {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Excel file not found: ${filePath}`)
  }
  const rows = readSpreadsheetRows(filePath, options.sheet)
  return importFromRows(rows, {
    ...options,
    sourceFileName: options.sourceFileName || path.basename(filePath),
  })
}

export { readSpreadsheetRows, validateSpreadsheetRows }
export type { ImportIssue, ImportWarning, ValidatedStudentRow }
