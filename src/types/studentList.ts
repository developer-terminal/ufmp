import type { Student } from '@/types'

export interface StudentListParams {
  page?: number
  limit?: number
  q?: string
  university?: string
  /** Comma-separated codes/names excluded from list/stats (e.g. TSMU). */
  excludeUniversity?: string
  session?: string
  year?: string
  branch?: string
  status?: string
  currency?: string
  filter?: string
  /** Include installment / paymentHistory ledger fields (heavier payload). */
  includeLedger?: boolean
}

export interface StudentListResponse {
  items: Student[]
  total: number
  page: number
  limit: number
}

export type CurrencyTotals = { USD: number; INR: number; RUB: number }

export type FeeCategoryBreakdown = {
  tuition: CurrencyTotals
  hostel: CurrencyTotals
  mess: CurrencyTotals
  otac: CurrencyTotals
}

export interface StudentStatsResponse {
  totalStudents: number
  /** Students with status Rusticated. Dashboard Students card subtracts this from the total. */
  rusticatedCount: number
  /** Students whose sheet Fixed is > 0. Used for Total amount count. */
  billedCount: number
  pendingCount: number
  paidCount: number
  excessCount: number
  overdueCount: number
  partialCount: number
  /** Package fee or 6-year catalog total, summed across students (USD). */
  programFeeUsd: number
  /** Dashboard amounts are USD. INR/RUB students are converted at 98.5 and folded into USD. */
  pending: CurrencyTotals
  paid: CurrencyTotals
  excess: CurrencyTotals
  overdue: CurrencyTotals
  fixed: CurrencyTotals
  academic: CurrencyTotals
  hostel: CurrencyTotals
  mess: CurrencyTotals
  otac: CurrencyTotals
  feeBreakdown: {
    fixed: FeeCategoryBreakdown
    paid: FeeCategoryBreakdown
    pending: FeeCategoryBreakdown
  }
  /** All currency buckets normalized to USD for consolidated dashboard cards. */
  normalizedUsd: {
    totalDue: number
    paid: number
    pendingOutstanding: number
    excess: number
    overdue: number
  }
  byUniversity: Array<{
    university: string
    totalStudents: number
    billedCount: number
    pendingCount: number
    paidCount: number
    excessCount: number
    overdueCount: number
    /** USD — INR/RUB converted at 98.5 and included here. */
    pendingAmount: number
    collectedAmount: number
    excessAmount: number
    overdueAmount: number
    fixedAmount: number
  }>
  bySession: Array<{
    session: string
    totalStudents: number
    collectedAmount: number
    pendingAmount: number
  }>
  byUniversitySession: Array<{
    university: string
    session: string
    /** Effective study year (1–6). */
    year: number
    yearLabel: string
    totalCount: number
    billedCount: number
    pendingCount: number
    paidCount: number
    excessCount: number
    overdueCount: number
    pendingAmount: number
    collectedAmount: number
    excessAmount: number
    overdueAmount: number
    fixedAmount: number
  }>
  universities: string[]
  sessions: string[]
  branches: string[]
}

export function studentListQuery(params: StudentListParams): string {
  const search = new URLSearchParams()
  if (params.page) search.set('page', String(params.page))
  if (params.limit) search.set('limit', String(params.limit))
  if (params.q) search.set('q', params.q)
  if (params.university && params.university !== 'all') search.set('university', params.university)
  if (params.excludeUniversity) search.set('excludeUniversity', params.excludeUniversity)
  if (params.session && params.session !== 'all') search.set('session', params.session)
  if (params.year && params.year !== 'all') search.set('year', params.year)
  if (params.branch && params.branch !== 'all') search.set('branch', params.branch)
  if (params.status && params.status !== 'all') search.set('status', params.status)
  if (params.currency && params.currency !== 'all') search.set('currency', params.currency)
  if (params.filter) search.set('filter', params.filter)
  if (params.includeLedger) search.set('includeLedger', '1')
  const qs = search.toString()
  return qs ? `?${qs}` : ''
}
