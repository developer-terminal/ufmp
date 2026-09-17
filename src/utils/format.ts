import {
  formatAmountInCurrency as formatFeeByCurrency,
  normalizeCurrency as normCur,
} from './feeCalc'
import { formatStudyYearLabel, getEffectiveYearOfStudy } from './academicYear'

export const DEFAULT_EXCHANGE_RATE = 98.5

export function formatUSD(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount)
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount)
}

export function formatStudentAmount(amount: number, currency?: string): string {
  return formatFeeByCurrency(amount, currency || 'USD')
}

export function formatCurrencyCode(currency?: string): string {
  return normCur(currency || 'USD')
}

export function formatCurrency(amount: number): string {
  return formatUSD(amount)
}

/**
 * Short USD headline for dashboard fee cards: $16K, $9.9M, $12B.
 * Exact currency should still be shown underneath.
 */
export function formatCompactUsd(amount: number): string {
  const n = Number(amount)
  if (!Number.isFinite(n)) return formatUSD(0)
  const sign = n < 0 ? '-' : ''
  const abs = Math.abs(n)
  if (abs < 1_000) return formatUSD(n)

  const unit =
    abs >= 1_000_000_000 ? { div: 1_000_000_000, suffix: 'B' as const } :
    abs >= 1_000_000 ? { div: 1_000_000, suffix: 'M' as const } :
    { div: 1_000, suffix: 'K' as const }

  const scaled = abs / unit.div
  const rounded = scaled >= 10 ? Math.round(scaled) : Math.round(scaled * 10) / 10
  if (unit.suffix === 'K' && rounded >= 1_000) return `${sign}$1M`
  if (unit.suffix === 'M' && rounded >= 1_000) return `${sign}$1B`
  const body = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
  return `${sign}$${body}${unit.suffix}`
}

export function formatDualCurrency(usdAmount: number, rate = DEFAULT_EXCHANGE_RATE): string {
  const usd = formatUSD(usdAmount)
  const inr = formatINR(usdAmount * rate)
  return `${usd} (${inr})`
}

export const NOT_AVAILABLE = 'Not Available'

export function displayText(value?: string | number | null): string {
  if (value == null) return NOT_AVAILABLE
  const v = String(value).trim()
  if (!v || v === '—' || v === '-' || /^n\/?a$/i.test(v) || /^not available$/i.test(v)) {
    return NOT_AVAILABLE
  }
  return v
}

export function formatDate(date: string | Date): string {
  if (typeof date === 'string' && displayText(date) === NOT_AVAILABLE) return NOT_AVAILABLE
  const parsed = new Date(date)
  if (Number.isNaN(parsed.getTime())) return NOT_AVAILABLE
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed)
}

export function formatDateTime(date: string | Date): string {
  if (typeof date === 'string' && displayText(date) === NOT_AVAILABLE) return NOT_AVAILABLE
  const parsed = new Date(date)
  if (Number.isNaN(parsed.getTime())) return NOT_AVAILABLE
  const datePart = formatDate(parsed)
  const timePart = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(parsed)
  return `${datePart} | ${timePart}`
}

export function maskPassport(passport?: string | null): string {
  const value = displayText(passport)
  if (value === NOT_AVAILABLE) return NOT_AVAILABLE
  if (value.length <= 4) return '****'
  return '*'.repeat(value.length - 4) + value.slice(-4)
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

/**
 * Derive the current year of study from a session string like "2024-2030".
 * Advances +1 after every 10 August (from 11 Aug onward).
 * Clamped to 1–6 (6-year MBBS course).
 */
export function getYearOfStudy(session: string | undefined | null): number | null {
  if (!session) return null
  const match = session.match(/^(\d{4})/)
  if (!match) return null
  const admissionYear = parseInt(match[1], 10)
  const today = new Date()
  const pastRollover =
    today.getMonth() > 7 || (today.getMonth() === 7 && today.getDate() > 10)
  const academicYear = pastRollover ? today.getFullYear() : today.getFullYear() - 1
  const year = academicYear - admissionYear + 1
  return Math.min(Math.max(year, 1), 6)
}

export function getYearLabel(session: string | undefined | null): string {
  const y = getYearOfStudy(session)
  if (!y) return '—'
  const suffixes = ['', 'st', 'nd', 'rd', 'th', 'th', 'th']
  return `${y}${suffixes[y] ?? 'th'} Year`
}

/** Prefer manual override, else auto year from session + enrollment (Aug 10 rollover). */
export function getStudentYearLabel(student: {
  session?: string | null
  enrollmentYearOfStudy?: number | null
  currentYearOfStudy?: number | null
  yearManualOverride?: number | null
  course?: string | null
}): string {
  return formatStudyYearLabel(getEffectiveYearOfStudy(student))
}
