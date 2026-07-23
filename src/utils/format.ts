import {
  formatAmountInCurrency as formatFeeByCurrency,
  normalizeCurrency as normCur,
} from './feeCalc'

export const DEFAULT_EXCHANGE_RATE = 85.50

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

export function formatDualCurrency(usdAmount: number, rate = DEFAULT_EXCHANGE_RATE): string {
  const usd = formatUSD(usdAmount)
  const inr = formatINR(usdAmount * rate)
  return `${usd} (${inr})`
}

export function formatDate(date: string | Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(date))
}

export function maskPassport(passport: string): string {
  if (passport.length <= 4) return '****'
  return '*'.repeat(passport.length - 4) + passport.slice(-4)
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
 * Logic: admissionYear = first 4 digits of session.
 *        yearOfStudy   = currentYear - admissionYear + 1
 *        Clamped to 1–6 (6-year MBBS course).
 */
export function getYearOfStudy(session: string | undefined | null): number | null {
  if (!session) return null
  const match = session.match(/^(\d{4})/)
  if (!match) return null
  const admissionYear = parseInt(match[1], 10)
  const currentYear = new Date().getFullYear()
  const year = currentYear - admissionYear + 1
  return Math.min(Math.max(year, 1), 6)
}

export function getYearLabel(session: string | undefined | null): string {
  const y = getYearOfStudy(session)
  if (!y) return '—'
  const suffixes = ['', 'st', 'nd', 'rd', 'th', 'th', 'th']
  return `${y}${suffixes[y] ?? 'th'} Year`
}
