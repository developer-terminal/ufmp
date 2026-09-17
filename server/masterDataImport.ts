/**
 * Master Data import — full student profile + fee ledger + year fees + payments.
 * Usage from API: importMasterDataFromBuffer(buffer, options)
 */
import mongoose from 'mongoose'
import { Student, Payment, ImportRun, ActivityLog } from './models.js'
import { canonicalSdmId, assignMissingSdmIds, defaultImportBranch, defaultImportAgent } from './sdmId.js'
import { getUniversityByCode, resolveUniversity } from './importUniversities.js'
import { resolveYearOfStudy } from './importYear.js'
import {
  calculateFees,
  derivePaymentStatusFromFees,
  resolveImportedFees,
  normalizeCurrency,
  type SupportedCurrency,
} from './feeCalc.js'
import { convertSheetInstallmentToUsd, normalizeInstallments } from './feeModel.js'
import { resolveComponentReceived } from './feeAddOns.js'
import { applySheetPaidSplitPatch, mergeIncomingIntoExisting, mergeInstallments } from './importMerge.js'
import {
  findComponentFeeColumns,
  findNamedAddOnColumns,
  headerKey,
  parsePskovPaymentGroups,
  readSpreadsheetBuffer,
  resolveRowAddOnComponents,
  type ImportIssue,
  type ImportWarning,
} from './studentImportParse.js'

export const NOT_AVAILABLE = 'Not Available'

function textOrNA(value?: string | null): string {
  const v = String(value ?? '').trim()
  return v ? v : NOT_AVAILABLE
}

export type MasterImportOptions = {
  dryRun?: boolean
  /** Optional defaults when a CSV cell is blank. */
  universityCode?: string
  session?: string
  year?: string
  sourceFileName?: string
  actor?: string
  actorEmail?: string
  actorId?: string
  fromIndex?: number
  limit?: number
}

export type MasterImportReport = {
  dryRun: boolean
  sourceFileName: string
  startedAt: string
  finishedAt: string
  durationMs: number
  rowsRead: number
  inserted: number
  updated: number
  skipped: number
  invalid: number
  failed: number
  paymentsSynced: number
  invalidRows: ImportIssue[]
  warnings: ImportWarning[]
  errors: string[]
  nextIndex?: number
  hasMore?: boolean
  totalValid?: number
}

type YearFeeRow = {
  academicYear: string
  tuitionFixed: number
  tuitionReceived: number
  tuitionPending: number
  hostelFixed: number
  hostelReceived: number
  hostelPending: number
  messFixed: number
  messReceived: number
  messPending: number
  otacFixed: number
  otacReceived: number
  otacPending: number
  combinedFixed: number
  combinedReceived: number
  combinedPending: number
  refund: number
}

type MasterRow = {
  excelRow: number
  sdmId: string
  name: string
  email: string
  phone: string
  passportNumber: string
  address: string
  state: string
  city: string
  pinCode: string
  fatherName: string
  fatherPhone: string
  fatherEmail: string
  motherName: string
  motherPhone: string
  motherEmail: string
  guardianName: string
  guardianPhone: string
  guardianRelation: string
  session: string
  program: string
  sourceCourse: string
  sourceYearOfStudy: string
  yearLabel: string
  enrollmentYearOfStudy: number
  currentYearOfStudy: number
  yearManualOverride: number | null
  branch: string
  counsellor: string
  admissionType: string
  mode: string
  currency: SupportedCurrency
  status: string
  remark: string
  hostelBlock: string
  hostelRoom: string
  srNo: string
  university: { id: string; code: string; name: string }
  fees: { fixed: number; received: number; pending: number }
  hostelFee: number
  messCharges: number
  otherCharges: number
  messOptedIn: boolean
  otacOptedIn: boolean
  otac: number
  messReceived?: number
  messPending?: number
  otacReceived?: number
  otacPending?: number
  tuitionReceived?: number
  sheetPaidSplit?: boolean
  addonUpdate?: boolean
  paymentStatus: 'paid' | 'pending' | 'partial' | 'overdue'
  installments: Array<Record<string, unknown>>
  yearFees: YearFeeRow[]
  warnings: string[]
}

function cell(row: unknown[], idx: number | undefined): string {
  if (idx == null || idx < 0) return ''
  return String(row[idx] ?? '').trim()
}

