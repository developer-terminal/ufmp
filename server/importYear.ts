import { calculateAutoYearOfStudy, clampStudyYear, formatStudyYearLabel } from './academicYear.js'

const YEAR_LABELS = ['1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year', '6th Year'] as const
const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6 }

export type YearResolveResult =
  | {
      ok: true
      enrollmentYearOfStudy: number
      currentYearOfStudy: number
      yearLabel: string
      program: string
      sourceCourse: string
      sourceYearOfStudy: string
      yearManualOverride: number | null
    }
  | { ok: false; error: string }

export function parseStudyYear(raw: string): number | null {
  const value = String(raw || '').trim()
  if (!value) return null

  const ordinal = value.match(/\b([1-6])(?:st|nd|rd|th)?\s*(?:year)?\b/i)
  if (ordinal) {
    const year = Number(ordinal[1])
    if (year >= 1 && year <= 6) return year
  }

  const yearWord = value.match(/\byear\s*([1-6])\b/i)
  if (yearWord) return Number(yearWord[1])

  const roman = value.match(/^\s*(i{1,3}|iv|vi?)\s*(?:year)?\s*$/i)
  if (roman) return ROMAN[roman[1].toLowerCase()] || null

  if (/^[1-6]$/.test(value)) return Number(value)

  return null
}

export function parseProgram(raw: string): string {
  const value = String(raw || '').trim()
  if (!value) return ''
  if (YEAR_LABELS.some((label) => label.toLowerCase() === value.toLowerCase())) return ''
  const stripped = value
    .replace(/\b([1-6])(?:st|nd|rd|th)?\s*year\b/ig, '')
    .replace(/\byear\s*[1-6]\b/ig, '')
    .trim()
  return stripped
}

export function parseSession(raw: string): { ok: true; session: string } | { ok: false; error: string } | { ok: true; session: ''; empty: true } {
  const value = String(raw || '').trim()
  if (!value) return { ok: true, session: '', empty: true }
  if (/^\d{4}(?:\s*[-/]\s*\d{2,4})?$/.test(value)) {
    return { ok: true, session: value.replace(/\s+/g, '') }
  }
  return { ok: false, error: `Invalid session "${value}"` }
}

export function resolveYearOfStudy(input: {
  yearRaw?: string
  courseRaw?: string
  sessionRaw?: string
}): YearResolveResult {
  const sourceYearOfStudy = String(input.yearRaw || '').trim()
  const sourceCourse = String(input.courseRaw || '').trim()

  const sessionParsed = parseSession(input.sessionRaw || '')
  if (!sessionParsed.ok) return sessionParsed

  const yearFromColumn = parseStudyYear(sourceYearOfStudy)
  const yearFromCourse = parseStudyYear(sourceCourse)
  const explicitYear = yearFromColumn ?? yearFromCourse
  const program = parseProgram(sourceCourse)

  if (explicitYear) {
    const year = clampStudyYear(explicitYear)
    return {
      ok: true,
      enrollmentYearOfStudy: year,
      currentYearOfStudy: year,
      yearLabel: formatStudyYearLabel(year),
      program,
      sourceCourse,
      sourceYearOfStudy: sourceYearOfStudy || sourceCourse,
      yearManualOverride: year,
    }
  }

  if (sessionParsed.session) {
    const current = calculateAutoYearOfStudy({
      session: sessionParsed.session,
      enrollmentYearOfStudy: 1,
    })
    return {
      ok: true,
      enrollmentYearOfStudy: 1,
      currentYearOfStudy: current,
      yearLabel: formatStudyYearLabel(current),
      program,
      sourceCourse,
      sourceYearOfStudy,
      yearManualOverride: null,
    }
  }

  return { ok: false, error: 'Missing year of study and session' }
}
