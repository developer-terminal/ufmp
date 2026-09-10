/**
 * Authoritative fee calculation model (Phase 5).
 *
 * Source of truth:
 * - When installment/paymentHistory rows exist → Received = sum(successful installments)
 * - Otherwise → Received = stored paidFee
 * - Fixed = totalFee (or academic+hostel+mess, or latest yearFees row)
 * - Pending = Fixed − Received (negative = overpayment / credit)
 *
 * Stored paidFee/pendingFee/totalFee are denormalized caches updated on every mutation.
 * List/dashboard aggregations read the cache; detail uses the same cached scalars in API responses.
 */
import {
  calculateFees,
  derivePaymentStatusFromFees,
  normalizeCurrency,
  normalizeFixed,
  normalizeReceived,
  type SupportedCurrency,
} from './feeCalc.js'
import { computeStudentOverdueFee } from './studentOverdue.js'

export type PaymentStatus = 'paid' | 'pending' | 'partial' | 'overdue'

export type NormalizedInstallment = {
  id: string
  installmentNo: number
  installmentNumber: number
  date: string
  rate: number
  exchangeRate: number
  amount: number
  inrAmount: number
  amountUsd: number
  mode: string
  retainBy: string
  otherDetail: string
  otherReference: string
  universityName: string
  status: string
  receiptUrl: string
}

export type StudentFeeTotals = {
  fixed: number
  received: number
  pending: number
  academicFee: number
  paymentStatus: PaymentStatus
  currency: SupportedCurrency
}

export type FeeReconciliationRow = {
  studentId: string
  sdmId: string
  name: string
  currency: string
  storedPaidFee: number
  calculatedPaidFee: number
  storedPendingFee: number
  calculatedPendingFee: number
  paidDiff: number
  pendingDiff: number
  installmentCount: number
}

function rawInstallments(doc: Record<string, unknown>): Array<Record<string, unknown>> {
  const raw = doc.installments ?? doc.paymentHistory
  return Array.isArray(raw) ? raw as Array<Record<string, unknown>> : []
}

export function hasInstallmentLedger(doc: Record<string, unknown>): boolean {
  return rawInstallments(doc).length > 0
}

/**
 * Normalize installment rows.
 * USD/RUB: `amount` is student currency — never divide by rate.
 * INR: `amount` is INR.
 */
export function normalizeInstallments(
  raw: Array<Record<string, unknown>> | undefined,
  currency: string = 'USD',
): NormalizedInstallment[] {
  const cur = normalizeCurrency(currency)
  return (raw || []).map((inst, idx) => {
    const rate = Number(inst.rate || inst.exchangeRate || 85.5)
    const installmentNo = Number(inst.installmentNo || inst.installmentNumber || idx + 1)
    const inputAmount = Number(inst.amount || 0)
    let amountUsd = Number(inst.amountUsd)
    let inrAmount = Number(inst.inrAmount)

    if (cur === 'INR') {
      if (!Number.isFinite(inrAmount) || inrAmount <= 0) {
        inrAmount = Number.isFinite(inputAmount) && inputAmount > 0 ? inputAmount : 0
      }
      if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
        amountUsd = rate > 1 && inrAmount > 0
          ? Math.round((inrAmount / rate) * 100) / 100
          : inrAmount
      }
    } else {
      if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
        amountUsd = Number.isFinite(inputAmount) && inputAmount > 0 ? inputAmount : 0
      }
      if (!Number.isFinite(inrAmount) || inrAmount <= 0) {
        inrAmount = rate > 1 ? Math.round(amountUsd * rate) : Math.round(amountUsd)
      }
    }

    const dateVal = inst.date
    const dateStr = dateVal instanceof Date
      ? dateVal.toISOString().split('T')[0]
      : String(dateVal || new Date().toISOString().split('T')[0])

    const canonicalAmount = cur === 'INR' ? inrAmount : amountUsd

    return {
      id: String(inst.id || `inst-${installmentNo}-${Date.now()}`),
      installmentNo,
      installmentNumber: installmentNo,
      date: dateStr,
      rate,
      exchangeRate: rate,
      amount: canonicalAmount,
      inrAmount,
      amountUsd,
      mode: String(inst.mode || 'Quick'),
      retainBy: String(inst.retainBy || ''),
      otherDetail: String(inst.otherDetail || ''),
      otherReference: String(inst.otherReference || ''),
      universityName: String(inst.universityName || ''),
      status: String(inst.status || 'success'),
      receiptUrl: String(inst.receiptUrl || ''),
    }
  }).sort((a, b) => a.installmentNo - b.installmentNo)
}

