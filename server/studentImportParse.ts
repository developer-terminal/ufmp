import XLSX from 'xlsx'
import { canonicalSdmId, normalizePhone, defaultImportBranch, defaultImportAgent } from './sdmId.js'
import {
  calculateFees,
  derivePaymentStatusFromFees,
  resolveImportedFees,
  normalizeCurrency,
  type SupportedCurrency,
} from './feeCalc.js'
import { resolveYearOfStudy } from './importYear.js'
import { getUniversityByCode, resolveUniversity, type UniversityCatalogEntry } from './importUniversities.js'
import { convertSheetInstallmentToUsd } from './feeModel.js'
import {
  applyOptInOverrides,
  composeFromSheetComponents,
  DEFAULT_MESS_USD,
  DEFAULT_OTAC_USD,
  inferTuitionDue,
  parseYesNo,
  resolveImportedComponentFees,
} from './feeAddOns.js'

export type ImportWarning = { excelRow: number; message: string }
export type ImportIssue = {
  excelRow: number
  reason: string
  studentName?: string
  sdmId?: string
}

export type ValidatedStudentRow = {
  excelRow: number
  sdmId: string
  name: string
  email: string
  phone: string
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
  srNo: string
  university: UniversityCatalogEntry
  fees: { fixed: number; received: number; pending: number }
  hostelFee?: number
  messOptedIn?: boolean
  messCharges?: number
  messReceived?: number
  messPending?: number
  otacOptedIn?: boolean
  otac?: number
  otacReceived?: number
  otacPending?: number
  tuitionReceived?: number
  sheetPaidSplit?: boolean
  paymentStatus: 'paid' | 'pending' | 'partial' | 'overdue'
  accountSetupRequired: boolean
  installments: Array<Record<string, unknown>>
  warnings: string[]
}

const HEADER_ALIASES: Record<string, string> = {
  's no': 'sno',
  's no.': 'sno',
  'sr no': 'sno',
  'sr. no': 'sno',
  'sr.no': 'sno',
  'sl no': 'sno',
  'sl no.': 'sno',
  serial: 'sno',
  'serial no': 'sno',
  session: 'session',
  'admission session': 'session',
  'academic session': 'session',
  batch: 'session',
  intake: 'session',
  course: 'course',
  program: 'course',
  branch: 'branch',
  counsellor: 'counsellor',
  counselor: 'counsellor',
  agent: 'counsellor',
  'agent name': 'counsellor',
  'student name': 'name',
  'full name': 'name',
  'candidate name': 'name',
  'applicant name': 'name',
  name: 'name',
  'admission type': 'admissionType',
  'sdm id': 'sdmId',
  sdmid: 'sdmId',
  'sdm no': 'sdmId',
  'sdm number': 'sdmId',
  'rus sdm': 'sdmId',
  'student id': 'sdmId',
  sdm: 'sdmId',
  mode: 'mode',
  'fee type': 'mode',
  'fee mode': 'mode',
  package: 'mode',
  'package type': 'mode',
  scheme: 'mode',
  currency: 'currency',
  fixed: 'fixed',
  'fixed fee': 'fixed',
  'total due': 'fixed',
  'total due fee': 'fixed',
  'total due fees': 'fixed',
  'due fee': 'fixed',
  'total fee': 'fixed',
  'total fees': 'fixed',
  'total amount': 'fixed',
  'total amount to be paid': 'fixed',
  'fee amount': 'fixed',
  'academic fee': 'fixed',
  'tuition fee': 'fixed',
  'course fee': 'fixed',
  tuition: 'fixed',
  received: 'received',
  paid: 'received',
  'paid fee': 'received',
  'paid amount': 'received',
  'amount paid': 'received',
  'amount received': 'received',
  'amt received': 'received',
  'received amount': 'received',
  collected: 'received',
  'total rcvd': 'received',
  'total received': 'received',
  'total received amount (tuition + mess + admin)': 'received',
  'total recd': 'received',
  'total recvd': 'received',
  pending: 'pending',
  'pending ($)': 'pending',
  'pending $': 'pending',
  'pending usd': 'pending',
  'pending (usd)': 'pending',
  'pending fee': 'pending',
  'pending amount': 'pending',
  'due amount': 'pending',
  'balance amount': 'pending',
  outstanding: 'pending',
  remaining: 'pending',
  'to be paid': 'pending',
  due: 'pending',
  balance: 'pending',
  phone: 'phone',
  'phone no': 'phone',
  'phone number': 'phone',
  mobile: 'phone',
  'mobile no': 'phone',
  'mobile number': 'phone',
  whatsapp: 'phone',
  contact: 'phone',
  'contact no': 'phone',
  'contact number': 'phone',
  email: 'email',
  'e-mail': 'email',
  'e mail': 'email',
  'email id': 'email',
  university: 'university',
  'university name': 'university',
  univ: 'university',
  college: 'university',
  institute: 'university',
  'university code': 'universityCode',
  'univ code': 'universityCode',
  year: 'year',
  yos: 'year',
  'year of study': 'year',
  'year of student': 'year',
  'study year': 'year',
  'current year': 'year',
  'current year of study': 'year',
}

