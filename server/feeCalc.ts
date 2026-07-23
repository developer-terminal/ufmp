/** Re-export shared fee math for the Express/tsx server. */
export {
  normalizeReceived,
  normalizeFixed,
  calculatePending,
  calculateFees,
  derivePaymentStatusFromFees,
  normalizeCurrency,
  currencySymbol,
  formatAmountInCurrency,
  SUPPORTED_CURRENCIES,
  type SupportedCurrency,
  type FeeBreakdown,
} from '../src/utils/feeCalc.ts'
