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
import { EXCHANGE_RATES, TSMU_EXCHANGE, isTsmuUniversityRef } from './exchangeRates.js'
import { addOnDue, composeTotalDue } from './feeAddOns.js'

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
  remark: string
  appliedTo: 'tuition' | 'mess' | 'otac'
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

function positiveMoney(value: number): boolean {
  return Number.isFinite(value) && value > 0
}

function usdFromInr(amountInr: number, rate: number): number {
  if (!positiveMoney(amountInr) || !positiveMoney(rate)) return 0
  return Math.round((amountInr / rate) * 100) / 100
}

/** TSMU business rule: RUB = INR × rate (default 1.5). */
function rubFromInr(amountInr: number, rate = TSMU_EXCHANGE.INR_TO_RUB): number {
  if (!positiveMoney(amountInr) || !positiveMoney(rate)) return 0
  return Math.round(amountInr * rate * 100) / 100
}

/**
 * Master-data / Excel installment columns: Amount is always INR when a conversion
 * rate is present. Convert any INR size (₹500 or ₹5,00,000) to USD.
 * Idempotent if amountUsd is already amount / rate.
 *
 * TSMU exception: rate is INR→RUB multiplier (1.5), so RUB = INR × rate.
 */
export function convertSheetInstallmentToUsd(
  item: Record<string, unknown>,
  options?: { university?: string | null; currency?: string | null },
): Record<string, unknown> {
  const rate = Number(item.rate || item.exchangeRate || 0)
  const amount = Number(item.amount || 0)
  if (!(rate > 0) || !(amount > 0)) return item

  const tsmu = isTsmuUniversityRef(options?.university)
    || isTsmuUniversityRef(String(item.university || item.universityCode || ''))
  const cur = String(options?.currency || item.currency || '').toUpperCase()

  // TSMU: INR × 1.5 → RUB (amountUsd field holds student-currency RUB)
  if (tsmu || cur === 'RUB') {
    const multiplier = rate > 0 && rate < 10 ? rate : TSMU_EXCHANGE.INR_TO_RUB
    const expectedRub = rubFromInr(amount, multiplier)
    const currentRub = Number(item.amountUsd || 0)
    const alreadyConverted = currentRub > 0
      && Math.abs(currentRub - amount) > 0.05
      && Math.abs(currentRub - expectedRub) <= 1
    if (alreadyConverted) {
      return {
        ...item,
        rate: multiplier,
        exchangeRate: multiplier,
        inrAmount: Number(item.inrAmount || amount),
        amountUsd: currentRub,
      }
    }
    return {
      ...item,
      rate: multiplier,
      exchangeRate: multiplier,
      inrAmount: amount,
      amountUsd: expectedRub,
    }
  }

  if (!(rate > 1)) return item

  const currentUsd = Number(item.amountUsd || 0)
  const expectedUsd = usdFromInr(amount, rate)
  const alreadyConverted = currentUsd > 0
    && Math.abs(currentUsd - amount) > 0.05
    && Math.abs(currentUsd - expectedUsd) <= 1
  if (alreadyConverted) {
    return {
      ...item,
      rate,
      exchangeRate: rate,
      inrAmount: Number(item.inrAmount || amount),
      amountUsd: currentUsd,
    }
  }

  return {
    ...item,
    rate,
    exchangeRate: rate,
    inrAmount: amount,
    amountUsd: expectedUsd,
  }
}

/**
 * Legacy rows where Excel INR was copied into amountUsd.
 * Sheet imports should use convertSheetInstallmentToUsd / sheetAmountsAreInr instead.
 */
function installmentAmountIsInr(
  amount: number,
  amountUsd: number,
  rate: number,
  totalDue = 0,
): boolean {
  if (!positiveMoney(rate) || rate < 20 || !positiveMoney(amount)) return false
  const usdCopiedFromAmount = !positiveMoney(amountUsd) || Math.abs(amountUsd - amount) < 0.05
  if (!usdCopiedFromAmount) return false
  if (amount >= 100000) return true
  return amount >= 20000 && totalDue > 0 && amount >= totalDue * 2.5
}

/**
 * Normalize installment rows.
 * USD/RUB: `amountUsd` is student currency. When the sheet stored INR + rate,
 * convert with that rate (never show ₹191,500 as $191,500).
 * INR: `amount` / `inrAmount` is INR.
 */
