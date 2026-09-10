/**
 * Client currency conversion — mirrors server/exchangeRates.ts + currencyConversion.ts.
 * Use for display normalization (INR/RUB → USD) in lists, dashboards, and reports.
 */
import { normalizeCurrency, type SupportedCurrency } from './feeCalc'
import { formatUSD } from './format'

export const EXCHANGE_RATES = {
  USD_TO_INR: 98.5,
  RUB_TO_INR: 1.7,
} as const

export type ReportingCurrency = 'USD' | 'INR' | 'RUB'

export function roundMoney(amount: number, decimals = 2): number {
  if (!Number.isFinite(amount)) return 0
  const factor = 10 ** decimals
  return Math.round(amount * factor) / factor
}

export function toInr(amount: number, from: SupportedCurrency | string): number {
  const currency = normalizeCurrency(from)
  const value = Number(amount) || 0
  if (currency === 'INR') return roundMoney(value)
  if (currency === 'USD') return roundMoney(value * EXCHANGE_RATES.USD_TO_INR)
  if (currency === 'RUB') return roundMoney(value * EXCHANGE_RATES.RUB_TO_INR)
  return roundMoney(value * EXCHANGE_RATES.USD_TO_INR)
}

export function fromInr(amountInr: number, to: SupportedCurrency | string): number {
  const currency = normalizeCurrency(to)
  const value = Number(amountInr) || 0
  if (currency === 'INR') return roundMoney(value)
  if (currency === 'USD') return roundMoney(value / EXCHANGE_RATES.USD_TO_INR, 4)
  if (currency === 'RUB') return roundMoney(value / EXCHANGE_RATES.RUB_TO_INR, 4)
  return roundMoney(value / EXCHANGE_RATES.USD_TO_INR, 4)
}

export function convertCurrency(
  amount: number,
  from: SupportedCurrency | string,
  to: SupportedCurrency | string,
): number {
  const source = normalizeCurrency(from)
  const target = normalizeCurrency(to)
  if (source === target) return roundMoney(amount)
  return fromInr(toInr(amount, source), target)
}

/** Convert any student fee amount to USD for unified admin display. */
export function convertToUsd(amount: number, currency?: string | null): number {
  return convertCurrency(Number(amount) || 0, currency || 'USD', 'USD')
}

export function normalizeToReportingCurrency(
  totals: Partial<Record<ReportingCurrency, number>>,
  target: ReportingCurrency = 'USD',
): number {
  let inr = 0
  inr += toInr(totals.USD || 0, 'USD')
  inr += toInr(totals.INR || 0, 'INR')
  inr += toInr(totals.RUB || 0, 'RUB')
  return fromInr(inr, target)
}

/** Format fee for admin student lists — INR/RUB converted to USD at configured rates. */
export function formatStudentAmountUsd(amount: number, currency?: string | null): string {
  return formatUSD(convertToUsd(amount, currency))
}

/** Show native currency label when converted (optional subtitle). */
export function formatStudentAmountWithUsd(
  amount: number,
  currency?: string | null,
): { usd: string; native?: string } {
  const cur = normalizeCurrency(currency || 'USD')
  const usd = formatStudentAmountUsd(amount, cur)
  if (cur === 'USD') return { usd }
  return {
    usd,
    native: `${cur} ${Math.round(Number(amount) || 0).toLocaleString('en-US')}`,
  }
}