function parseNumber(raw: string): { empty: true } | { ok: true; value: number } | { ok: false; error: string } {
  if (raw === '' || raw == null) return { empty: true }
  const cleaned = String(raw).replace(/,/g, '').trim()
  if (cleaned === '') return { empty: true }
  const n = Number(cleaned)
  if (!Number.isFinite(n)) return { ok: false, error: `Not a number: "${raw}"` }
  return { ok: true, value: n }
}

function buildHeaderMap(header: string[]): Map<string, number> {
  const map = new Map<string, number>()
  header.forEach((value, index) => {
    const key = headerKey(value)
    if (key && !map.has(key)) map.set(key, index)
  })
  return map
}

function pick(map: Map<string, number>, row: unknown[], ...aliases: string[]): string {
  for (const alias of aliases) {
    const idx = map.get(headerKey(alias))
    if (idx != null) {
      const value = cell(row, idx)
      if (value) return value
    }
  }
  return ''
}

function findMasterHeaderRow(rows: unknown[][]): { headerIndex: number; map: Map<string, number>; header: string[] } {
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const header = (rows[i] || []).map(String)
    const map = buildHeaderMap(header)
    const hasSdm = map.has('sdm id') || map.has('sdmid') || map.has('sdm') || map.has('student id')
    const hasName = map.has('student name') || map.has('full name') || map.has('name')
    if (hasSdm && hasName) {
      return { headerIndex: i, map, header }
    }
  }
  throw new Error('Could not find a header row with SDM ID / Student Name columns.')
}

function parseMasterInstallments(
  row: unknown[],
  header: string[],
): Array<Record<string, unknown>> | { error: string } {
  const byNo = new Map<number, Record<string, unknown>>()
  for (let i = 0; i < header.length; i++) {
    const key = headerKey(header[i])
    const match = key.match(/^(?:installment|instalment|instl|inst)\s*(\d+)\s*(amount|date|mode|rate|conversion rate|retain by|retainby|informed by|informedby|status|applied to|appliedto|fee type)?$/)
    if (!match) continue
    const n = Number(match[1])
    const field = match[2] || 'amount'
    const current = byNo.get(n) || { installmentNo: n, installmentNumber: n, status: 'success' }
    const raw = cell(row, i)
    if (!raw) {
      if (field === 'date') current.date = NOT_AVAILABLE
      else if (field === 'retain by' || field === 'retainby' || field === 'informed by' || field === 'informedby') current.retainBy = NOT_AVAILABLE
      else if (field === 'mode') current.mode = NOT_AVAILABLE
      byNo.set(n, current)
      continue
    }
    if (field === 'amount') {
      const parsed = parseNumber(raw)
      if ('error' in parsed) return { error: `Invalid installment ${n} amount` }
      if ('value' in parsed) {
        current.amount = parsed.value
      }
    } else if (field === 'date') {
      current.date = raw
    } else if (field === 'rate' || field === 'conversion rate') {
      const parsed = parseNumber(raw)
      if ('error' in parsed) return { error: `Invalid installment ${n} rate` }
      if ('value' in parsed) {
        current.rate = parsed.value
        current.exchangeRate = parsed.value
      }
    } else if (field === 'retain by' || field === 'retainby' || field === 'informed by' || field === 'informedby') {
      current.retainBy = raw
    } else if (field === 'status') {
      current.status = raw.toLowerCase()
    } else if (field === 'applied to' || field === 'appliedto' || field === 'fee type') {
      current.appliedTo = raw
    } else {
      current.mode = raw
    }
    byNo.set(n, current)
  }
  const numbered = [...byNo.values()]
    .filter((item) => Number(item.amount || item.amountUsd || 0) > 0)
    .map((item) => {
      const converted = convertSheetInstallmentToUsd(item)
      return {
        ...converted,
        date: textOrNA(String(converted.date || '')),
        mode: textOrNA(String(converted.mode || '')),
        retainBy: textOrNA(String(converted.retainBy || '')),
      }
    })
  if (numbered.length > 0) return numbered
  return parsePskovPaymentGroups(row, header).map((item) => ({
    ...item,
    date: textOrNA(String(item.date || '')),
    mode: textOrNA(String(item.mode || '')),
    retainBy: textOrNA(String(item.retainBy || '')),
  }))
}

