/**
 * Centralized exchange-rate configuration.
 * Prefer extending AppContext/settings later — do not scatter rates in UI code.
 */
export const EXCHANGE_RATES = {
  USD_TO_INR: 98.5,
  RUB_TO_INR: 1.7,
} as const

export type ReportingCurrency = 'USD' | 'INR' | 'RUB'

/** Mongo factor: INR ÷ 98.5, RUB via INR, else 1. Inlined so it works without a prior $_usdFactor field. */
export function mongoUsdFactorExpr() {
  const inrToUsd = 1 / EXCHANGE_RATES.USD_TO_INR
  const rubToUsd = EXCHANGE_RATES.RUB_TO_INR / EXCHANGE_RATES.USD_TO_INR
  return {
    $let: {
      vars: {
        c: {
          $toUpper: {
            $trim: { input: { $toString: { $ifNull: ['$currency', 'USD'] } } },
          },
        },
      },
      in: {
        $switch: {
          branches: [
            { case: { $in: ['$$c', ['INR', 'RS', '₹', 'RUPEE', 'RUPEES']] }, then: inrToUsd },
            { case: { $in: ['$$c', ['RUB', 'RUR', 'RUBLE', 'RUBLES']] }, then: rubToUsd },
          ],
          default: 1,
        },
      },
    },
  }
}