export function normalizeInstallments(
  raw: Array<Record<string, unknown>> | undefined,
  currency: string = 'USD',
  options?: { totalDue?: number; sheetAmountsAreInr?: boolean; university?: string | null },
): NormalizedInstallment[] {
  const cur = normalizeCurrency(currency)
  const totalDue = Number(options?.totalDue || 0)
  const fromSheet = Boolean(options?.sheetAmountsAreInr)
  const tsmu = isTsmuUniversityRef(options?.university) || cur === 'RUB'
  return (raw || []).map((inst, idx) => {
    const parsedRate = Number(inst.rate || inst.exchangeRate || 0)
    const rate = positiveMoney(parsedRate)
      ? parsedRate
      : (tsmu ? TSMU_EXCHANGE.INR_TO_RUB : EXCHANGE_RATES.USD_TO_INR)
    const installmentNo = Number(inst.installmentNo || inst.installmentNumber || idx + 1)
    const inputAmount = Number(inst.amount || 0)
    let amountUsd = Number(inst.amountUsd)
    let inrAmount = Number(inst.inrAmount ?? inst.amountInr)
    const copiedUsd = !positiveMoney(amountUsd) || Math.abs(amountUsd - inputAmount) < 0.05
    const sheetInr = fromSheet && parsedRate > 0 && positiveMoney(inputAmount) && copiedUsd

    if (cur === 'INR') {
      if (!positiveMoney(inrAmount)) {
        inrAmount = positiveMoney(inputAmount) ? inputAmount : 0
      }
      if (!positiveMoney(amountUsd)) {
        amountUsd = usdFromInr(inrAmount, rate)
      }
    } else if (tsmu && (sheetInr || (positiveMoney(inrAmount) && rate > 0 && rate < 10))) {
      // TSMU: INR × 1.5 → RUB stored in amountUsd
      if (!positiveMoney(inrAmount)) {
        inrAmount = positiveMoney(inputAmount) ? inputAmount : 0
      }
      if (!positiveMoney(amountUsd) || sheetInr) {
        amountUsd = rubFromInr(inrAmount, rate < 10 ? rate : TSMU_EXCHANGE.INR_TO_RUB)
      }
    } else if (sheetInr || installmentAmountIsInr(inputAmount, amountUsd, rate, totalDue)) {
      inrAmount = inputAmount
      amountUsd = usdFromInr(inputAmount, rate)
    } else {
      if (!positiveMoney(amountUsd)) {
        amountUsd = positiveMoney(inputAmount) ? inputAmount : 0
      }
      if (!positiveMoney(inrAmount)) {
        inrAmount = tsmu && rate > 0 && rate < 10
          ? Math.round(amountUsd / rate)
          : Math.round(amountUsd * rate)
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
      remark: String(inst.remark || inst.notes || inst.description || ''),
      appliedTo: (() => {
        const rawApplied = String(inst.appliedTo || inst.feeType || '').trim().toLowerCase()
        if (rawApplied === 'mess' || rawApplied === 'mess charges') return 'mess' as const
        if (rawApplied === 'otac' || rawApplied === 'admin' || rawApplied === 'admin charge') return 'otac' as const
        return 'tuition' as const
      })(),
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
    messOptedIn?: unknown
    otac?: unknown
    otacOptedIn?: unknown
    yearFees?: Array<Record<string, unknown>>
  },
): number {
  const hostelFee = Number(overrides?.hostelFee ?? doc.hostelFee ?? 0)
  const messCharges = Number(overrides?.messCharges ?? doc.messCharges ?? 0)
  let academicFee = Number(overrides?.academicFee ?? doc.academicFee ?? 0)
  const messOptedIn = Boolean(overrides?.messOptedIn ?? doc.messOptedIn)
  const otacOptedIn = Boolean(overrides?.otacOptedIn ?? doc.otacOptedIn)
  const messDue = addOnDue(messOptedIn, overrides?.messCharges ?? doc.messCharges)
  const otacDue = addOnDue(otacOptedIn, overrides?.otac ?? doc.otac)

  if (messOptedIn || otacOptedIn) {
    if (academicFee > 0 || messDue > 0 || otacDue > 0) {
      return composeTotalDue({ tuition: academicFee, hostel: hostelFee, messDue, otacDue })
    }
  }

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
  const ledger = installments ?? normalizeInstallments(rawInstallments(doc), currency, {
    totalDue: resolveFixedFee(doc),
    university: String(doc.universityCode || doc.university || doc.universityId || ''),
  })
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
    messOptedIn?: unknown
    otac?: unknown
    otacOptedIn?: unknown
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
  const installments = normalizeInstallments(rawLedger, currency, {
    totalDue: fixed,
    university: String(doc.universityCode || doc.university || doc.universityId || ''),
  })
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
  const overdueAmount = 0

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
    t: inst.appliedTo,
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
    return { ok: false, status: 400, error: 'Received fee cannot be negative', code: 'INVALID_PAID_FEE' }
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
