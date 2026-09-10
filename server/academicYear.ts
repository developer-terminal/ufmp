/** Academic year rolls forward the day AFTER 10 August. */
export const YEAR_ROLLOVER_MONTH = 7 // August (0-indexed)
export const YEAR_ROLLOVER_DAY = 10

export function hasPassedYearRollover(asOf: Date = new Date()): boolean {
  const month = asOf.getMonth()
  const day = asOf.getDate()
  return month > YEAR_ROLLOVER_MONTH || (month === YEAR_ROLLOVER_MONTH && day > YEAR_ROLLOVER_DAY)
}

export function getAcademicReferenceYear(asOf: Date = new Date()): number {
  return hasPassedYearRollover(asOf) ? asOf.getFullYear() : asOf.getFullYear() - 1
}

/** Billing label like "2026-27" (starts after 10 August). */
export function getBillingAcademicYearLabel(asOf: Date = new Date()): string {
  const start = getAcademicReferenceYear(asOf)
  const endTwo = String((start + 1) % 100).padStart(2, '0')
  return `${start}-${endTwo}`
}

export function clampStudyYear(year: number): number {
  return Math.min(6, Math.max(1, Math.round(year) || 1))
}

export function formatStudyYearLabel(year: number | string | undefined | null): string {
  const n = Number(year)
  if (!n || Number.isNaN(n)) return typeof year === 'string' && year ? year : 'MBBS'
  const ordinals = ['1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year', '6th Year']
  return ordinals[n - 1] || `${n}th Year`
}

export function calculateAutoYearOfStudy(options: {
  session?: string | null
  sessionStartYear?: number | null
  enrollmentYearOfStudy?: number | null
  asOf?: Date
}): number {
  const asOf = options.asOf || new Date()
  const enrollment = clampStudyYear(Number(options.enrollmentYearOfStudy) || 1)

  let startYear = options.sessionStartYear ? Number(options.sessionStartYear) : null
  if (!startYear && options.session) {
    const match = String(options.session).match(/^(\d{4})/)
    if (match) startYear = parseInt(match[1], 10)
  }
  if (!startYear) return enrollment

  const refYear = getAcademicReferenceYear(asOf)
  const yearsElapsed = Math.max(0, refYear - startYear)
  return clampStudyYear(enrollment + yearsElapsed)
}

export function getEffectiveYearOfStudy(doc: {
  session?: string | null
  enrollmentYearOfStudy?: number | null
  currentYearOfStudy?: number | null
  yearManualOverride?: number | null
  yearOfStudy?: number | string | null
}): number {
  if (doc.yearManualOverride != null && Number(doc.yearManualOverride) > 0) {
    return clampStudyYear(Number(doc.yearManualOverride))
  }
  const enrollment = Number(doc.enrollmentYearOfStudy)
  if (enrollment > 0) {
    return calculateAutoYearOfStudy({
      session: doc.session,
      enrollmentYearOfStudy: enrollment,
    })
  }
  if (doc.session) {
    return calculateAutoYearOfStudy({
      session: doc.session,
      enrollmentYearOfStudy: 1,
    })
  }
  const fromLabel = Number(doc.currentYearOfStudy) || Number(doc.yearOfStudy)
  return clampStudyYear(fromLabel || 1)
}
