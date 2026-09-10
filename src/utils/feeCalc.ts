/** Canonical fee math: Pending = Fixed − Received (Received never negative). */

export type SupportedCurrency = 'USD' | 'INR' | 'RUB'

export interface FeeBreakdown {
  fixed: number
  received: number
  pending: number
}

/** Received must be a non-negative integer. Negatives/NaN → 0. */
export function normalizeReceived(value: unknown): number {
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0) return 0
  return Math.round(n)
}

/** Fixed can be any finite number; round to integer. Invalid → 0. */
export function normalizeFixed(value: unknown): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  return Math.round(n)
}

/**
 * Pending = Fixed − Received.
 * Overpayment (Received > Fixed) yields a negative Pending (credit).
 */
export function calculatePending(fixed: unknown, received: unknown): number {
  const f = normalizeFixed(fixed)
  const r = normalizeReceived(received)
  return f - r
}

export function calculateFees(fixed: unknown, received: unknown): FeeBreakdown {
  const f = normalizeFixed(fixed)
  const r = normalizeReceived(received)
  return { fixed: f, received: r, pending: f - r }
}

export function derivePaymentStatusFromFees(
  fixed: number,
  received: number,
  pending: number,
  overdueAmount = 0,
): 'paid' | 'pending' | 'partial' | 'overdue' | 'none' {
  if (fixed <= 0 && received <= 0) return 'none'
  if (pending <= 0 && received > 0) return 'paid'
  if (overdueAmount > 0 && pending > 0) return 'overdue'
  if (received > 0 && pending > 0) return 'partial'
  if (received <= 0 && pending > 0) return 'pending'
  return 'paid'
}

/** Normalize Excel/UI currency labels to USD | INR | RUB. */
export function normalizeCurrency(raw: unknown): SupportedCurrency {
  const v = String(raw || '').trim().toUpperCase()
  if (!v) return 'USD'
  if (v === 'INR' || v === 'RS' || v === '₹' || v === 'RUPEE' || v === 'RUPEES') return 'INR'
  if (
    v === 'RUB' ||
    v === 'RUR' ||
    v.includes('RUBBLE') ||
    v.includes('RUBLE') ||
    v === '₽'
  ) {
    return 'RUB'
  }
  if (v === 'USD' || v === '$' || v === 'US$' || v === 'DOLLAR' || v === 'DOLLARS') return 'USD'
  return 'USD'
}

export function currencySymbol(currency: string): string {
  const c = normalizeCurrency(currency)
  if (c === 'INR') return '₹'
  if (c === 'RUB') return '₽'
  return '$'
}

export function formatAmountInCurrency(amount: number, currency: string): string {
  const c = normalizeCurrency(currency)
  const abs = Math.abs(amount)
  const sign = amount < 0 ? '-' : ''
  if (c === 'INR') {
    return `${sign}${new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(abs)}`
  }
  if (c === 'RUB') {
    return `${sign}${new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(abs)}`
  }
  return `${sign}${new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(abs)}`
}

export const SUPPORTED_CURRENCIES: SupportedCurrency[] = ['USD', 'INR', 'RUB']