const KNOWN_CURRENCY = new Set([
  'USD', 'INR', 'RUB', 'RS', '₹', 'RUPEE', 'RUPEES', 'RUR', 'RUBLE', 'RUBBLE', '₽', '$', 'US$', 'DOLLAR', 'DOLLARS',
])

export function headerKey(value: unknown): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[._\-–—/]/g, ' ')
    .replace(/\s+/g, ' ')
}

function cell(row: unknown[], idx: number | undefined): string {
  if (idx == null || idx < 0) return ''
  return String(row[idx] ?? '').trim()
}

function parseNumberCell(raw: string): { empty: true } | { ok: true; value: number } | { ok: false; error: string } {
  if (raw === '' || raw == null) return { empty: true }
  const cleaned = String(raw).replace(/,/g, '').trim()
  if (cleaned === '') return { empty: true }
  const n = Number(cleaned)
  if (!Number.isFinite(n)) return { ok: false, error: `Not a number: "${raw}"` }
  return { ok: true, value: n }
}

function parseEmail(raw: string): { ok: true; email: string } | { ok: false; error: string } {
  const email = String(raw || '').trim().toLowerCase()
  if (!email) return { ok: true, email: '' }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: `Invalid email "${raw}"` }
  return { ok: true, email }
}

function parsePhone(raw: string): { ok: true; phone: string } | { ok: false; error: string } {
  const phone = String(raw || '').trim()
  if (!phone) return { ok: true, phone: '' }
  const digits = normalizePhone(phone).replace(/\D/g, '')
  if (digits.length < 8) return { ok: false, error: `Invalid phone "${raw}"` }
  return { ok: true, phone: normalizePhone(phone) }
}

function parseImportCurrency(raw: string): { ok: true; currency: SupportedCurrency } | { ok: false; error: string } {
  const value = String(raw || '').trim()
  if (!value) return { ok: true, currency: 'USD' }
  if (!KNOWN_CURRENCY.has(value.toUpperCase()) && !KNOWN_CURRENCY.has(value)) {
    return { ok: false, error: `Unknown currency "${raw}"` }
  }
  return { ok: true, currency: normalizeCurrency(value) }
}

function isBlankRow(row: unknown[]): boolean {
  return !row || row.every((c) => String(c ?? '').trim() === '')
}

export type ComponentColSet = {
  tuition?: number
  hostel?: number
  mess?: number
  otac?: number
}

export function findComponentFeeColumns(header: unknown[]): {
  due: ComponentColSet
  paid: ComponentColSet
  hasDueSplit: boolean
  hasPaidSplit: boolean
} {
  const tuition: number[] = []
  const hostel: number[] = []
  const mess: number[] = []
  const otac: number[] = []
  header.forEach((value, idx) => {
    const key = headerKey(value)
    if (key === 'tuition') tuition.push(idx)
    else if (key === 'hostel' || key === 'hostel fee' || key === 'hostel due') hostel.push(idx)
    else if (key === 'mess' || key === 'mess charges' || key === 'mess fee' || key === 'mess charge' || key === 'mess due') mess.push(idx)
    else if (key === 'otac' || key === 'admin' || key === 'admin charge' || key === 'admin due' || key === 'other charges') otac.push(idx)
  })
  return {
    due: { tuition: tuition[0], hostel: hostel[0], mess: mess[0], otac: otac[0] },
    paid: { tuition: tuition[1], hostel: hostel[1], mess: mess[1], otac: otac[1] },
    hasDueSplit: tuition.length > 0 && (mess.length > 0 || otac.length > 0),
    hasPaidSplit: tuition.length >= 2 || mess.length >= 2 || otac.length >= 2,
  }
}

