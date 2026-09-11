/**
 * Client mirror of server fee calculation helpers.
 * Display should prefer API-returned values; these are for live form previews only.
 */
import { splitAppliedPaidAndExcess } from './feeCalc.js'

export {
  calculateFees,
  calculatePending,
  derivePaymentStatusFromFees,
  normalizeCurrency,
  normalizeFixed,
  normalizeReceived,
  splitAppliedPaidAndExcess,
} from './feeCalc.js'

export type { SupportedCurrency, FeeBreakdown } from './feeCalc.js'

export type StudentFeeDisplay = {
  totalDue: number
  paid: number
  pending: number
  pendingOutstanding: number
  excess: number
  overdue: number
  currency: string
}

/** Map API student row to display fields (authoritative values from server). */
export function mapStudentFeeDisplay(student: {
  totalFee?: number
  paidFee?: number
  pendingFee?: number
  overdueFee?: number
  currency?: string
}): StudentFeeDisplay {
  const totalDue = Number(student.totalFee || 0)
  const paid = Number(student.paidFee || 0)
  const pending = Number(student.pendingFee ?? totalDue - paid)
  const { excess } = splitAppliedPaidAndExcess(totalDue, paid)
  return {
    totalDue,
    paid,
    pending,
    pendingOutstanding: Math.max(0, pending),
    excess,
    overdue: 0,
    currency: String(student.currency || 'USD'),
  }
}
