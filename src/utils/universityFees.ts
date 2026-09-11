import type { CurrencyTotal, University, UniversityFeeCatalog, UniversityYearFee } from '@/types'
import { formatStudyYearLabel } from '@/utils/academicYear'
import { formatUSD } from '@/utils/format'

export function sumYearWiseTotals(years: UniversityYearFee[] | undefined): CurrencyTotal {
  const rows = normalizeUniversityYears(years)
  let usd = 0
  let rub = 0
  for (const row of rows) {
    usd += Number(row.totalFee?.usd || 0)
    rub += Number(row.totalFee?.rub || 0)
  }
  return {
    ...(usd > 0 ? { usd } : {}),
    ...(rub > 0 ? { rub } : {}),
  }
}

/** Fee sheet for a session — from feeCatalogs or legacy top-level fields. */
export function resolveUniversityFeeCatalog(
  university: University,
  session: string,
): UniversityFeeCatalog | null {
  const catalogs = university.feeCatalogs || []
  const hit = catalogs.find((row) => row.session === session)
  if (hit) return hit

  if (university.session === session && (university.years?.length || 0) > 0) {
    return {
      session: university.session,
      currencyNote: university.currencyNote,
      grandTotal: university.grandTotal || {},
      years: university.years,
      notes: university.notes,
    }
  }
  return null
}

export function mergeUniversityFeeCatalog(
  university: University,
  session: string,
  catalog: Omit<UniversityFeeCatalog, 'session'>,
): UniversityFeeCatalog[] {
  const next: UniversityFeeCatalog = { session, ...catalog }
  const rest = (university.feeCatalogs || []).filter((row) => row.session !== session)
  return [...rest, next].sort((a, b) => b.session.localeCompare(a.session))
}

export function universitySessionOptions(
  sessions: string[],
  universities: University[],
): string[] {
  const fromCatalogs = universities.flatMap((u) => (u.feeCatalogs || []).map((c) => c.session))
  const fromLegacy = universities.map((u) => u.session).filter(Boolean)
  return Array.from(new Set([...sessions, ...fromCatalogs, ...fromLegacy, '2026-2032']))
    .filter(Boolean)
    .sort((a, b) => b.localeCompare(a))
}

export function formatRub(amount: number): string {
  return `₽${amount.toLocaleString('en-US')}`
}

export function formatCurrencyTotal(total?: CurrencyTotal): string {
  if (!total) return '—'
  const parts: string[] = []
  if (total.usd != null && total.usd > 0) parts.push(formatUSD(total.usd))
  if (total.rub != null && total.rub > 0) parts.push(formatRub(total.rub))
  return parts.length > 0 ? parts.join(' + ') : '—'
}

export function formatPackageTotal(total?: CurrencyTotal): string {
  const formatted = formatCurrencyTotal(total)
  return formatted === '—' ? 'N/A' : formatted
}

export function isYearFeeUndecided(row: UniversityYearFee): boolean {
  const tuitionUsd = typeof row.tuitionFee === 'number'
    ? row.tuitionFee
    : Number(row.tuitionFee && typeof row.tuitionFee === 'object' ? row.tuitionFee.usd || 0 : 0)
  const tuitionRub = typeof row.tuitionFee === 'object' && row.tuitionFee
    ? Number(row.tuitionFee.rub || 0)
    : Number(row.tuitionFeeRub || 0)
  return (
    Number(row.totalFee?.usd || 0) <= 0
    && Number(row.totalFee?.rub || 0) <= 0
    && tuitionUsd <= 0
    && tuitionRub <= 0
  )
}

export function formatYearFeeAmount(row: UniversityYearFee): string {
  if (isYearFeeUndecided(row)) return 'Not Decided yet'
  const fromTotal = formatCurrencyTotal(row.totalFee)
  if (fromTotal !== '—') return fromTotal
  return formatTuitionFee(row.tuitionFee)
}

export function formatTuitionFee(fee?: number | CurrencyTotal): string {
  if (fee == null) return '—'
  if (typeof fee === 'number') return formatUSD(fee)
  return formatCurrencyTotal(fee)
}

export function formatHostelFee(row: UniversityYearFee): string {
  const parts: string[] = []
  if (row.hostelFeeUsd != null && row.hostelFeeUsd > 0) parts.push(formatUSD(row.hostelFeeUsd))
  if (row.hostelFeeRub != null && row.hostelFeeRub > 0) parts.push(formatRub(row.hostelFeeRub))
  if (row.hostelFee) parts.push(row.hostelFee)
  return parts.length > 0 ? parts.join(' · ') : '—'
}

export function formatMedicalInsurance(row: UniversityYearFee): string {
  if (row.medicalInsurance) return row.medicalInsurance
  if (row.medicalInsuranceRub != null && row.medicalInsuranceRub > 0) {
    return formatRub(row.medicalInsuranceRub)
  }
  return '—'
}

export function formatMessFee(
  messFee: number | string | undefined,
  extras?: { usd?: number; rub?: number },
): string {
  const parts: string[] = []
  const usd = extras?.usd ?? (typeof messFee === 'number' ? messFee : undefined)
  if (usd != null && usd > 0) parts.push(formatUSD(usd))
  if (extras?.rub != null && extras.rub > 0) parts.push(formatRub(extras.rub))
  if (typeof messFee === 'string' && messFee.trim()) parts.push(messFee.trim())
  return parts.length > 0 ? parts.join(' · ') : '—'
}

export function formatAdminCharge(charge: number | undefined): string {
  if (charge == null || charge <= 0) return '—'
  return formatUSD(charge)
}

export function normalizeUniversityYears(years: UniversityYearFee[] | undefined): UniversityYearFee[] {
  const byYear = new Map((years || []).map((row) => [row.year, row]))
  return Array.from({ length: 6 }, (_, index) => {
    const year = index + 1
    return byYear.get(year) || {
      year,
      otherChargesRub: 0,
      messFee: 0,
      adminCharge: 0,
      totalFee: {},
    }
  })
}

export function yearFeeLabel(year: number): string {
  return formatStudyYearLabel(year)
}