export function calcPaidFromInstallments(
  installments: NormalizedInstallment[],
  currency: string = 'USD',
): number {
  const cur = normalizeCurrency(currency)
  return installments
    .filter((p) => p.status === 'success' || !p.status)
    .reduce((sum, p) => {
      if (cur === 'INR') return sum + (p.inrAmount || p.amount || 0)
      return sum + (p.amountUsd || p.amount || 0)
    }, 0)
}

export function resolveFixedFee(
  doc: Record<string, unknown>,
  overrides?: {
    totalFee?: unknown
    academicFee?: unknown
    hostelFee?: unknown
    messCharges?: unknown
    yearFees?: Array<Record<string, unknown>>
  },
): number {
  const hostelFee = Number(overrides?.hostelFee ?? doc.hostelFee ?? 0)
  const messCharges = Number(overrides?.messCharges ?? doc.messCharges ?? 0)
  let academicFee = Number(overrides?.academicFee ?? doc.academicFee ?? 0)

  if (overrides?.totalFee != null) {
    const fixed = normalizeFixed(overrides.totalFee)
    if (fixed > 0) return fixed
  }

  let fixed = normalizeFixed(doc.totalFee)
  const yearFees = overrides?.yearFees ?? (doc.yearFees as Array<Record<string, unknown>> | undefined) ?? []
  if (!fixed && yearFees.length > 0) {
    const latest = yearFees[yearFees.length - 1]
    fixed = normalizeFixed(latest.combinedFixed || latest.tuitionFixed || 0)
  }
  if (!fixed && (academicFee || hostelFee || messCharges)) {
    fixed = normalizeFixed(academicFee + hostelFee + messCharges)
  }
  if (!academicFee && fixed) {
    academicFee = Math.max(0, fixed - hostelFee - messCharges)
  }
  return fixed
}

export function resolveReceivedFee(
  doc: Record<string, unknown>,
  installments?: NormalizedInstallment[],
  explicitPaidFee?: unknown,
): number {
  const currency = normalizeCurrency(doc.currency)
  const ledger = installments ?? normalizeInstallments(rawInstallments(doc), currency)
  if (ledger.length > 0) {
    return normalizeReceived(calcPaidFromInstallments(ledger, currency))
  }
  if (explicitPaidFee != null) {
    return normalizeReceived(explicitPaidFee)
  }
  return normalizeReceived(doc.paidFee)
}

/**
 * Authoritative calculation from document + optional mutation inputs.
 * Used on writes and reconciliation — NOT for list API display (use storedFeeTotals).
 */