export type NamedAddOnCols = {
  messOptedIn?: number
  messDue?: number
  messReceived?: number
  messPending?: number
  otacOptedIn?: number
  otacDue?: number
  otacReceived?: number
  otacPending?: number
  hostelDue?: number
  hostelReceived?: number
  tuitionDue?: number
  tuitionReceived?: number
  tuitionPending?: number
}

const NAMED_ADDON_ALIASES: Record<string, keyof NamedAddOnCols> = {
  'mess opted in': 'messOptedIn',
  'mess opt in': 'messOptedIn',
  'mess opted': 'messOptedIn',
  'mess charges': 'messDue',
  'mess fee': 'messDue',
  'mess due': 'messDue',
  'mess charge': 'messDue',
  'fixed mess fee': 'messDue',
  mess: 'messDue',
  'mess received': 'messReceived',
  'mess paid': 'messReceived',
  'mess rcvd': 'messReceived',
  'mess recd': 'messReceived',
  'received mess fee': 'messReceived',
  'received mess': 'messReceived',
  'mess pending': 'messPending',
  'pending mess fee': 'messPending',
  'otac opted in': 'otacOptedIn',
  'otac opt in': 'otacOptedIn',
  'otac opted': 'otacOptedIn',
  otac: 'otacDue',
  'otac charges': 'otacDue',
  'otac fee': 'otacDue',
  'otac due': 'otacDue',
  'otac charge': 'otacDue',
  'other charges': 'otacDue',
  'admin charge': 'otacDue',
  'admin charges': 'otacDue',
  'otac received': 'otacReceived',
  'otac paid': 'otacReceived',
  'otac rcvd': 'otacReceived',
  'otac pending': 'otacPending',
  'admin opted in': 'otacOptedIn',
  'admin opt in': 'otacOptedIn',
  'admin opted': 'otacOptedIn',
  admin: 'otacDue',
  'admin due': 'otacDue',
  'admin fee': 'otacDue',
  'admin fixed': 'otacDue',
  'fixed admin fee': 'otacDue',
  'admin received': 'otacReceived',
  'admin paid': 'otacReceived',
  'admin rcvd': 'otacReceived',
  'received admin fee': 'otacReceived',
  'received admin': 'otacReceived',
  'admin pending': 'otacPending',
  'pending admin fee': 'otacPending',
  'fixed tuition fee': 'tuitionDue',
  'tuition due': 'tuitionDue',
  'received tuition fee': 'tuitionReceived',
  'received tuition': 'tuitionReceived',
  'tuition received': 'tuitionReceived',
  'pending tuition fee': 'tuitionPending',
  'tuition pending': 'tuitionPending',
  'hostel due': 'hostelDue',
  'hostel fee due': 'hostelDue',
  'received hostel': 'hostelReceived',
  'received hostel fee': 'hostelReceived',
  'hostel received': 'hostelReceived',
}

export function findNamedAddOnColumns(header: unknown[]): NamedAddOnCols {
  const cols: NamedAddOnCols = {}
  header.forEach((value, idx) => {
    const mapped = NAMED_ADDON_ALIASES[headerKey(value)]
    if (mapped && cols[mapped] == null) cols[mapped] = idx
  })
  return cols
}

export type ResolvedAddOnComponents = {
  fixed: number
  received: number
  pending: number
  academicFee?: number
  hostelFee?: number
  messOptedIn: boolean
  messCharges: number
  messReceived?: number
  messPending?: number
  otacOptedIn: boolean
  otac: number
  otacReceived?: number
  otacPending?: number
  tuitionReceived?: number
  usedSheetPending: boolean
  foldedAddOns: boolean
  sheetPaidSplit?: boolean
}

