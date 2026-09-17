import type { StatCardField } from '@/components/common/StatCard'
import type { CurrencyTotals, FeeCategoryBreakdown } from '@/types/studentList'
import { formatCompactUsd, formatStudentAmount } from '@/utils/format'
import { normalizeToReportingCurrency } from '@/utils/currencyConversion'

function usdNumber(totals: CurrencyTotals): number {
  return normalizeToReportingCurrency(totals, 'USD')
}

function usdAmount(totals: CurrencyTotals): string {
  return formatStudentAmount(usdNumber(totals), 'USD')
}

export function feeCategoryBreakdownFields(
  breakdown: FeeCategoryBreakdown,
  otherUsd = 0,
): StatCardField[] {
  const fields: StatCardField[] = [
    { label: 'Tuition Fee Yearly', value: usdAmount(breakdown.tuition) },
    { label: 'Mess Fee', value: usdAmount(breakdown.mess) },
    { label: 'Admin', value: usdAmount(breakdown.otac) },
  ]
  if (otherUsd > 0) {
    fields.push({ label: 'Other', value: usdAmount({ USD: otherUsd, INR: 0, RUB: 0 }) })
  }
  return fields
}

export function dashboardFeeCardProps(
  total: CurrencyTotals,
  breakdown: FeeCategoryBreakdown,
  otherUsd = 0,
) {
  const usd = usdNumber(total)
  return {
    value: formatCompactUsd(usd),
    exact: formatStudentAmount(usd, 'USD'),
    breakdown: feeCategoryBreakdownFields(breakdown, otherUsd),
  }
}

/** Students card total excludes rusticated records. */
export function activeStudentCount(totalStudents: number, rusticatedCount = 0): number {
  return Math.max(0, Number(totalStudents || 0) - Number(rusticatedCount || 0))
}

export function rusticatedStudentCaption(rusticatedCount = 0): string {
  return `Rusticated Student Count = ${Number(rusticatedCount || 0).toLocaleString()} (Excluded from Total Students)`
}