export function computeStudentFeeTotals(
  doc: Record<string, unknown>,
  overrides?: {
    totalFee?: unknown
    paidFee?: unknown
    academicFee?: unknown
    hostelFee?: unknown
    messCharges?: unknown
    installments?: Array<Record<string, unknown>>
    paymentHistory?: Array<Record<string, unknown>>
    yearFees?: Array<Record<string, unknown>>
  },
): StudentFeeTotals {
  const currency = normalizeCurrency(doc.currency)
  const hostelFee = Number(overrides?.hostelFee ?? doc.hostelFee ?? 0)
  const messCharges = Number(overrides?.messCharges ?? doc.messCharges ?? 0)

  const fixed = resolveFixedFee(doc, overrides)
  const rawLedger = overrides?.paymentHistory ?? overrides?.installments ?? rawInstallments(doc)
  const installments = normalizeInstallments(rawLedger, currency)
  const received = resolveReceivedFee(doc, installments, overrides?.paidFee)

  const fees = calculateFees(fixed, received)
  let academicFee = overrides?.academicFee != null
    ? Number(overrides.academicFee)
    : Number(doc.academicFee || 0)
  if (!academicFee && fees.fixed) {
    academicFee = Math.max(0, fees.fixed - hostelFee - messCharges)
  }

  const yearFees = overrides?.yearFees ?? (doc.yearFees as Array<Record<string, unknown>> | undefined) ?? []
  const allocatedYearFees = yearFees.length
    ? allocatePaymentToYearFees(yearFees, fees.received)
    : []
  const overdueAmount = allocatedYearFees.length
    ? computeStudentOverdueFee({ yearFees: allocatedYearFees })
    : 0

  return {
    fixed: fees.fixed,
    received: fees.received,
    pending: fees.pending,
    academicFee,
    paymentStatus: derivePaymentStatusFromFees(fees.fixed, fees.received, fees.pending, overdueAmount) as PaymentStatus,
    currency,
  }
}

/**
 * API response totals — always from denormalized stored scalars so list/detail/dashboard agree.
 */
export function storedFeeTotals(doc: Record<string, unknown>): StudentFeeTotals {
  const currency = normalizeCurrency(doc.currency)
  const fixed = resolveFixedFee(doc)
  const received = normalizeReceived(doc.paidFee)
  const storedPending = Number(doc.pendingFee)
  const pending = Number.isFinite(storedPending)
    ? Math.round(storedPending)
    : calculateFees(fixed, received).pending
  const fees = { fixed, received, pending }

  return {
    ...fees,
    academicFee: Number(doc.academicFee || Math.max(0, fees.fixed - Number(doc.hostelFee || 0) - Number(doc.messCharges || 0))),
    paymentStatus: derivePaymentStatusFromFees(fees.fixed, fees.received, fees.pending) as PaymentStatus,
    currency,
  }
}

export function buildStoredFeePatch(totals: StudentFeeTotals): {
  totalFee: number
  paidFee: number
  pendingFee: number
  paymentStatus: PaymentStatus
  academicFee: number
} {
  return {
    totalFee: totals.fixed,
    paidFee: totals.received,
    pendingFee: totals.pending,
    paymentStatus: totals.paymentStatus,
    academicFee: totals.academicFee,
  }
}

export function reconcileStudentFees(doc: Record<string, unknown>): FeeReconciliationRow {
  const stored = storedFeeTotals(doc)
  const calculated = computeStudentFeeTotals(doc)
  return {
    studentId: String(doc._id || doc.id || ''),
    sdmId: String(doc.sdmId || ''),
    name: String(doc.name || doc.studentName || ''),
    currency: stored.currency,
    storedPaidFee: stored.received,
    calculatedPaidFee: calculated.received,
    storedPendingFee: stored.pending,
    calculatedPendingFee: calculated.pending,
    paidDiff: calculated.received - stored.received,
    pendingDiff: calculated.pending - stored.pending,
    installmentCount: rawInstallments(doc).length,
  }
}

export function feesAreConsistent(doc: Record<string, unknown>): boolean {
  const row = reconcileStudentFees(doc)
  return row.paidDiff === 0 && row.pendingDiff === 0
}

export function installmentLedgerFingerprint(installments: NormalizedInstallment[]): string {
  const payload = installments.map((inst) => ({
    n: inst.installmentNo,
    a: inst.amountUsd,
    i: inst.inrAmount,
    s: inst.status,
    d: inst.date,
  }))
  return JSON.stringify(payload)
}

export function feeMutationFingerprint(
  studentId: string,
  totals: StudentFeeTotals,
  installments: NormalizedInstallment[],
): string {
  return JSON.stringify({
    studentId,
    fixed: totals.fixed,
    received: totals.received,
    ledger: installmentLedgerFingerprint(installments),
  })
}

export type FeeValidationResult =
  | { ok: true }
  | { ok: false; status: 400; error: string; code: string }