/** Named Mess/OTAC columns (due, received, opted in) plus Pskov duplicate Tuition/Mess/OTAC pairs. */
export function resolveRowAddOnComponents(opts: {
  row: unknown[]
  componentCols: ReturnType<typeof findComponentFeeColumns>
  namedCols: NamedAddOnCols
  fixed: number
  received: number
  sheetPending?: number
  academicFee?: number
  yearOfStudy?: number
  session?: string
}): { components: ResolvedAddOnComponents; addonUpdate: boolean } {
  const { row, componentCols, namedCols } = opts
  const messOptedIn = parseYesNo(cell(row, namedCols.messOptedIn))
  const otacOptedIn = parseYesNo(cell(row, namedCols.otacOptedIn))
  let messDue = numberAt(row, namedCols.messDue) ?? numberAt(row, componentCols.due.mess)
  let otacDue = numberAt(row, namedCols.otacDue) ?? numberAt(row, componentCols.due.otac)
  if (messOptedIn === false) messDue = 0
  else if (messOptedIn === true && !(Number(messDue) > 0)) messDue = DEFAULT_MESS_USD
  if (otacOptedIn === false) otacDue = 0
  else if (otacOptedIn === true && !(Number(otacDue) > 0)) otacDue = DEFAULT_OTAC_USD
  const messReceived = numberAt(row, namedCols.messReceived)
  const otacReceived = numberAt(row, namedCols.otacReceived)
  const tuitionDueNamed = numberAt(row, namedCols.tuitionDue)
  const tuitionReceived = numberAt(row, namedCols.tuitionReceived)
  const tuitionPendingCell = numberAt(row, namedCols.tuitionPending)
  const messPendingCell = numberAt(row, namedCols.messPending)
  const otacPendingCell = numberAt(row, namedCols.otacPending)
  const addonUpdate = (
    messOptedIn != null
    || otacOptedIn != null
    || messDue != null
    || otacDue != null
    || messReceived != null
    || otacReceived != null
    || messPendingCell != null
    || otacPendingCell != null
    || tuitionDueNamed != null
    || tuitionReceived != null
    || tuitionPendingCell != null
    || namedCols.hostelDue != null
    || namedCols.hostelReceived != null
  )

  const academicFee = opts.academicFee ?? tuitionDueNamed

  let components: ResolvedAddOnComponents
  if (componentCols.hasPaidSplit) {
    components = composeFromSheetComponents({
      tuitionDue: numberAt(row, componentCols.due.tuition) ?? tuitionDueNamed ?? academicFee,
      hostelDue: numberAt(row, namedCols.hostelDue) ?? numberAt(row, componentCols.due.hostel),
      messDue,
      otacDue,
      tuitionPaid: numberAt(row, componentCols.paid.tuition) ?? tuitionReceived,
      hostelPaid: numberAt(row, namedCols.hostelReceived) ?? numberAt(row, componentCols.paid.hostel),
      messPaid: messOptedIn === false ? 0 : (numberAt(row, componentCols.paid.mess) ?? messReceived),
      otacPaid: otacOptedIn === false ? 0 : (numberAt(row, componentCols.paid.otac) ?? otacReceived),
      totalReceived: opts.received,
      sheetPending: opts.sheetPending,
    })
  } else if (messReceived != null || otacReceived != null || tuitionReceived != null) {
    const messDueAmt = messDue ?? 0
    const otacDueAmt = otacDue ?? 0
    const messPaid = messReceived ?? 0
    const otacPaid = otacReceived ?? 0
    const hostelDueAmt = numberAt(row, namedCols.hostelDue) ?? 0
    const hostelPaid = numberAt(row, namedCols.hostelReceived) ?? 0
    const tuitionPaid = tuitionReceived ?? Math.max(0, opts.received - messPaid - otacPaid - hostelPaid)
    const componentReceived = tuitionPaid + hostelPaid + messPaid + otacPaid
    const receivedTotal = componentReceived > 0 ? componentReceived : (Number(opts.received) || 0)
    components = composeFromSheetComponents({
      tuitionDue: inferTuitionDue(opts.fixed, academicFee, messDueAmt, otacDueAmt),
      hostelDue: hostelDueAmt,
      messDue: messDueAmt,
      otacDue: otacDueAmt,
      tuitionPaid,
      hostelPaid,
      messPaid,
      otacPaid,
      totalReceived: receivedTotal,
      sheetPending: opts.sheetPending,
    })
  } else {
    components = resolveImportedComponentFees({
      fixed: opts.fixed,
      received: opts.received,
      sheetPending: opts.sheetPending,
      academicFee: academicFee ?? (componentCols.hasDueSplit ? numberAt(row, componentCols.due.tuition) : undefined),
      messCharges: messDue,
      otac: otacDue,
      yearOfStudy: opts.yearOfStudy,
      session: opts.session,
    })
  }

  const opted = applyOptInOverrides({
    messOptedIn: components.messOptedIn,
    messCharges: components.messCharges,
    otacOptedIn: components.otacOptedIn,
    otac: components.otac,
  }, { messOptedIn, otacOptedIn })

  let nextMessReceived = opted.messOptedIn
    ? (messReceived != null ? messReceived : components.messReceived)
    : (opted.messOptedIn === false ? 0 : components.messReceived)
  let nextOtacReceived = opted.otacOptedIn
    ? (otacReceived != null ? otacReceived : components.otacReceived)
    : (opted.otacOptedIn === false ? 0 : components.otacReceived)
  if (!opted.messOptedIn) nextMessReceived = 0
  if (!opted.otacOptedIn) nextOtacReceived = 0

  const messPending = opted.messOptedIn
    ? (messPendingCell != null ? messPendingCell : opted.messCharges - Number(nextMessReceived || 0))
    : 0
  const otacPending = opted.otacOptedIn
    ? (otacPendingCell != null ? otacPendingCell : opted.otac - Number(nextOtacReceived || 0))
    : 0

  return {
    addonUpdate,
    components: {
      ...components,
      ...opted,
      messReceived: nextMessReceived,
      messPending,
      otacReceived: nextOtacReceived,
      otacPending,
    },
  }
}

