/**
 * SDM ID is the unique student key. Portal data always wins.
 * Imports may insert a new student or fill blank fields — never overwrite
 * populated values or create a second record for the same SDM.
 */
import { calculateFees, derivePaymentStatusFromFees } from './feeCalc.js'

const PLACEHOLDERS = new Set(['', 'not available', 'n/a', 'na', '—', '-', 'null', 'undefined'])

export function isBlankText(value: unknown): boolean {
  if (value == null) return true
  const v = String(value).trim().toLowerCase()
  return !v || PLACEHOLDERS.has(v)
}

export function isBlankNumber(value: unknown): boolean {
  if (value == null || value === '') return true
  const n = Number(value)
  return !Number.isFinite(n) || n === 0
}

const TEXT_FIELDS = [
  'name', 'studentName', 'email', 'phone', 'contact', 'passportNumber',
  'address', 'state', 'city', 'pinCode',
  'fatherName', 'fatherPhone', 'fatherEmail',
  'motherName', 'motherPhone', 'motherEmail',
  'guardianName', 'guardianPhone', 'guardianRelation',
  'session', 'sessionId', 'program', 'sourceCourse', 'sourceYearOfStudy',
  'course', 'yearOfStudy', 'branch', 'branchName', 'counsellor', 'agentName',
  'admissionType', 'mode', 'packageType', 'currency', 'status', 'remark',
  'hostelBlock', 'hostelRoom', 'srNo',
] as const

const NUMBER_FIELDS = [
  'academicFee', 'hostelFee', 'messCharges', 'otherCharges',
  'otac', 'messReceived', 'messPending', 'otacReceived', 'otacPending',
  'tuitionReceived', 'tuitionPending',
  'totalFee', 'paidFee', 'pendingFee',
  'enrollmentYearOfStudy', 'currentYearOfStudy', 'yearManualOverride',
] as const

function installmentNo(item: Record<string, unknown>, fallback = 0): number {
  const n = Number(item.installmentNo || item.installmentNumber || fallback)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

export function mergeInstallments(
  existingRaw: unknown,
  incomingRaw: unknown,
): { merged: Array<Record<string, unknown>>; added: Array<Record<string, unknown>> } {
  const existing = Array.isArray(existingRaw) ? existingRaw as Array<Record<string, unknown>> : []
  const incoming = Array.isArray(incomingRaw) ? incomingRaw as Array<Record<string, unknown>> : []
  const byNo = new Map<number, Record<string, unknown>>()
  existing.forEach((item, index) => {
    const no = installmentNo(item, index + 1)
    if (!byNo.has(no)) byNo.set(no, item)
  })
  const added: Array<Record<string, unknown>> = []
  for (const item of incoming) {
    const no = installmentNo(item, 0)
    if (!no || byNo.has(no)) continue
    byNo.set(no, item)
    added.push(item)
  }
  const merged = [...byNo.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, item]) => item)
  return { merged, added }
}

