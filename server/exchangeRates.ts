/**
 * Centralized exchange-rate configuration.
 * Prefer extending AppContext/settings later — do not scatter rates in UI code.
 */
export const EXCHANGE_RATES = {
  USD_TO_INR: 98.5,
  /** Global (non-TSMU): 1 RUB ≈ 1.7 INR */
  RUB_TO_INR: 1.7,
} as const

/**
 * Tver State Medical University (TSMU) is RUB-primary.
 * When a payment is entered in INR, convert with: RUB = INR × 1.5
 * Example: ₹250 entered → ₽375 credited.
 */
export const TSMU_EXCHANGE = {
  INR_TO_RUB: 1.5,
} as const

/** Inverse of TSMU_EXCHANGE.INR_TO_RUB (1 RUB = 2/3 INR). */
export const TSMU_RUB_TO_INR = 1 / TSMU_EXCHANGE.INR_TO_RUB

export type ReportingCurrency = 'USD' | 'INR' | 'RUB'

export function isTsmuUniversityRef(codeOrName?: string | null): boolean {
  const raw = String(codeOrName || '').trim()
  if (!raw) return false
  const upper = raw.toUpperCase()
  if (upper === 'TSMU' || upper === 'TVSMU' || upper === 'TVER') return true
  const lower = raw.toLowerCase()
  return (
    lower.includes('tver state medical')
    || lower === 'tver-state-medical-university'
    || (lower.includes('tver') && lower.includes('medical'))
  )
}

/** Mongo factor: INR ÷ 98.5, RUB via INR (TSMU uses 1.5 INR→RUB), else 1. */
export function mongoUsdFactorExpr() {
  const inrToUsd = 1 / EXCHANGE_RATES.USD_TO_INR
  const rubToUsd = EXCHANGE_RATES.RUB_TO_INR / EXCHANGE_RATES.USD_TO_INR
  const tsmuRubToUsd = TSMU_RUB_TO_INR / EXCHANGE_RATES.USD_TO_INR
  return {
    $let: {
      vars: {
        c: {
          $toUpper: {
            $trim: { input: { $toString: { $ifNull: ['$currency', 'USD'] } } },
          },
        },
        uni: {
          $toUpper: {
            $trim: {
              input: {
                $toString: {
                  $ifNull: ['$universityCode', { $ifNull: ['$university', { $ifNull: ['$universityId', ''] }] }],
                },
              },
            },
          },
        },
        uniName: {
          $toLower: {
            $trim: { input: { $toString: { $ifNull: ['$university', ''] } } },
          },
        },
      },
      in: {
        $let: {
          vars: {
            isTsmu: {
              $or: [
                { $in: ['$$uni', ['TSMU', 'TVSMU', 'TVER']] },
                { $regexMatch: { input: '$$uniName', regex: 'tver.*medical|medical.*tver', options: 'i' } },
              ],
            },
          },
          in: {
            $switch: {
              branches: [
                { case: { $in: ['$$c', ['INR', 'RS', '₹', 'RUPEE', 'RUPEES']] }, then: inrToUsd },
                {
                  case: {
                    $and: [
                      { $in: ['$$c', ['RUB', 'RUR', 'RUBLE', 'RUBLES']] },
                      '$$isTsmu',
                    ],
                  },
                  then: tsmuRubToUsd,
                },
                { case: { $in: ['$$c', ['RUB', 'RUR', 'RUBLE', 'RUBLES']] }, then: rubToUsd },
              ],
              default: 1,
            },
          },
        },
      },
    },
  }
}