function numberAt(row: unknown[], idx: number | undefined): number | undefined {
  if (idx == null) return undefined
  const parsed = parseNumberCell(cell(row, idx))
  if ('value' in parsed) return parsed.value
  return undefined
}

export function findHeaderRow(rows: unknown[][]): { headerIndex: number; columns: Record<string, number> } {
  const scanUntil = Math.min(rows.length, 20)
  for (let i = 0; i < scanUntil; i++) {
    const row = (rows[i] || []).map(headerKey)
    const columns: Record<string, number> = {}
    row.forEach((key, idx) => {
      const mapped = HEADER_ALIASES[key]
      if (mapped && columns[mapped] == null) columns[mapped] = idx
    })
    const totalDueIdx = row.findIndex((key) => (
      key === 'total amount to be paid'
      || key === 'total amount'
      || key === 'total due fees'
      || key === 'total due fee'
      || key === 'total due'
    ))
    if (totalDueIdx >= 0) columns.fixed = totalDueIdx
    const totalReceivedIdx = row.findIndex((key) => (
      key === 'total rcvd'
      || key === 'total received'
      || key === 'total received fees'
      || key === 'total received fee'
      || key === 'total received amount (tuition + mess + admin)'
    ))
    if (totalReceivedIdx >= 0) columns.received = totalReceivedIdx
    if (columns.sdmId != null && columns.name != null) {
      return { headerIndex: i, columns }
    }
  }
  throw new Error('Could not find a header row containing both "SDM ID" and "Student Name"')
}

function pickSheet(workbook: XLSX.WorkBook, sheet?: string | number): string {
  if (sheet == null || sheet === '') return workbook.SheetNames[0]
  if (typeof sheet === 'number') {
    const name = workbook.SheetNames[sheet]
    if (!name) throw new Error(`Worksheet index ${sheet} not found`)
    return name
  }
  if (workbook.SheetNames.includes(sheet)) return sheet
  throw new Error(`Worksheet "${sheet}" not found`)
}

export const IMPORT_TEMPLATE_HEADERS = [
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
  'Received',
  'Pending',
  'Phone',
  'Email',
  'University',
  'Year',
] as const

