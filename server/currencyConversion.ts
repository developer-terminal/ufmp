import { EXCHANGE_RATES, type ReportingCurrency } from './exchangeRates.js'
import { normalizeCurrency, type SupportedCurrency } from './feeCalc.js'

/** Round to 4 decimal places for intermediate conversion; callers format for display. */
export function roundMoney(amount: number, decimals = 4): number {
  if (!Number.isFinite(amount)) return 0
  const factor = 10 ** decimals
  return Math.round(amount * factor) / factor
}

/** Convert any supported currency amount to INR (canonical intermediate). */
export function toInr(amount: number, from: SupportedCurrency | string): number {
  const currency = normalizeCurrency(from)
  const value = Number(amount) || 0
  if (currency === 'INR') return roundMoney(value, 2)
  if (currency === 'USD') return roundMoney(value * EXCHANGE_RATES.USD_TO_INR, 2)
  if (currency === 'RUB') return roundMoney(value * EXCHANGE_RATES.RUB_TO_INR, 2)
  return roundMoney(value * EXCHANGE_RATES.USD_TO_INR, 2)
}

/** Convert INR to target currency. */
export function fromInr(amountInr: number, to: SupportedCurrency | string): number {
  const currency = normalizeCurrency(to)
  const value = Number(amountInr) || 0
  if (currency === 'INR') return roundMoney(value, 2)
  if (currency === 'USD') return roundMoney(value / EXCHANGE_RATES.USD_TO_INR, 4)
  if (currency === 'RUB') return roundMoney(value / EXCHANGE_RATES.RUB_TO_INR, 4)
  return roundMoney(value / EXCHANGE_RATES.USD_TO_INR, 4)
}

/** Convert between any two supported currencies via INR bridge. */
export function convertCurrency(
  amount: number,
  from: SupportedCurrency | string,
  to: SupportedCurrency | string,
): number {
  const source = normalizeCurrency(from)
  const target = normalizeCurrency(to)
  if (source === target) return roundMoney(amount, 2)
  return fromInr(toInr(amount, source), target)
}

/** Normalize mixed-currency totals to a reporting currency (default USD). */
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
