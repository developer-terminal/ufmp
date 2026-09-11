/**
 * Authoritative fee calculation service — single source of truth for:
 * Total Due, Paid, Pending, Excess, Overdue (pending + upcoming year fee after 10 August).
 *
 * All APIs, dashboards, reports, and fee mutations should use this module.
 */
import {
  calculateFees,
  calculatePending,
  derivePaymentStatusFromFees,
  normalizeCurrency,
  normalizeFixed,
  normalizeReceived,
  type SupportedCurrency,
} from './feeCalc.js'
import {
  calcPaidFromInstallments,
  normalizeInstallments,
  resolveFixedFee,
  resolveReceivedFee,
  type StudentFeeTotals,
} from './feeModel.js'
import {
  getBillingAcademicYearLabel,
  getEffectiveYearOfStudy,
  hasPassedYearRollover,
} from './academicYear.js'
import { resolveUniversityYearAmounts } from './yearFeeAdvance.js'

export type FeeMode = 'one-time' | 'year-wise'

export type StudentFeeSnapshot = {
  totalDue: number
  paid: number
  pending: number
  pendingOutstanding: number
  excess: number
  /** Upcoming year-wise fee after 10 August, not yet on the ledger. */
  upcomingFee: number
  /** After 10 August: pending outstanding + upcoming (year-wise) or pending only (one-time). */
  overdue: number
  currency: SupportedCurrency
  feeMode: FeeMode
  academicYear: number
  paymentStatus: StudentFeeTotals['paymentStatus']
  academicFee: number
  hostelFee: number
  messFee: number
}

export type UniversityYearCatalog = {
  years?: Array<Record<string, unknown>>
  feeCatalogs?: Array<{
    session?: string
    years?: Array<Record<string, unknown>>
    grandTotal?: { usd?: number }
  }>
  grandTotal?: { usd?: number }
}

function rawInstallments(doc: Record<string, unknown>): Array<Record<string, unknown>> {
  const raw = doc.installments ?? doc.paymentHistory
  return Array.isArray(raw) ? raw as Array<Record<string, unknown>> : []
}

/** Detect one-time/package vs year-wise fee mode. */
export function resolveFeeMode(doc: Record<string, unknown>): FeeMode {
  const mode = String(doc.packageType || doc.mode || '').trim().toLowerCase()
  if (mode.includes('one') || mode === 'package') return 'one-time'
  return 'year-wise'
}

export function isOneTimePackage(doc: Record<string, unknown>): boolean {
  return resolveFeeMode(doc) === 'one-time'
}

export function calculateExcess(pending: number): number {
  return pending < 0 ? Math.abs(Math.round(pending)) : 0
}

export function calculatePendingOutstanding(pending: number): number {
  return Math.max(0, Math.round(pending))
}

export function resolveUniversityYears(
  university: UniversityYearCatalog | null | undefined,
  session?: string,
): Array<Record<string, unknown>> {
  if (!university) return []
  const catalogs = university.feeCatalogs || []
  const sessionKey = String(session || '').trim()
  if (sessionKey) {
    const hit = catalogs.find((row) => String(row.session) === sessionKey)
    if (hit?.years?.length) return hit.years
  }
  if (catalogs.length === 1 && catalogs[0]?.years?.length) {
    return catalogs[0].years as Array<Record<string, unknown>>
  }
  return (university.years || []) as Array<Record<string, unknown>>
}

export function lookupUniversityYearFee(
  university: UniversityYearCatalog | null | undefined,
  studyYear: number,
  session?: string,
): number {
  const years = resolveUniversityYears(university, session)
  const uniYear = years.find((row) => Number(row.year) === Number(studyYear))
  if (!uniYear) return 0
  return resolveUniversityYearAmounts(uniYear).combinedFixed
}

/**
 * Upcoming year-wise tuition after 10 August, when that year is not yet on the ledger.
 * One-time / package students never receive an automatic next-year charge.
 */