function parseYearFees(map: Map<string, number>, row: unknown[]): YearFeeRow[] {
  const out: YearFeeRow[] = []
  for (let year = 1; year <= 6; year++) {
    const prefix = `y${year}`
    const academicYear = pick(map, row, `${prefix} academic year`, `year ${year} academic year`)
    const tuitionFixed = parseNumber(pick(map, row, `${prefix} tuition due`, `${prefix} tuition fixed`, `year ${year} tuition due`, `year ${year} tuition fixed`))
    const tuitionReceived = parseNumber(pick(map, row, `${prefix} tuition received`, `year ${year} tuition received`))
    const messFixed = parseNumber(pick(map, row, `${prefix} mess due`, `${prefix} mess fixed`, `${prefix} mess charges`, `year ${year} mess due`, `year ${year} mess fixed`))
    const messReceived = parseNumber(pick(map, row, `${prefix} mess received`, `year ${year} mess received`))
    const otacFixed = parseNumber(pick(map, row, `${prefix} admin due`, `${prefix} admin fixed`, `${prefix} otac fixed`, `${prefix} admin`, `${prefix} otac`, `year ${year} admin due`, `year ${year} admin fixed`, `year ${year} otac fixed`))
    const otacReceived = parseNumber(pick(map, row, `${prefix} admin received`, `${prefix} otac received`, `year ${year} admin received`, `year ${year} otac received`))
    const combinedFixed = parseNumber(pick(map, row, `${prefix} combined due`, `${prefix} combined fixed`, `year ${year} combined due`, `year ${year} combined fixed`))
    const combinedReceived = parseNumber(pick(map, row, `${prefix} combined received`, `year ${year} combined received`))

    const tf = Math.abs('value' in tuitionFixed ? tuitionFixed.value : 0)
    const tr = 'value' in tuitionReceived ? tuitionReceived.value : 0
    const mf = Math.abs('value' in messFixed ? messFixed.value : 0)
    const mr = 'value' in messReceived ? messReceived.value : 0
    const of = Math.abs('value' in otacFixed ? otacFixed.value : 0)
    const orcv = 'value' in otacReceived ? otacReceived.value : 0
    const hasParts = tf > 0 || tr !== 0 || mf > 0 || mr !== 0 || of > 0 || orcv !== 0
    const cf = hasParts ? tf + mf + of : Math.abs('value' in combinedFixed ? combinedFixed.value : 0)
    const cr = hasParts ? tr + mr + orcv : ('value' in combinedReceived ? combinedReceived.value : 0)

    if (!academicYear && tf === 0 && tr === 0 && mf === 0 && of === 0 && cf === 0 && cr === 0) continue

    out.push({
      academicYear: academicYear || `Year ${year}`,
      tuitionFixed: tf,
      tuitionReceived: tr,
      tuitionPending: Math.max(0, tf - tr),
      hostelFixed: 0,
      hostelReceived: 0,
      hostelPending: 0,
      messFixed: mf,
      messReceived: mr,
      messPending: Math.max(0, mf - mr),
      otacFixed: of,
      otacReceived: orcv,
      otacPending: Math.max(0, of - orcv),
      combinedFixed: cf,
      combinedReceived: cr,
      combinedPending: Math.max(0, cf - cr),
      refund: 0,
    })
  }
  return out
}

function parseCurrency(raw: string): { ok: true; currency: SupportedCurrency } | { ok: false; error: string } {
  const value = String(raw || '').trim()
  if (!value) return { ok: true, currency: 'USD' }
  return { ok: true, currency: normalizeCurrency(value) }
}

function emptyReport(partial: Partial<MasterImportReport> & Pick<MasterImportReport, 'sourceFileName' | 'startedAt' | 'dryRun'>): MasterImportReport {
  return {
    finishedAt: '',
    durationMs: 0,
    rowsRead: 0,
    inserted: 0,
    updated: 0,
    skipped: 0,
    invalid: 0,
    failed: 0,
    paymentsSynced: 0,
    invalidRows: [],
    warnings: [],
    errors: [],
    nextIndex: 0,
    hasMore: false,
    totalValid: 0,
    ...partial,
  }
}