function rowsFromWorkbook(workbook: XLSX.WorkBook, sheet?: string | number): unknown[][] {
  const sheetName = pickSheet(workbook, sheet)
  const worksheet = workbook.Sheets[sheetName]
  if (!worksheet) throw new Error(`Worksheet "${String(sheet ?? '')}" not found`)
  return XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '', raw: false }) as unknown[][]
}

export function readSpreadsheetRows(filePath: string, sheet?: string | number): unknown[][] {
  const workbook = XLSX.readFile(filePath, { raw: false, cellDates: true })
  return rowsFromWorkbook(workbook, sheet)
}

export function readSpreadsheetBuffer(
  buffer: Buffer,
  originalName?: string,
  sheet?: string | number,
): unknown[][] {
  const name = String(originalName || '').toLowerCase()
  const isCsv = name.endsWith('.csv') || name.endsWith('.txt')
  const workbook = isCsv
    ? XLSX.read(buffer.toString('utf8').replace(/^\uFEFF/, ''), { type: 'string', raw: false })
    : XLSX.read(buffer, { type: 'buffer', raw: false, cellDates: true })
  return rowsFromWorkbook(workbook, sheet)
}

function parseInstallments(row: unknown[], header: string[]): Array<Record<string, unknown>> | { error: string } {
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
      byNo.set(n, current)
      continue
    }
    if (field === 'amount') {
      const parsed = parseNumberCell(raw)
      if ('error' in parsed) return { error: `Invalid installment ${n} amount` }
      if ('value' in parsed) {
        current.amount = parsed.value
      }
    } else if (field === 'date') {
      current.date = raw
    } else if (field === 'rate' || field === 'conversion rate') {
      const parsed = parseNumberCell(raw)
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
  const numbered = [...byNo.values()].filter((item) => Number(item.amount || item.amountUsd || 0) > 0)
    .map((item) => convertSheetInstallmentToUsd(item))
  if (numbered.length > 0) return numbered
  return parsePskovPaymentGroups(row, header)
}

/**
 * Pskov Excel: one Rate, then repeating Date / Amount / Mode / Informed By.
 * Pending = Total Amount − Total Received (negative = excess).
 */
export function parsePskovPaymentGroups(
  row: unknown[],
  header: string[],
): Array<Record<string, unknown>> {
  const keys = header.map((value) => headerKey(value))
  if (keys.some((key) => /^(?:installment|instalment|instl|inst)\s*\d+/.test(key))) return []

  let start = keys.findIndex((key, idx) => {
    if (/^(?:installment|instalment)/.test(key)) return false
    return key === 'rate' || (key === 'date' && keys[idx + 1] === 'amount')
  })
  if (start < 0) return []

  let i = start
  let sharedRate: number | undefined
  if (keys[i] === 'rate') {
    sharedRate = numberAt(row, i)
    i += 1
  }

  const out: Array<Record<string, unknown>> = []
  let n = 1
  while (i < keys.length) {
    const dateKey = keys[i]
    const amountKey = keys[i + 1]
    if (dateKey === 'date' && amountKey === 'amount') {
      const amount = numberAt(row, i + 1)
      const modeKey = keys[i + 2]
      const retainKey = keys[i + 3]
      const hasMode = modeKey === 'mode'
      const hasRetain = retainKey === 'informed by' || retainKey === 'retain by' || retainKey === 'informedby'
      if (amount && amount > 0) {
        const inst: Record<string, unknown> = {
          installmentNo: n,
          installmentNumber: n,
          status: 'success',
          amount,
          date: cell(row, i),
          mode: hasMode ? cell(row, i + 2) : '',
          retainBy: hasRetain ? cell(row, i + 3) : '',
        }
        if (sharedRate && sharedRate > 0) {
          inst.rate = sharedRate
          inst.exchangeRate = sharedRate
        }
        out.push(convertSheetInstallmentToUsd(inst))
        n += 1
      }
      i += hasRetain ? 4 : hasMode ? 3 : 2
      continue
    }
    i += 1
  }
  return out
}

export type ValidateSpreadsheetOptions = {
  universityCode?: string
  session?: string
  year?: string
  /** When true, selected university / session / year replace sheet values. */
  applyPlacement?: boolean
}