export function calculateUpcomingYearFee(
  doc: Record<string, unknown>,
  options?: {
    asOf?: Date
    university?: UniversityYearCatalog | null
  },
): number {
  if (isOneTimePackage(doc)) return 0

  const asOf = options?.asOf || new Date()
  const studyYear = getEffectiveYearOfStudy(doc)
  if (studyYear <= 1) return 0

  const billingYear = getBillingAcademicYearLabel(asOf)
  const yearFees = Array.isArray(doc.yearFees) ? doc.yearFees as Array<Record<string, unknown>> : []

  if (yearFees.some((row) => String(row.academicYear) === billingYear)) {
    return 0
  }

  if (!hasPassedYearRollover(asOf)) return 0

  const session = String(doc.session || doc.sessionId || '')
  const fromCatalog = lookupUniversityYearFee(options?.university ?? null, studyYear, session)
  if (fromCatalog > 0) return normalizeFixed(fromCatalog)

  return normalizeFixed(doc.overdueFee)
}

function pendingOutstandingFromDoc(doc: Record<string, unknown>): number {
  if (doc.pendingFee != null && Number.isFinite(Number(doc.pendingFee))) {
    return calculatePendingOutstanding(Number(doc.pendingFee))
  }
  const totalDue = resolveFixedFee(doc)
  const paid = resolveReceivedFee(doc, normalizeInstallments(rawInstallments(doc), normalizeCurrency(doc.currency), { totalDue }))
  return calculatePendingOutstanding(calculatePending(totalDue, paid))
}

/**
 * Dashboard / list overdue:
 * After 10 August — year-wise: pending + upcoming year fee; one-time: pending only.
 * Before 10 August — upcoming only (usually 0).
 */
export function calculateOverdue(
  doc: Record<string, unknown>,
  options?: {
    asOf?: Date
    university?: UniversityYearCatalog | null
  },
): number {
  const asOf = options?.asOf || new Date()
  const upcoming = calculateUpcomingYearFee(doc, options)
  if (!hasPassedYearRollover(asOf)) return upcoming
  return pendingOutstandingFromDoc(doc) + upcoming
}

/** Authoritative per-student fee snapshot. */
export function calculateStudentFee(
  doc: Record<string, unknown>,
  options?: {
    university?: UniversityYearCatalog | null
    asOf?: Date
    overrides?: {
      totalFee?: unknown
      paidFee?: unknown
      academicFee?: unknown
      hostelFee?: unknown
      messCharges?: unknown
      installments?: Array<Record<string, unknown>>
    }
  },
): StudentFeeSnapshot {
  const currency = normalizeCurrency(doc.currency)
  const totalDue = resolveFixedFee(doc, {
    totalFee: options?.overrides?.totalFee,
    academicFee: options?.overrides?.academicFee,
    hostelFee: options?.overrides?.hostelFee,
    messCharges: options?.overrides?.messCharges,
    yearFees: doc.yearFees as Array<Record<string, unknown>> | undefined,
  })

  const ledger = options?.overrides?.installments
    ?? rawInstallments(doc)
  const installments = normalizeInstallments(ledger, currency, { totalDue })
  const paid = resolveReceivedFee(doc, installments, options?.overrides?.paidFee)

  const pending = calculatePending(totalDue, paid)
  const pendingOutstanding = calculatePendingOutstanding(pending)
  const upcomingFee = calculateUpcomingYearFee(doc, {
    asOf: options?.asOf,
    university: options?.university,
  })
  const asOf = options?.asOf || new Date()
  const overdue = hasPassedYearRollover(asOf) ? pendingOutstanding + upcomingFee : upcomingFee

  const hostelFee = Number(options?.overrides?.hostelFee ?? doc.hostelFee ?? 0)
  const messFee = Number(options?.overrides?.messCharges ?? doc.messCharges ?? 0)
  let academicFee = options?.overrides?.academicFee != null
    ? Number(options.overrides.academicFee)
    : Number(doc.academicFee || 0)
  if (!academicFee && totalDue) {
    academicFee = Math.max(0, totalDue - hostelFee - messFee)
  }

  return {
    totalDue,
    paid,
    pending,
    pendingOutstanding,
    excess: calculateExcess(pending),
    upcomingFee,
    overdue,
    currency,
    feeMode: resolveFeeMode(doc),
    academicYear: getEffectiveYearOfStudy(doc),
    paymentStatus: derivePaymentStatusFromFees(totalDue, paid, pending, overdue),
    academicFee,
    hostelFee,
    messFee,
  }
}