function toStudentDocument(row: MasterRow): Record<string, unknown> {
  const installments = normalizeInstallments(
    (row.installments || []).map((inst) => convertSheetInstallmentToUsd(inst)),
    row.currency,
    { totalDue: row.fees.fixed, sheetAmountsAreInr: row.currency === 'INR' },
  )
  const email = textOrNA(row.email)
  const phone = textOrNA(row.phone)
  const fatherName = textOrNA(row.fatherName)
  const fatherPhone = textOrNA(row.fatherPhone)
  const fatherEmail = textOrNA(row.fatherEmail)
  const motherName = textOrNA(row.motherName)
  const motherPhone = textOrNA(row.motherPhone)
  const motherEmail = textOrNA(row.motherEmail)
  const branch = textOrNA(row.branch)
  const counsellor = textOrNA(row.counsellor)
  const messDue = row.messOptedIn ? row.messCharges : 0
  const otacDue = row.otacOptedIn ? row.otac : 0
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
    email,
    phone,
    contact: phone,
    passportNumber: textOrNA(row.passportNumber),
    address: textOrNA(row.address),
    state: textOrNA(row.state),
    city: textOrNA(row.city),
    pinCode: textOrNA(row.pinCode),
    father: { name: fatherName, phone: fatherPhone, email: fatherEmail },
    mother: { name: motherName, phone: motherPhone, email: motherEmail },
    fatherName,
    fatherPhone,
    fatherEmail,
    motherName,
    motherPhone,
    motherEmail,
    guardianName: textOrNA(row.guardianName || row.fatherName),
    guardianPhone: textOrNA(row.guardianPhone || row.fatherPhone),
    guardianRelation: textOrNA(row.guardianRelation || (row.fatherName ? 'Father' : '')),
    session: row.session,
    sessionId: row.session,
    program: textOrNA(row.program),
    sourceCourse: textOrNA(row.sourceCourse),
    sourceYearOfStudy: textOrNA(row.sourceYearOfStudy),
    course: row.yearLabel,
    yearOfStudy: row.yearLabel,
    enrollmentYearOfStudy: row.enrollmentYearOfStudy,
    currentYearOfStudy: row.currentYearOfStudy,
    yearManualOverride: row.yearManualOverride,
    branch,
    branchName: branch,
    counsellor,
    agentName: counsellor,
    admissionType: row.admissionType,
    mode: row.mode,
    packageType: row.mode,
    currency: row.currency,
    university: row.university.name,
    universityId: row.university.id,
    universityCode: row.university.code,
    academicFee: Math.max(0, row.fees.fixed - messDue - otacDue - Number(row.hostelFee || 0)),
    hostelFee: row.hostelFee,
    messCharges: row.messCharges,
    otherCharges: row.otac,
    messOptedIn: row.messOptedIn,
    otacOptedIn: row.otacOptedIn,
    otac: row.otac,
    messReceived: split.mess,
    otacReceived: split.otac,
    messPending: messDue - split.mess,
    otacPending: otacDue - split.otac,
    tuitionReceived: split.tuition,
    tuitionPending: Math.max(0, row.fees.fixed - messDue - otacDue - Number(row.hostelFee || 0)) - split.tuition,
    totalFee: row.fees.fixed,
    paidFee: row.fees.received,
    pendingFee: row.fees.pending,
    paymentStatus: row.paymentStatus,
    status: row.status || 'Studying',
    remark: textOrNA(row.remark),
    hostelBlock: textOrNA(row.hostelBlock),
    hostelRoom: textOrNA(row.hostelRoom),
    accountSetupRequired: !row.phone,
    yearFees: row.yearFees,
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
    lastPaymentDate: installments.length ? installments[installments.length - 1].date : undefined,
    feeUpdatedAt: new Date(),
  }
}

