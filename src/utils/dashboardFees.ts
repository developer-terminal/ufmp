import type { StatCardField } from '@/components/common/StatCard'
import type { CurrencyTotals, FeeCategoryBreakdown } from '@/types/studentList'
import { formatCompactUsd, formatStudentAmount } from '@/utils/format'
import { convertCurrency, formatRub, normalizeToReportingCurrency } from '@/utils/currencyConversion'

function usdNumber(totals: CurrencyTotals): number {
  return normalizeToReportingCurrency(totals, 'USD')
}

function formatDash(amountUsd: number, tsmu?: boolean): string {
  if (tsmu) return formatRub(convertCurrency(amountUsd, 'USD', 'RUB', { tsmu: true }))
  return formatStudentAmount(amountUsd, 'USD')
}

function formatCompactDash(amountUsd: number, tsmu?: boolean): string {
  if (tsmu) return formatRub(convertCurrency(amountUsd, 'USD', 'RUB', { tsmu: true }))
  return formatCompactUsd(amountUsd)
}

export function feeCategoryBreakdownFields(
  breakdown: FeeCategoryBreakdown,
  otherUsd = 0,
  tsmu = false,
): StatCardField[] {
  const fields: StatCardField[] = [
    { label: 'Tuition Fee Yearly', value: formatDash(usdNumber(breakdown.tuition), tsmu) },
    { label: 'Mess Fee', value: formatDash(usdNumber(breakdown.mess), tsmu) },
    { label: 'Admin', value: formatDash(usdNumber(breakdown.otac), tsmu) },
  ]
  if (otherUsd > 0) {
    fields.push({ label: 'Other', value: formatDash(otherUsd, tsmu) })
  }
  return fields
}

export function dashboardFeeCardProps(
  total: CurrencyTotals,
  breakdown: FeeCategoryBreakdown,
  otherUsd = 0,
  options?: { tsmu?: boolean },
) {
  const usd = usdNumber(total)
  const tsmu = Boolean(options?.tsmu)
  return {
    value: formatCompactDash(usd, tsmu),
    exact: formatDash(usd, tsmu),
    breakdown: feeCategoryBreakdownFields(breakdown, otherUsd, tsmu),
  }
}

/** Students card total excludes rusticated records. */
export function activeStudentCount(totalStudents: number, rusticatedCount = 0): number {
  return Math.max(0, Number(totalStudents || 0) - Number(rusticatedCount || 0))
}

export function rusticatedStudentCaption(rusticatedCount = 0): string {
  return `Rusticated Student Count = ${Number(rusticatedCount || 0).toLocaleString()} (Excluded from Total Students)`
}
