import type { Student, YearFeeRecord } from '@/types'
import { getBillingAcademicYearLabel, getEffectiveYearOfStudy } from '@/utils/academicYear'
import { getStudentYearLabel } from '@/utils/format'
import { normalizeCurrency, splitAppliedPaidAndExcess, type SupportedCurrency } from '@/utils/feeCalc'
import { convertToUsd } from '@/utils/currencyConversion'

/**
 * List/dashboard fee display — uses server-authoritative stored totals.
 * Includes USD-normalized amounts for admin views (INR/RUB → USD @ 98.5 / 1.7).
 */
export function listStudentFees(s: Student): {
  fixed: number
  received: number
  pending: number
  overdue: number
  excess: number
  currency: SupportedCurrency
  fixedUsd: number
  receivedUsd: number
  pendingUsd: number
  overdueUsd: number
  excessUsd: number
} {
  const currency = normalizeCurrency(s.currency)
  const fixed = Math.abs(Number(s.totalFee || 0))
  const received = Math.abs(Number(s.paidFee || 0))
  const { excess } = splitAppliedPaidAndExcess(fixed, received)
  const pendingRaw = Number(s.pendingFee ?? fixed - received)
  const pending = pendingRaw > 0 ? Math.abs(pendingRaw) : pendingRaw
  const overdue = 0
  return {
    fixed,
    received,
    pending,
    overdue,
    excess,
    currency,
    fixedUsd: convertToUsd(fixed, currency),
    receivedUsd: convertToUsd(received, currency),
    pendingUsd: convertToUsd(pending > 0 ? pending : 0, currency),
    overdueUsd: convertToUsd(overdue, currency),
    excessUsd: convertToUsd(excess, currency),
  }
}

export interface StudentFeeYearLog {
  academicYear: string
  /** Fixed fee charged in the previous academic year (0 for the first year). */
  previousYearFee: number
  /** Fixed fee charged in this academic year. */
  currentFee: number
  received: number
  /** Outstanding for this year (and carry-forward from earlier unpaid years). */
  dues: number
  /** Unpaid amount that still belongs to this year. */
  pending: number
  kind: 'current' | 'overdue' | 'cleared'
}

export interface StudentFeeSummary {
  fixed: number
  paid: number
  pending: number
  currentPending: number
  overdue: number
  /** Current fee year label, e.g. 2026-27 */
  feeYear: string
  yearLabel: string
  currentFee: number
  previousYearFee: number
  previousYearLabel: string
  yearRows: Array<YearFeeRecord & { kind: 'current' | 'overdue' | 'cleared' }>
  yearLogs: StudentFeeYearLog[]
}

function yearRowFixed(row: YearFeeRecord): number {
  return Math.round(Number(row.combinedFixed || row.tuitionFixed || 0) || 0)
}

function yearRowReceived(row: YearFeeRecord): number {
  return Math.round(Number(row.combinedReceived || row.tuitionReceived || 0) || 0)
}

function yearRowPending(row: YearFeeRecord): number {
  const raw = Number(
    row.combinedPending ?? (yearRowFixed(row) - yearRowReceived(row)),
  )
  return Math.max(0, Math.round(raw || 0))
}

/** Student fee summary from authoritative API fields. */
export function getStudentFeeSummary(student: Student): StudentFeeSummary {
  const feeYear = getBillingAcademicYearLabel()
  const yearLabel = getStudentYearLabel(student)
  const fixed = Number(student.totalFee || 0)
  const paid = Number(student.paidFee || 0)
  const pendingRaw = Number(student.pendingFee ?? fixed - paid)
  const pending = Math.max(0, pendingRaw)
  const overdue = 0
  const currentPending = Math.max(0, pending)

  const yearFees = Array.isArray(student.yearFees) ? [...student.yearFees] : []
  yearFees.sort((a, b) => String(a.academicYear).localeCompare(String(b.academicYear)))

  const yearRows = yearFees.map((row) => ({
    ...row,
    kind: (String(row.academicYear) === feeYear ? 'current' : yearRowPending(row) > 0 ? 'overdue' : 'cleared') as 'current' | 'overdue' | 'cleared',
  }))

  const yearLogs: StudentFeeYearLog[] = yearRows.length > 0
    ? yearRows.map((row, idx) => {
        const previous = idx > 0 ? yearRows[idx - 1] : null
        const currentFee = yearRowFixed(row)
        const received = yearRowReceived(row)
        const rowPending = yearRowPending(row)
        return {
          academicYear: String(row.academicYear || `Year ${idx + 1}`),
          previousYearFee: previous ? yearRowFixed(previous) : 0,
          currentFee,
          received,
          dues: rowPending,
          pending: rowPending,
          kind: row.kind,
        }
      })
    : [{
        academicYear: feeYear,
        previousYearFee: 0,
        currentFee: fixed,
        received: paid,
        dues: pending,
        pending: currentPending,
        kind: 'current' as const,
      }]

  const currentLog = yearLogs.find((row) => row.academicYear === feeYear) || yearLogs[yearLogs.length - 1]
  const currentIndex = yearLogs.findIndex((row) => row.academicYear === feeYear)
  const previousLog = currentIndex > 0 ? yearLogs[currentIndex - 1] : undefined

  return {
    fixed,
    paid,
    pending,
    currentPending,
    overdue,
    feeYear,
    yearLabel,
    currentFee: currentLog?.currentFee ?? fixed,
    previousYearFee: previousLog?.currentFee ?? 0,
    previousYearLabel: previousLog?.academicYear || '—',
    yearRows,
    yearLogs,
  }
}

export { getEffectiveYearOfStudy }