export function parseMasterRows(
  rows: unknown[][],
  options: MasterImportOptions,
): {
  rowsRead: number
  valid: MasterRow[]
  invalidRows: ImportIssue[]
  warnings: ImportWarning[]
} {
  const { headerIndex, map, header } = findMasterHeaderRow(rows)
  const componentCols = findComponentFeeColumns(header)
  const namedCols = findNamedAddOnColumns(header)
  const valid: MasterRow[] = []
  const invalidRows: ImportIssue[] = []
  const warnings: ImportWarning[] = []
  const seenSdm = new Map<string, number>()
  let rowsRead = 0

  for (let i = headerIndex + 1; i < rows.length; i++) {
    const row = rows[i] || []
    if (row.every((value) => String(value ?? '').trim() === '')) continue
    rowsRead += 1
    const excelRow = i + 1

    const name = pick(map, row, 'student name', 'full name', 'name')
    const sdmPreview = canonicalSdmId(pick(map, row, 'sdm id', 'sdm no', 'sdm', 'student id'))
    if (!name && !sdmPreview) continue
    if (!name) {
      invalidRows.push({
        excelRow,
        studentName: name,
        sdmId: sdmPreview,
        reason: 'Missing Student Name',
      })
      continue
    }

    const universityRaw = pick(map, row, 'university', 'university name')
    const universityCodeRaw = pick(map, row, 'university code', 'univ code')
    const university = resolveUniversity(
      universityCodeRaw || universityRaw,
      options.universityCode,
    )
    if (!university.ok) {
      invalidRows.push({ excelRow, studentName: name, sdmId: '', reason: university.error || 'Unknown university' })
      continue
    }

    const sdmId = canonicalSdmId(pick(map, row, 'sdm id', 'sdm no', 'sdm', 'student id'))
    if (sdmId) {
      if (seenSdm.has(sdmId)) {
        invalidRows.push({
          excelRow,
          studentName: name,
          sdmId,
          reason: `Duplicate SDM ID (first seen at row ${seenSdm.get(sdmId)})`,
        })
        continue
      }
      seenSdm.set(sdmId, excelRow)
    }

    const session = (pick(map, row, 'session', 'admission session', 'batch', 'intake') || options.session || '')
      .trim()
      .replace(/\s+/g, '')
    if (!session) {
      invalidRows.push({ excelRow, studentName: name, sdmId, reason: 'Missing Session' })
      continue
    }

    const yearRaw = pick(map, row, 'year', 'year of study', 'current year') || options.year || ''
    const courseRaw = pick(map, row, 'course', 'program')
    const year = resolveYearOfStudy({
      courseRaw: courseRaw,
      yearRaw: yearRaw,
      sessionRaw: session,
    })
    if (!year.ok) {
      invalidRows.push({ excelRow, studentName: name, sdmId, reason: year.error || 'Invalid year' })
      continue
    }

    const currency = parseCurrency(pick(map, row, 'currency'))
    if (!currency.ok) {
      invalidRows.push({ excelRow, studentName: name, sdmId, reason: currency.error })
      continue
    }

    const fixedCell = parseNumber(pick(
      map,
      row,
      'total amount to be paid',
      'total amount',
      'total due fees',
      'total due fee',
      'total due',
      'total of all these fixed fees',
      'total fixed fees',
      'total fixed fee',
      'fixed',
      'fixed fee',
      'total fee',
      'academic fee',
      'tuition fee',
    ))
    const receivedCell = parseNumber(pick(
      map,
      row,
      'total of all these received fees',
      'total received fees',
      'total received fee',
      'total received amount (tuition + mess + admin)',
      'received',
      'paid',
      'paid fee',
      'amount received',
      'total rcvd',
      'total received',
    ))
    const pendingCell = parseNumber(pick(
      map,
      row,
      'total of all these pending fees',
      'total pending fees',
      'total pending fee',
      'pending',
      'pending fee',
      'due amount',
      'pending ($)',
      'pending $',
    ))
    if ('error' in fixedCell) {
      invalidRows.push({ excelRow, studentName: name, sdmId, reason: `Invalid Total Due: ${fixedCell.error}` })
      continue
    }
    if ('error' in receivedCell) {
      invalidRows.push({ excelRow, studentName: name, sdmId, reason: `Invalid Received: ${receivedCell.error}` })
      continue
    }
    if ('error' in pendingCell) {
      invalidRows.push({ excelRow, studentName: name, sdmId, reason: `Invalid Pending: ${pendingCell.error}` })
      continue
    }

    const rawFixed = 'value' in fixedCell ? fixedCell.value : 0
    const tuitionFixed = Math.round(rawFixed)
    const received = 'value' in receivedCell ? receivedCell.value : 0
    const sheetPending = 'value' in pendingCell ? pendingCell.value : undefined

    const hostelFee = parseNumber(pick(map, row, 'hostel fee'))
    if ('error' in hostelFee) {
      invalidRows.push({ excelRow, studentName: name, sdmId, reason: 'Invalid hostel fee number' })
      continue
    }

    const academicCell = parseNumber(pick(
      map,
      row,
      'fixed tuition fee',
      'academic fee',
      'tuition fee',
      'tuition due',
      'tuition',
    ))
    if ('error' in academicCell) {
      invalidRows.push({ excelRow, studentName: name, sdmId, reason: 'Invalid academic/tuition fee number' })
      continue
    }
    const academicFee = 'value' in academicCell ? academicCell.value : undefined
    const { components, addonUpdate } = resolveRowAddOnComponents({
      row,
      componentCols,
      namedCols,
      fixed: tuitionFixed,
      received,
      sheetPending,
      academicFee,
      yearOfStudy: year.currentYearOfStudy,
      session,
    })
    const calculatedPending = calculateFees(components.fixed, components.received).pending
    const resolved = resolveImportedFees(components.fixed, components.received, components.usedSheetPending ? components.pending : undefined)
    const fees = { fixed: components.fixed, received: components.received, pending: components.pending }
    const rowWarnings: string[] = []
    if (components.sheetPaidSplit) {
      rowWarnings.push(`Tuition/Mess/Admin split taken from sheet (Due ${components.fixed}, Received ${components.received})`)
    } else if (addonUpdate) {
      rowWarnings.push(`Mess/Admin updated from sheet (Due ${components.fixed}, Received ${components.received})`)
    } else if (components.foldedAddOns) {
      rowWarnings.push(`Mess/Admin folded into Total Due (${tuitionFixed} → ${components.fixed})`)
    } else if (resolved.usedSheetPending && fees.pending !== calculatedPending) {
      rowWarnings.push(`Pending ${fees.pending} kept from sheet (Due − Received is ${calculatedPending})`)
    }

    const installments = parseMasterInstallments(row, header)
    if ('error' in installments) {
      invalidRows.push({ excelRow, studentName: name, sdmId, reason: installments.error })
      continue
    }

    const email = pick(map, row, 'email', 'e mail', 'email id').toLowerCase()
    if (email && email !== NOT_AVAILABLE.toLowerCase() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      invalidRows.push({ excelRow, studentName: name, sdmId, reason: `Invalid email "${email}"` })
      continue
    }

    for (const message of rowWarnings) {
      warnings.push({ excelRow, message: `${sdmId}: ${message}` })
    }

    valid.push({
      excelRow,
      sdmId,
      name,
      email,
      phone: pick(map, row, 'phone', 'mobile', 'contact'),
      passportNumber: pick(map, row, 'passport', 'passport number', 'passport no'),
      address: pick(map, row, 'address'),
      state: pick(map, row, 'state'),
      city: pick(map, row, 'city'),
      pinCode: pick(map, row, 'pin code', 'pincode', 'zip'),
      fatherName: pick(map, row, 'father name'),
      fatherPhone: pick(map, row, 'father phone'),
      fatherEmail: pick(map, row, 'father email'),
      motherName: pick(map, row, 'mother name'),
      motherPhone: pick(map, row, 'mother phone'),
      motherEmail: pick(map, row, 'mother email'),
      guardianName: pick(map, row, 'guardian name'),
      guardianPhone: pick(map, row, 'guardian phone'),
      guardianRelation: pick(map, row, 'guardian relation'),
      session,
      program: year.program,
      sourceCourse: year.sourceCourse,
      sourceYearOfStudy: year.sourceYearOfStudy,
      yearLabel: year.yearLabel,
      enrollmentYearOfStudy: year.enrollmentYearOfStudy,
      currentYearOfStudy: year.currentYearOfStudy,
      yearManualOverride: year.yearManualOverride,
      branch: defaultImportBranch(pick(map, row, 'branch')),
      counsellor: defaultImportAgent(pick(map, row, 'counsellor', 'counselor', 'agent', 'agent name')),
      admissionType: pick(map, row, 'admission type') || 'Fresh',
      mode: pick(map, row, 'mode', 'fee type', 'package type', 'scheme') || 'Per Year',
      currency: currency.currency,
      status: pick(map, row, 'status') || 'Studying',
      remark: pick(map, row, 'remark', 'remarks', 'notes'),
      hostelBlock: pick(map, row, 'hostel block'),
      hostelRoom: pick(map, row, 'hostel room'),
      srNo: pick(map, row, 's no', 's no.', 'sr no', 'serial') || String(valid.length + 1),
      university: university.university,
      fees,
      hostelFee: 'hostelFee' in components && components.hostelFee != null
        ? Number(components.hostelFee || 0)
        : ('value' in hostelFee ? hostelFee.value : 0),
      messCharges: components.messCharges,
      otherCharges: components.otac,
      messOptedIn: components.messOptedIn,
      otacOptedIn: components.otacOptedIn,
      otac: components.otac,
      messReceived: components.messReceived,
      messPending: components.messPending,
      otacReceived: components.otacReceived,
      otacPending: components.otacPending,
      tuitionReceived: 'tuitionReceived' in components ? Number(components.tuitionReceived || 0) : undefined,
      sheetPaidSplit: Boolean(components.sheetPaidSplit),
      addonUpdate,
      paymentStatus: derivePaymentStatusFromFees(fees.fixed, fees.received, fees.pending),
      installments,
      yearFees: parseYearFees(map, row),
      warnings: rowWarnings,
    })
  }

  return { rowsRead, valid, invalidRows, warnings }
}