export function validateSpreadsheetRows(
  rows: unknown[][],
  options: ValidateSpreadsheetOptions,
): {
  rowsRead: number
  valid: ValidatedStudentRow[]
  invalidRows: ImportIssue[]
  missingRequired: ImportIssue[]
  duplicateSdmIds: Array<{ sdmId: string; excelRows: number[] }>
  warnings: ImportWarning[]
} {
  const { headerIndex, columns } = findHeaderRow(rows)
  const header = (rows[headerIndex] || []).map(String)
  const componentCols = findComponentFeeColumns(header)
  const namedCols = findNamedAddOnColumns(header)
  const fallbackCode = options.universityCode?.trim()
  if (fallbackCode && !getUniversityByCode(fallbackCode)) {
    throw new Error(`Unknown --university-code "${fallbackCode}"`)
  }

  const valid: ValidatedStudentRow[] = []
  const invalidRows: ImportIssue[] = []
  const missingRequired: ImportIssue[] = []
  const warnings: ImportWarning[] = []
  const seenSdm = new Map<string, number>()
  const duplicateSdmIds: Array<{ sdmId: string; excelRows: number[] }> = []
  let rowsRead = 0

  for (let i = headerIndex + 1; i < rows.length; i++) {
    const row = rows[i] || []
    if (isBlankRow(row)) continue
    rowsRead += 1
    const excelRow = i + 1
    const studentName = cell(row, columns.name)
    const sdmRaw = cell(row, columns.sdmId)
    const sdmId = canonicalSdmId(sdmRaw)

    if (!studentName && !sdmId) continue
    if (!studentName) {
      const issue = { excelRow, reason: 'Missing Student Name', studentName: undefined, sdmId: sdmRaw || undefined }
      missingRequired.push(issue)
      invalidRows.push(issue)
      continue
    }

    if (sdmId) {
      if (seenSdm.has(sdmId)) {
        const first = seenSdm.get(sdmId)!
        const existingDup = duplicateSdmIds.find((d) => d.sdmId === sdmId)
        if (existingDup) existingDup.excelRows.push(excelRow)
        else duplicateSdmIds.push({ sdmId, excelRows: [first, excelRow] })
        invalidRows.push({
          excelRow,
          reason: `Duplicate SDM ID (first seen at row ${first})`,
          studentName,
          sdmId,
        })
        continue
      }
      seenSdm.set(sdmId, excelRow)
    }

    const sessionRaw = options.applyPlacement && options.session
      ? options.session
      : cell(row, columns.session) || options.session || ''
    const yearRaw = options.applyPlacement && options.year
      ? options.year
      : cell(row, columns.year) || options.year || ''
    const year = resolveYearOfStudy({
      yearRaw,
      courseRaw: cell(row, columns.course),
      sessionRaw,
    })
    if (!year.ok) {
      invalidRows.push({ excelRow, reason: year.error, studentName, sdmId })
      continue
    }

    const universityRaw = options.applyPlacement && fallbackCode
      ? ''
      : (cell(row, columns.university) || cell(row, columns.universityCode))
    const university = resolveUniversity(universityRaw, fallbackCode)
    if (!university.ok) {
      invalidRows.push({ excelRow, reason: university.error, studentName, sdmId })
      continue
    }

    const email = parseEmail(cell(row, columns.email))
    if (!email.ok) {
      invalidRows.push({ excelRow, reason: email.error, studentName, sdmId })
      continue
    }

    const phone = parsePhone(cell(row, columns.phone))
    if (!phone.ok) {
      invalidRows.push({ excelRow, reason: phone.error, studentName, sdmId })
      continue
    }

    const currency = parseImportCurrency(cell(row, columns.currency))
    if (!currency.ok) {
      invalidRows.push({ excelRow, reason: currency.error, studentName, sdmId })
      continue
    }

    const fixedCell = parseNumberCell(cell(row, columns.fixed))
    const receivedCell = parseNumberCell(cell(row, columns.received))
    const pendingCell = parseNumberCell(cell(row, columns.pending))
    if ('error' in fixedCell) {
      invalidRows.push({ excelRow, reason: `Invalid Total Due: ${fixedCell.error}`, studentName, sdmId })
      continue
    }
    if ('error' in receivedCell) {
      invalidRows.push({ excelRow, reason: `Invalid Received: ${receivedCell.error}`, studentName, sdmId })
      continue
    }
    if ('error' in pendingCell) {
      invalidRows.push({ excelRow, reason: `Invalid Pending: ${pendingCell.error}`, studentName, sdmId })
      continue
    }

    const rawFixed = 'value' in fixedCell ? fixedCell.value : 0
    const fixed = Math.round(rawFixed)
    const received = 'value' in receivedCell ? receivedCell.value : 0
    if (received < 0) {
      invalidRows.push({ excelRow, reason: 'Received cannot be negative', studentName, sdmId })
      continue
    }

    const sheetPending = 'value' in pendingCell ? pendingCell.value : undefined
    const session = String(sessionRaw || '').trim().replace(/\s+/g, '')
    const { components, addonUpdate } = resolveRowAddOnComponents({
      row,
      componentCols,
      namedCols,
      fixed,
      received,
      sheetPending,
      yearOfStudy: year.currentYearOfStudy,
      session,
    })
    const calculatedPending = calculateFees(components.fixed, components.received).pending
    const resolved = resolveImportedFees(components.fixed, components.received, components.usedSheetPending ? components.pending : undefined)
    const fees = { fixed: components.fixed, received: components.received, pending: components.pending }
    const rowWarnings: string[] = []
    if (components.sheetPaidSplit) {
      rowWarnings.push(`Tuition/Mess/Admin split taken from sheet (Due ${components.fixed}, Received ${components.received})`)
    } else if (components.foldedAddOns) {
      rowWarnings.push(`Mess/Admin folded into Total Due (${fixed} → ${components.fixed})`)
    } else if (resolved.usedSheetPending && fees.pending !== calculatedPending) {
      rowWarnings.push(`Pending ${fees.pending} kept from sheet (Fixed-Received is ${calculatedPending})`)
    }

    const installments = parseInstallments(row, header)
    if ('error' in installments) {
      invalidRows.push({ excelRow, reason: installments.error, studentName, sdmId })
      continue
    }

    valid.push({
      excelRow,
      sdmId,
      name: studentName,
      email: email.email,
      phone: phone.phone,
      session,
      program: year.program,
      sourceCourse: year.sourceCourse,
      sourceYearOfStudy: year.sourceYearOfStudy,
      yearLabel: year.yearLabel,
      enrollmentYearOfStudy: year.enrollmentYearOfStudy,
      currentYearOfStudy: year.currentYearOfStudy,
      yearManualOverride: year.yearManualOverride,
      branch: defaultImportBranch(cell(row, columns.branch)),
      counsellor: defaultImportAgent(cell(row, columns.counsellor)),
      admissionType: cell(row, columns.admissionType) || 'Fresh',
      mode: cell(row, columns.mode) || 'Per Year',
      currency: currency.currency,
      srNo: cell(row, columns.sno) || String(valid.length + 1),
      university: university.university,
      fees,
      hostelFee: 'hostelFee' in components ? Number(components.hostelFee || 0) : 0,
      messOptedIn: components.messOptedIn,
      messCharges: components.messCharges,
      messReceived: 'messReceived' in components ? Number(components.messReceived || 0) : undefined,
      messPending: 'messPending' in components ? Number(components.messPending || 0) : undefined,
      otacOptedIn: components.otacOptedIn,
      otac: components.otac,
      otacReceived: 'otacReceived' in components ? Number(components.otacReceived || 0) : undefined,
      otacPending: 'otacPending' in components ? Number(components.otacPending || 0) : undefined,
      tuitionReceived: 'tuitionReceived' in components ? Number(components.tuitionReceived || 0) : undefined,
      sheetPaidSplit: Boolean(components.sheetPaidSplit || addonUpdate),
      paymentStatus: derivePaymentStatusFromFees(fees.fixed, fees.received, fees.pending),
      accountSetupRequired: !phone.phone,
      installments,
      warnings: rowWarnings,
    })
    for (const message of rowWarnings) warnings.push({ excelRow, message })
  }

  return { rowsRead, valid, invalidRows, missingRequired, duplicateSdmIds, warnings }
}