export function mergeYearFees(
  existingRaw: unknown,
  incomingRaw: unknown,
): Array<Record<string, unknown>> | undefined {
  const existing = Array.isArray(existingRaw) ? existingRaw as Array<Record<string, unknown>> : []
  const incoming = Array.isArray(incomingRaw) ? incomingRaw as Array<Record<string, unknown>> : []
  if (incoming.length === 0) return undefined
  const seen = new Set(
    existing.map((row) => String(row.academicYear || '').trim().toLowerCase()).filter(Boolean),
  )
  const extra = incoming.filter((row) => {
    const key = String(row.academicYear || '').trim().toLowerCase()
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
  if (extra.length === 0) return existing.length ? undefined : incoming
  return [...existing, ...extra]
}

function mergeNestedPerson(
  existing: Record<string, unknown> | undefined,
  incoming: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!incoming) return undefined
  const current = existing && typeof existing === 'object' ? existing : {}
  const next: Record<string, unknown> = { ...current }
  let changed = false
  for (const key of ['name', 'phone', 'email'] as const) {
    if (isBlankText(current[key]) && !isBlankText(incoming[key])) {
      next[key] = incoming[key]
      changed = true
    }
  }
  return changed ? next : undefined
}

const SHEET_SPLIT_FIELDS = [
  'academicFee', 'hostelFee', 'messCharges', 'otac',
  'messReceived', 'messPending', 'otacReceived', 'otacPending',
  'tuitionReceived', 'tuitionPending',
  'messOptedIn', 'otacOptedIn', 'totalFee', 'paidFee', 'pendingFee', 'paymentStatus',
] as const

/** When the sheet has explicit Tuition/Mess/OTAC paid columns, those figures replace stored add-on splits. */
export function applySheetPaidSplitPatch(
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>,
  enabled?: boolean,
): Record<string, unknown> {
  if (!enabled) return {}
  const patch: Record<string, unknown> = {}
  for (const key of SHEET_SPLIT_FIELDS) {
    if (incoming[key] != null && incoming[key] !== existing[key]) {
      patch[key] = incoming[key]
    }
  }
  return patch
}

function installmentPaid(item: Record<string, unknown>): number {
  const status = String(item.status || 'success').toLowerCase()
  if (status === 'failed') return 0
  const usd = Number(item.amountUsd || item.amount || 0)
  return Number.isFinite(usd) && usd > 0 ? usd : 0
}

/**
 * Build a $set patch that only fills blank portal fields from the import payload.
 * Returns {} when the SDM already has every incoming value.
 */
export function mergeIncomingIntoExisting(
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>,
): Record<string, unknown> {
  const patch: Record<string, unknown> = {}

  for (const key of TEXT_FIELDS) {
    if (isBlankText(existing[key]) && !isBlankText(incoming[key])) {
      patch[key] = incoming[key]
    }
  }

  for (const key of NUMBER_FIELDS) {
    if (isBlankNumber(existing[key]) && !isBlankNumber(incoming[key])) {
      patch[key] = incoming[key]
    }
  }

  for (const key of ['messOptedIn', 'otacOptedIn'] as const) {
    if (existing[key] == null && incoming[key] != null) {
      patch[key] = incoming[key]
    }
  }

  if (isBlankText(existing.paymentStatus) && incoming.paymentStatus) {
    patch.paymentStatus = incoming.paymentStatus
  }

  const father = mergeNestedPerson(
    existing.father as Record<string, unknown> | undefined,
    incoming.father as Record<string, unknown> | undefined,
  )
  if (father) patch.father = father

  const mother = mergeNestedPerson(
    existing.mother as Record<string, unknown> | undefined,
    incoming.mother as Record<string, unknown> | undefined,
  )
  if (mother) patch.mother = mother

  const yearFees = mergeYearFees(existing.yearFees, incoming.yearFees)
  if (yearFees) patch.yearFees = yearFees

  const ledger = existing.installments ?? existing.paymentHistory
  const { merged, added } = mergeInstallments(ledger, incoming.installments ?? incoming.paymentHistory)
  if (added.length > 0) {
    patch.installments = merged
    patch.paymentHistory = merged
    const addedPaid = added.reduce((sum, item) => sum + installmentPaid(item), 0)
    if (addedPaid > 0) {
      const total = Number(
        !isBlankNumber(existing.totalFee) ? existing.totalFee : (patch.totalFee ?? incoming.totalFee ?? 0),
      )
      const paid = Number(existing.paidFee || 0) + addedPaid
      patch.paidFee = paid
      const fees = calculateFees(total, paid)
      patch.pendingFee = fees.pending
      patch.paymentStatus = derivePaymentStatusFromFees(fees.fixed, fees.received, fees.pending)
    }
  }

  if (incoming.feeRecords && (!Array.isArray(existing.feeRecords) || existing.feeRecords.length === 0)) {
    patch.feeRecords = incoming.feeRecords
  }

  if (existing.accountSetupRequired && !isBlankText(patch.phone || existing.phone)) {
    patch.accountSetupRequired = false
  }

  return patch
}

export function isDuplicateKeyError(err: unknown): boolean {
  const code = (err as { code?: number })?.code
  if (code === 11000) return true
  const message = String((err as { message?: string })?.message || '')
  return /E11000|duplicate key/i.test(message)
}