export function validateInstallmentRows(
  raw: Array<Record<string, unknown>> | undefined,
): FeeValidationResult {
  for (const inst of raw || []) {
    for (const key of ['amount', 'amountUsd', 'inrAmount'] as const) {
      const value = inst[key]
      if (value != null && value !== '' && Number(value) < 0) {
        const no = Number(inst.installmentNo || inst.installmentNumber || 0) || '?'
        return {
          ok: false,
          status: 400,
          error: `Installment ${no} amount cannot be negative`,
          code: 'INVALID_INSTALLMENT_AMOUNT',
        }
      }
    }
  }
  return { ok: true }
}

export function validateFeeAmounts(
  totals: StudentFeeTotals,
  installments: NormalizedInstallment[],
): FeeValidationResult {
  if (totals.fixed < 0) {
    return { ok: false, status: 400, error: 'Total fee cannot be negative', code: 'INVALID_TOTAL_FEE' }
  }
  if (totals.received < 0) {
    return { ok: false, status: 400, error: 'Paid fee cannot be negative', code: 'INVALID_PAID_FEE' }
  }

  for (const inst of installments) {
    const amt = inst.inrAmount || inst.amountUsd || inst.amount
    if (Number(amt) < 0) {
      return {
        ok: false,
        status: 400,
        error: `Installment ${inst.installmentNo} amount cannot be negative`,
        code: 'INVALID_INSTALLMENT_AMOUNT',
      }
    }
    if (inst.status === 'success' || !inst.status) {
      if (!Number.isFinite(Number(amt))) {
        return {
          ok: false,
          status: 400,
          error: `Installment ${inst.installmentNo} has an invalid amount`,
          code: 'INVALID_INSTALLMENT_AMOUNT',
        }
      }
    }
  }

  return { ok: true }
}

export function syncYearFeesFromTotals(
  yearFees: Array<Record<string, unknown>>,
  totals: StudentFeeTotals & { hostelFee?: number; messCharges?: number },
): Array<Record<string, unknown>> {
  return allocatePaymentToYearFees(yearFees, totals.received)
}

function yearRowCombinedFixed(row: Record<string, unknown>): number {
  return normalizeFixed(row.combinedFixed ?? row.tuitionFixed ?? 0)
}

/** Apply total received oldest academic year first — keeps overdue accurate. */
export function allocatePaymentToYearFees(
  yearFees: Array<Record<string, unknown>>,
  totalReceived: unknown,
): Array<Record<string, unknown>> {
  if (!yearFees.length) return yearFees

  const order = yearFees
    .map((row, index) => ({ index, year: String(row.academicYear || `__${index}`) }))
    .sort((a, b) => a.year.localeCompare(b.year))

  let remaining = normalizeReceived(totalReceived)
  const updated = yearFees.map((entry) => ({ ...entry }))

  for (const { index } of order) {
    const entry = updated[index]
    const combinedFixed = yearRowCombinedFixed(entry)
    const combinedReceived = Math.min(remaining, combinedFixed)
    remaining -= combinedReceived
    const combinedPending = Math.max(0, combinedFixed - combinedReceived)

    const tuitionFixed = normalizeFixed(entry.tuitionFixed ?? combinedFixed)
    const hostelFixed = normalizeFixed(entry.hostelFixed ?? 0)
    const messFixed = normalizeFixed(entry.messFixed ?? 0)

    let rowRemaining = combinedReceived
    const tuitionReceived = Math.min(rowRemaining, tuitionFixed)
    rowRemaining -= tuitionReceived
    const hostelReceived = Math.min(rowRemaining, hostelFixed)
    rowRemaining -= hostelReceived
    const messReceived = Math.min(rowRemaining, messFixed)

    updated[index] = {
      ...entry,
      combinedFixed,
      combinedReceived,
      combinedPending,
      tuitionFixed,
      tuitionReceived,
      tuitionPending: Math.max(0, tuitionFixed - tuitionReceived),
      hostelFixed,
      hostelReceived,
      hostelPending: Math.max(0, hostelFixed - hostelReceived),
      messFixed,
      messReceived,
      messPending: Math.max(0, messFixed - messReceived),
    }
  }

  return updated
}