/** Stored patch for denormalized student fee fields. */
export function buildStudentFeeStoragePatch(snapshot: StudentFeeSnapshot): {
  totalFee: number
  paidFee: number
  pendingFee: number
  overdueFee: number
  paymentStatus: StudentFeeTotals['paymentStatus']
  academicFee: number
  hostelFee: number
  messCharges: number
} {
  return {
    totalFee: snapshot.totalDue,
    paidFee: snapshot.paid,
    pendingFee: snapshot.pending,
    overdueFee: snapshot.upcomingFee,
    paymentStatus: snapshot.paymentStatus,
    academicFee: snapshot.academicFee,
    hostelFee: snapshot.hostelFee,
    messCharges: snapshot.messFee,
  }
}

export type FeeSummaryTotals = {
  totalStudents: number
  totalDue: number
  paid: number
  pendingOutstanding: number
  excess: number
  overdue: number
  byCurrency: Record<SupportedCurrency, {
    totalDue: number
    paid: number
    pendingOutstanding: number
    excess: number
    overdue: number
  }>
}

const emptyBucket = () => ({
  totalDue: 0,
  paid: 0,
  pendingOutstanding: 0,
  excess: 0,
  overdue: 0,
})

/** Aggregate snapshots for dashboard/report summaries (same currency buckets — no cross-currency add). */
export function calculateFeeSummary(
  snapshots: StudentFeeSnapshot[],
): FeeSummaryTotals {
  const byCurrency: FeeSummaryTotals['byCurrency'] = {
    USD: emptyBucket(),
    INR: emptyBucket(),
    RUB: emptyBucket(),
  }

  let totalDue = 0
  let paid = 0
  let pendingOutstanding = 0
  let excess = 0
  let overdue = 0

  for (const row of snapshots) {
    const bucket = byCurrency[row.currency]
    bucket.totalDue += row.totalDue
    bucket.paid += row.paid
    bucket.pendingOutstanding += row.pendingOutstanding
    bucket.excess += row.excess
    bucket.overdue += row.overdue

    totalDue += row.totalDue
    paid += row.paid
    pendingOutstanding += row.pendingOutstanding
    excess += row.excess
    overdue += row.overdue
  }

  return {
    totalStudents: snapshots.length,
    totalDue,
    paid,
    pendingOutstanding,
    excess,
    overdue,
    byCurrency,
  }
}

/** Pending component split — uses totalDue as base so breakdown sums to pending outstanding. */
export function splitPendingByComponents(snapshot: StudentFeeSnapshot): {
  tuition: number
  hostel: number
  mess: number
  other: number
} {
  const pending = snapshot.pendingOutstanding
  if (pending <= 0) {
    return { tuition: 0, hostel: 0, mess: 0, other: 0 }
  }

  const base = Math.max(
    snapshot.totalDue,
    snapshot.academicFee + snapshot.hostelFee + snapshot.messFee,
    1,
  )

  const tuitionRaw = pending * (snapshot.academicFee / base)
  const hostelRaw = pending * (snapshot.hostelFee / base)
  const messRaw = pending * (snapshot.messFee / base)
  const tuition = Math.round(tuitionRaw)
  const hostel = Math.round(hostelRaw)
  const mess = Math.round(messRaw)
  const other = Math.max(0, pending - tuition - hostel - mess)

  return { tuition, hostel, mess, other }
}

export { calculateFees, calculatePending }
