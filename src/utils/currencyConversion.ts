/**
 * Client currency conversion — mirrors server/exchangeRates.ts + currencyConversion.ts.
 * Use for display normalization (INR/RUB → USD) in lists, dashboards, and reports.
 */
import { normalizeCurrency, type SupportedCurrency } from './feeCalc'
import { formatUSD, formatINR } from './format'
import { isIsolatedUniversityCode } from './universityPartition'

export const EXCHANGE_RATES = {
  USD_TO_INR: 98.5,
  RUB_TO_INR: 1.7,
} as const

/** TSMU: INR entered × 1.5 = RUB credited (₽375 for ₹250). */
export const TSMU_EXCHANGE = {
  INR_TO_RUB: 1.5,
} as const

export const TSMU_RUB_TO_INR = 1 / TSMU_EXCHANGE.INR_TO_RUB

export type ReportingCurrency = 'USD' | 'INR' | 'RUB'

export function roundMoney(amount: number, decimals = 2): number {
  if (!Number.isFinite(amount)) return 0
  const factor = 10 ** decimals
  return Math.round(amount * factor) / factor
}

export function isTsmuUniversityRef(codeOrName?: string | null): boolean {
  return isIsolatedUniversityCode(codeOrName)
}

/** Convert INR → RUB for Tver (business rate 1.5). */
export function inrToTsmuRub(amountInr: number): number {
  return roundMoney((Number(amountInr) || 0) * TSMU_EXCHANGE.INR_TO_RUB)
}

/** Convert RUB → INR for Tver (inverse of 1.5). */
export function tsmuRubToInr(amountRub: number): number {
  return roundMoney((Number(amountRub) || 0) * TSMU_RUB_TO_INR)
}

export function toInr(
  amount: number,
  from: SupportedCurrency | string,
  options?: { tsmu?: boolean },
): number {
  const currency = normalizeCurrency(from)
  const value = Number(amount) || 0
  if (currency === 'INR') return roundMoney(value)
  if (currency === 'USD') return roundMoney(value * EXCHANGE_RATES.USD_TO_INR)
  if (currency === 'RUB') {
    const rubToInr = options?.tsmu ? TSMU_RUB_TO_INR : EXCHANGE_RATES.RUB_TO_INR
    return roundMoney(value * rubToInr)
  }
  return roundMoney(value * EXCHANGE_RATES.USD_TO_INR)
}

export function fromInr(
  amountInr: number,
  to: SupportedCurrency | string,
  options?: { tsmu?: boolean },
): number {
  const currency = normalizeCurrency(to)
  const value = Number(amountInr) || 0
  if (currency === 'INR') return roundMoney(value)
  if (currency === 'USD') return roundMoney(value / EXCHANGE_RATES.USD_TO_INR, 4)
  if (currency === 'RUB') {
    if (options?.tsmu) return roundMoney(value * TSMU_EXCHANGE.INR_TO_RUB)
    return roundMoney(value / EXCHANGE_RATES.RUB_TO_INR, 4)
  }
  return roundMoney(value / EXCHANGE_RATES.USD_TO_INR, 4)
}

export function convertCurrency(
  amount: number,
  from: SupportedCurrency | string,
  to: SupportedCurrency | string,
  options?: { tsmu?: boolean },
): number {
  const source = normalizeCurrency(from)
  const target = normalizeCurrency(to)
  if (source === target) return roundMoney(amount)
  // Direct TSMU INR ↔ RUB (avoid global RUB bridge)
  if (options?.tsmu && source === 'INR' && target === 'RUB') return inrToTsmuRub(amount)
  if (options?.tsmu && source === 'RUB' && target === 'INR') return tsmuRubToInr(amount)
  return fromInr(toInr(amount, source, options), target, options)
}

/** Convert any student fee amount to USD for unified admin display. */
export function convertToUsd(
  amount: number,
  currency?: string | null,
  options?: { tsmu?: boolean },
): number {
  return convertCurrency(Number(amount) || 0, currency || 'USD', 'USD', options)
}

export function normalizeToReportingCurrency(
  totals: Partial<Record<ReportingCurrency, number>>,
  target: ReportingCurrency = 'USD',
  options?: { tsmu?: boolean },
): number {
  let inr = 0
  inr += toInr(totals.USD || 0, 'USD', options)
  inr += toInr(totals.INR || 0, 'INR', options)
  inr += toInr(totals.RUB || 0, 'RUB', options)
  return fromInr(inr, target, options)
}

/** Format fee for admin student lists — INR/RUB converted to USD at configured rates. */
export function formatStudentAmountUsd(
  amount: number,
  currency?: string | null,
  options?: { tsmu?: boolean },
): string {
  return formatUSD(convertToUsd(amount, currency, options))
}

export function formatRub(amount: number): string {
  const n = Number(amount) || 0
  const sign = n < 0 ? '-' : ''
  return `${sign}₽${Math.abs(Math.round(n)).toLocaleString('en-US')}`
}

/**
 * List/dashboard amount for main (USD) vs Tver partition (RUB).
 * `amount` is the native student-currency value from the student record.
 */
export function formatPartitionFeeAmount(
  amount: number,
  currency?: string | null,
  opts?: { tsmu?: boolean },
): string {
  const cur = normalizeCurrency(currency || (opts?.tsmu ? 'RUB' : 'USD'))
  if (opts?.tsmu || cur === 'RUB') {
    // Native RUB for Tver; if student still on INR, convert with 1.5
    if (cur === 'INR') return formatRub(inrToTsmuRub(amount))
    if (cur === 'USD') return formatRub(convertCurrency(amount, 'USD', 'RUB', { tsmu: true }))
    return formatRub(amount)
  }
  return formatStudentAmountUsd(amount, cur)
}

/** Show native currency label when converted (optional subtitle). */
export function formatStudentAmountWithUsd(
  amount: number,
  currency?: string | null,
): { usd: string; native?: string } {
  const cur = normalizeCurrency(currency || 'USD')
  const usd = formatStudentAmountUsd(amount, cur)
  if (cur === 'USD') return { usd }
  if (cur === 'INR') {
    return { usd, native: formatINR(Number(amount) || 0) }
  }
  return {
    usd,
    native: formatRub(Number(amount) || 0),
  }
}