async function syncNewPaymentsForStudent(
  studentId: mongoose.Types.ObjectId,
  studentName: string,
  added: Array<Record<string, unknown>>,
  actorId?: string,
): Promise<number> {
  if (!actorId || !mongoose.isValidObjectId(actorId) || added.length === 0) return 0
  const collectedBy = new mongoose.Types.ObjectId(actorId)
  const docs = added.map((inst, index) => {
    const no = Number(inst.installmentNo || inst.installmentNumber || index + 1)
    return {
      studentId,
      receiptNo: `MST-${String(studentId).slice(-6)}-${no}-${Date.now()}-${index}`,
      amountUsd: Number(inst.amountUsd || inst.amount || 0),
      exchangeRate: Number(inst.rate || inst.exchangeRate || 0),
      amountInr: Number(inst.inrAmount || 0),
      mode: String(inst.mode || 'Quick'),
      status: String(inst.status || 'success').toLowerCase() === 'failed'
        ? 'failed'
        : String(inst.status || '').toLowerCase() === 'pending' ? 'pending' : 'success',
      collectedBy,
      description: `Master import installment ${no} — ${studentName}`,
    }
  })
  await Payment.insertMany(docs)
  return docs.length
}

export async function importMasterDataFromBuffer(
  buffer: Buffer,
  options: MasterImportOptions,
): Promise<MasterImportReport> {
  const startedAt = new Date()
  const dryRun = Boolean(options.dryRun)
  const report = emptyReport({
    dryRun,
    sourceFileName: options.sourceFileName || 'master-data.csv',
    startedAt: startedAt.toISOString(),
  })

  if (options.universityCode && !getUniversityByCode(options.universityCode)) {
    throw new Error(`Unknown university code "${options.universityCode}"`)
  }

  const rows = readSpreadsheetBuffer(buffer, options.sourceFileName)
  const parsed = parseMasterRows(rows, options)
  report.rowsRead = parsed.rowsRead
  report.invalid = parsed.invalidRows.length
  report.totalValid = parsed.valid.length
  if ((options.fromIndex || 0) <= 0) {
    report.invalidRows = parsed.invalidRows
    report.warnings = parsed.warnings
  }

  const fromIndex = Math.max(0, Number(options.fromIndex) || 0)
  const requested = Number(options.limit)
  const chunkSize = Number.isFinite(requested) && requested > 0
    ? Math.min(200, Math.max(1, Math.floor(requested)))
    : parsed.valid.length
  const slice = parsed.valid.slice(fromIndex, fromIndex + chunkSize)
  report.nextIndex = fromIndex + slice.length
  report.hasMore = report.nextIndex < parsed.valid.length

  const generated = await assignMissingSdmIds(slice)
  for (const item of generated) {
    const row = slice[item.index]
    report.warnings.push({
      excelRow: row.excelRow,
      message: `SDM ID was empty; assigned ${item.sdmId.toUpperCase()}`,
    })
  }

  if (dryRun) {
    report.inserted = slice.length
    report.finishedAt = new Date().toISOString()
    report.durationMs = Date.now() - startedAt.getTime()
    return report
  }

  const sdmIds = slice.map((row) => row.sdmId).filter(Boolean)
  const existingDocs = sdmIds.length
    ? await Student.find({ sdmId: { $in: sdmIds } }).lean()
    : []
  const existingBySdm = new Map(
    existingDocs.map((doc) => [String(doc.sdmId || '').toLowerCase(), doc as Record<string, unknown>]),
  )

  const toInsert: Array<Record<string, unknown>> = []
  const insertRows: MasterRow[] = []

  for (const row of slice) {
    try {
      const payload = toStudentDocument(row)
      const existing = existingBySdm.get(String(row.sdmId || '').toLowerCase())
      if (existing) {
        const existingId = existing._id as mongoose.Types.ObjectId
        if (existing.universityCode && existing.universityCode !== row.university.code) {
          report.warnings.push({
            excelRow: row.excelRow,
            message: `${row.sdmId}: already at ${existing.universityCode}; university from file ignored`,
          })
        }
        const patch = {
          ...mergeIncomingIntoExisting(existing, payload),
          ...applySheetPaidSplitPatch(existing, payload, row.sheetPaidSplit || row.addonUpdate),
        }
        if (Object.keys(patch).length > 0) {
          await Student.updateOne({ _id: existingId }, { $set: patch })
          report.updated += 1
        }
        const { added } = mergeInstallments(
          existing.installments ?? existing.paymentHistory,
          payload.installments,
        )
        report.paymentsSynced += await syncNewPaymentsForStudent(
          existingId,
          String(existing.name || row.name),
          added,
          options.actorId,
        )
      } else {
        toInsert.push(payload)
        insertRows.push(row)
      }
    } catch (err) {
      report.failed += 1
      report.errors.push(
        `Row ${row.excelRow} (${row.sdmId}): ${err instanceof Error ? err.message : 'write failed'}`,
      )
    }
  }

  if (toInsert.length > 0) {
    try {
      const created = await Student.insertMany(toInsert, { ordered: false })
      report.inserted += created.length
      const payments: Array<Record<string, unknown>> = []
      const collectedBy = options.actorId && mongoose.isValidObjectId(options.actorId)
        ? new mongoose.Types.ObjectId(options.actorId)
        : null
      if (collectedBy) {
        for (let i = 0; i < created.length; i++) {
          const row = insertRows[i]
          const installments = Array.isArray(toInsert[i].installments)
            ? toInsert[i].installments as Array<Record<string, unknown>>
            : []
          const studentId = created[i]._id as mongoose.Types.ObjectId
          installments.forEach((inst, index) => {
            const no = Number(inst.installmentNo || inst.installmentNumber || index + 1)
            payments.push({
              studentId,
              receiptNo: `MST-${String(studentId).slice(-6)}-${no}-${Date.now()}-${index}-${i}`,
              amountUsd: Number(inst.amountUsd || inst.amount || 0),
              exchangeRate: Number(inst.rate || inst.exchangeRate || 0),
              amountInr: Number(inst.inrAmount || 0),
              mode: String(inst.mode || 'Quick'),
              status: String(inst.status || 'success').toLowerCase() === 'failed'
                ? 'failed'
                : String(inst.status || '').toLowerCase() === 'pending' ? 'pending' : 'success',
              collectedBy,
              description: `Master import installment ${no} — ${row.name}`,
            })
          })
        }
        if (payments.length > 0) {
          await Payment.insertMany(payments, { ordered: false }).catch(() => undefined)
          report.paymentsSynced += payments.length
        }
      }
    } catch (err: unknown) {
      const bulk = err as { insertedDocs?: unknown[]; result?: { insertedCount?: number }; message?: string }
      const insertedCount = Array.isArray(bulk.insertedDocs)
        ? bulk.insertedDocs.length
        : Number(bulk.result?.insertedCount || 0)
      report.inserted += insertedCount
      report.failed += Math.max(0, toInsert.length - insertedCount)
      report.errors.push(bulk.message || (err instanceof Error ? err.message : 'Bulk insert failed'))
    }
  }

  report.finishedAt = new Date().toISOString()
  report.durationMs = Date.now() - startedAt.getTime()

  const actor = options.actor || 'admin'
  const actorEmail = options.actorEmail || ''
  if (!report.hasMore) {
    await ImportRun.create({
      startedBy: actor,
      startedByEmail: actorEmail,
      startedAt: report.startedAt,
      finishedAt: report.finishedAt,
      durationMs: report.durationMs,
      sourceFileName: report.sourceFileName,
      mode: 'master-upsert',
      universityCode: options.universityCode || 'MULTI',
      rows: report.rowsRead,
      inserted: report.inserted,
      updated: report.updated,
      skipped: report.skipped,
      invalid: report.invalid,
      duplicate: 0,
      unchanged: 0,
      failed: report.failed,
      deleted: 0,
    }).catch((err: Error) => {
      console.warn('[master-import] import audit row not written:', err.message)
    })

    await ActivityLog.create({
      id: `master-import-${Date.now()}`,
      adminName: actor,
      adminEmail: actorEmail,
      action: 'MASTER_DATA_IMPORT',
      description: `master-upsert ${report.sourceFileName}: inserted=${report.inserted} updated=${report.updated} payments=${report.paymentsSynced} invalid=${report.invalid} failed=${report.failed}`,
      timestamp: report.finishedAt,
    }).catch((err: Error) => {
      console.warn('[master-import] activity log not written:', err.message)
    })
  }

  return report
}
