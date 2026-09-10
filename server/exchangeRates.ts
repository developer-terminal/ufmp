/**
 * Centralized exchange-rate configuration.
 * Prefer extending AppContext/settings later — do not scatter rates in UI code.
 */
export const EXCHANGE_RATES = {
  USD_TO_INR: 98.5,
  RUB_TO_INR: 1.7,
} as const

export type ReportingCurrency = 'USD' | 'INR' | 'RUB'
