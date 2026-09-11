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

/**
 * Import pending: keep the sheet Pending cell (including negatives / excess credits).
 * Only fall back to Fixed − Received when Pending is blank.
 */
export function resolveImportedFees(
  fixed: unknown,
  received: unknown,
  sheetPending: unknown,
): FeeBreakdown & { usedSheetPending: boolean } {
  const fees = calculateFees(fixed, received)
  const n = Number(sheetPending)
  if (!Number.isFinite(n)) {
    return { ...fees, usedSheetPending: false }
  }
  return { ...fees, pending: Math.round(n), usedSheetPending: true }
}

/**
 * Excess is the credit on the sheet: |Pending| when Pending is negative.
 * Pending −432 → Excess 432. Positive or zero pending → Excess 0.
 */
export function calculateExcess(pending: unknown): number {
  const n = Number(pending)
  if (!Number.isFinite(n) || n >= 0) return 0
  return Math.abs(Math.round(n))
}

/**
 * Overpayment split for dashboards/reports.
 * Due $500 + paid $600 → applied $500 (counts as paid) + excess $100
 * when pending is stored as Fixed − Received (−100).
 */
export function splitAppliedPaidAndExcess(fixed: unknown, received: unknown): {
  due: number
  paidGross: number
  appliedPaid: number
  excess: number
} {
  const due = Math.max(0, normalizeFixed(fixed))
  const paidGross = normalizeReceived(received)
  const pending = due - paidGross
  return {
    due,
    paidGross,
    appliedPaid: Math.min(paidGross, due),
    excess: calculateExcess(pending),
  }
}

export function derivePaymentStatusFromFees(
  fixed: number,
  received: number,
  pending: number,
  _overdueAmount = 0,
): 'paid' | 'pending' | 'partial' | 'overdue' | 'none' {
  if (fixed <= 0 && received <= 0) return 'none'
  if (pending <= 0 && received > 0) return 'paid'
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
