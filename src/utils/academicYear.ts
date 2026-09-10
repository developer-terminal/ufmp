/** Academic year rolls forward the day AFTER 10 August. */
export const YEAR_ROLLOVER_MONTH = 7 // August (0-indexed)
export const YEAR_ROLLOVER_DAY = 10
export const IST_TIME_ZONE = 'Asia/Kolkata'

/** Calendar date in IST (year/month/day), independent of the machine timezone. */
export function getNowInIst(asOf: Date = new Date()): Date {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(asOf)
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value)
  return new Date(get('year'), get('month') - 1, get('day'), 12, 0, 0, 0)
}

export function hasPassedYearRollover(asOf: Date = new Date()): boolean {
  const month = asOf.getMonth()
  const day = asOf.getDate()
  return month > YEAR_ROLLOVER_MONTH || (month === YEAR_ROLLOVER_MONTH && day > YEAR_ROLLOVER_DAY)
}

/**
 * Academic reference year used for progression.
 * On/before 10 Aug → still previous calendar year for rollover purposes.
 * From 11 Aug → current calendar year.
 */
export function getAcademicReferenceYear(asOf: Date = new Date()): number {
  return hasPassedYearRollover(asOf) ? asOf.getFullYear() : asOf.getFullYear() - 1
}

/** Billing label like "2026-27" (starts after 10 August). */
export function getBillingAcademicYearLabel(asOf: Date = new Date()): string {
  const start = getAcademicReferenceYear(asOf)
  const endTwo = String((start + 1) % 100).padStart(2, '0')
  return `${start}-${endTwo}`
}

/**
 * Current admission session name (e.g. "2026-2032") from IST calendar date
 * and the Aug-10 academic rollover.
 */
export function getCurrentAdmissionSessionName(
  asOf: Date = getNowInIst(),
  durationYears = 6,
): string {
  const start = getAcademicReferenceYear(asOf)
  return `${start}-${start + durationYears}`
}

/** Previous admission session (e.g. "2025-2031") relative to IST academic year. */
export function getLastYearAdmissionSessionName(
  asOf: Date = getNowInIst(),
  durationYears = 6,
): string {
  const start = getAcademicReferenceYear(asOf) - 1
  return `${start}-${start + durationYears}`
}

export function clampStudyYear(year: number): number {
  return Math.min(6, Math.max(1, Math.round(year) || 1))
}

export function formatStudyYearLabel(year: number | string | undefined | null): string {
  const n = Number(year)
  if (!n || Number.isNaN(n)) return typeof year === 'string' && year ? year : '—'
  const ordinals = ['1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year', '6th Year']
  return ordinals[n - 1] || `${n}th Year`
}

/**
 * Auto year from admission session + enrollment year.
 * Advances +1 after every 10 August.
 */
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

export function getEffectiveYearOfStudy(student: {
  session?: string | null
  enrollmentYearOfStudy?: number | null
  currentYearOfStudy?: number | null
  yearManualOverride?: number | null
}): number {
  if (student.yearManualOverride != null && Number(student.yearManualOverride) > 0) {
    return clampStudyYear(Number(student.yearManualOverride))
  }
  // Auto progression is based on enrollment baseline + Aug-10 rollover.
  // Do not treat currentYearOfStudy as enrollment (avoids double-counting).
  const enrollment = Number(student.enrollmentYearOfStudy)
  if (enrollment > 0) {
    return calculateAutoYearOfStudy({
      session: student.session,
      enrollmentYearOfStudy: enrollment,
    })
  }
  if (student.session) {
    return calculateAutoYearOfStudy({
      session: student.session,
      enrollmentYearOfStudy: 1,
    })
  }
  return clampStudyYear(Number(student.currentYearOfStudy) || 1)
}
