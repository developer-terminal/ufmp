import { getEffectiveYearOfStudy } from './academicYear.js'
import {
  isOneTimePackage,
  resolveUniversityYears,
  type UniversityYearCatalog,
} from './feeCalculationService.js'

export function catalogYearRowUsd(row: Record<string, unknown> | undefined): number {
  if (!row) return 0
  const total = row.totalFee
  if (total && typeof total === 'object' && Number((total as { usd?: number }).usd) > 0) {
    return Math.round(Number((total as { usd?: number }).usd))
  }
  const tuition = row.tuitionFee
  const tuitionUsd = typeof tuition === 'number'
    ? tuition
    : tuition && typeof tuition === 'object'
      ? Number((tuition as { usd?: number }).usd) || 0
      : 0
  const mess = typeof row.messFee === 'number' ? row.messFee : 0
  const hostel = Number(row.hostelFeeUsd) || 0
  return Math.round(tuitionUsd + mess + hostel)
}

function catalogRowUsd(row: Record<string, unknown> | undefined): number {
  return catalogYearRowUsd(row)
}

export function resolveStudentCurrentYearFeeUsd(
  doc: Record<string, unknown>,
  university: UniversityYearCatalog | null | undefined,
  fallback = 0,
): number {
  const years = resolveUniversityYears(university, String(doc.session || ''))
  const year = getEffectiveYearOfStudy(doc)
  const row = years.find((item) => Number(item.year) === year)
  const usd = catalogYearRowUsd(row)
  return usd > 0 ? usd : Math.max(0, Math.round(Number(fallback) || 0))
}

/**
 * Rusticated in year B: catalog years 1..B.
 * Studying year-wise: current-year catalog fee × 6.
 * Studying package: package amount (unchanged).
 */
export function resolveStudentProgramFeeUsd(
  doc: Record<string, unknown>,
  university: UniversityYearCatalog | null | undefined,
  billedUsd = 0,
): number {
  const session = String(doc.session || '')
  const years = resolveUniversityYears(university, session)
  const throughYear = getEffectiveYearOfStudy(doc)
  const throughUsd = sumCatalogYearsThroughUsd(years, throughYear)
  const packageUsd = catalogPackageUsd(university, session)
  const currentYearUsd = resolveStudentCurrentYearFeeUsd(doc, university, 0)

  if (isRusticatedStatus(String(doc.status || ''))) {
    return throughUsd > 0 ? throughUsd : billedUsd
  }
  if (isOneTimePackage(doc)) {
    return packageUsd > 0 ? packageUsd : billedUsd
  }
  if (currentYearUsd > 0) return currentYearUsd * 6
  return billedUsd
}

/** Current Year Due = this study year's catalog fee only. */
export function resolveStudentCurrentDueUsd(
  doc: Record<string, unknown>,
  university: UniversityYearCatalog | null | undefined,
  fallbackUsd = 0,
): number {
  return resolveStudentCurrentYearFeeUsd(doc, university, fallbackUsd)
}

export function sumCatalogYearsThroughUsd(
  years: Array<Record<string, unknown>> | undefined,
  throughYear: number,
): number {
  const cap = Math.min(6, Math.max(1, Math.round(Number(throughYear) || 1)))
  let sum = 0
  for (const row of years || []) {
    const year = Number(row.year) || 0
    if (year >= 1 && year <= cap) sum += catalogRowUsd(row)
  }
  return sum
}

export function isRusticatedStatus(status?: string | null): boolean {
  return String(status || '').trim().toLowerCase() === 'rusticated'
}

function catalogPackageUsd(university: UniversityYearCatalog | null | undefined, session: string): number {
  if (!university) return 0
  const catalogs = university.feeCatalogs || []
  const hit = catalogs.find((row) => String(row.session || '') === session)
  const fromCatalog = Number((hit as { grandTotal?: { usd?: number } } | undefined)?.grandTotal?.usd) || 0
  if (fromCatalog > 0) return fromCatalog
  if (catalogs.length === 1) {
    const only = Number((catalogs[0] as { grandTotal?: { usd?: number } }).grandTotal?.usd) || 0
    if (only > 0) return only
  }
  return Number((university as { grandTotal?: { usd?: number } }).grandTotal?.usd) || 0
}
