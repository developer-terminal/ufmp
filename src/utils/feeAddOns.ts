import { calculateFees, normalizeFixed, normalizeReceived } from './feeCalc'
import { convertToUsd } from './currencyConversion'
import { formatStudentAmount, formatUSD } from './format'

export const DEFAULT_MESS_USD = 1500
export const DEFAULT_OTAC_USD = 1500

export type FeeAppliedTo = 'tuition' | 'mess' | 'otac'

export function appliedToLabel(raw: unknown): string {
  const v = normalizeAppliedTo(raw)
  if (v === 'mess') return 'Mess'
  if (v === 'otac') return 'Admin'
  return 'Tuition'
}

export function retainByLabel(raw: unknown): string {
  const v = String(raw || '').trim()
  if (!v) return ''
  if (/directly paid in university/i.test(v)) return 'Directly Received in University'
  if (/directly paid for remittance/i.test(v)) return 'Directly Received for Remittance'
  return v
}

export function normalizeAppliedTo(raw: unknown): FeeAppliedTo {
  const v = String(raw || '').trim().toLowerCase()
  if (v === 'mess' || v === 'mess charges' || v === 'mess fee' || v === 'messcharges') return 'mess'
  if (
    v === 'otac'
    || v === 'admin'
    || v === 'admin charge'
    || v === 'admincharge'
    || v === 'otac/admin'
    || v === 'otac admin'
  ) {
    return 'otac'
  }
  return 'tuition'
}

export function studentDueSplit(s: {
  academicFee?: number
  messCharges?: number
  otac?: number
  messOptedIn?: boolean
  otacOptedIn?: boolean
  totalFee?: number
  currency?: string
}) {
  const mess = (s.messOptedIn || Number(s.messCharges) > 0) ? Math.round(Number(s.messCharges || 0)) : 0
  const otac = (s.otacOptedIn || Number(s.otac) > 0) ? Math.round(Number(s.otac || 0)) : 0
  let tuition = Math.round(Number(s.academicFee || 0))
  const total = Math.round(Number(s.totalFee || 0))
  if (!tuition && total > 0) tuition = Math.max(0, total - mess - otac)
  if (mess + otac > 0 && tuition >= total && total > mess + otac) {
    tuition = total - mess - otac
  }
  return { tuition, mess, otac, currency: s.currency || 'USD', hasSplit: mess > 0 || otac > 0 }
}

export function formatDueSplitLine(
  split: { tuition: number; mess: number; otac: number; currency?: string },
  currency = split.currency || 'USD',
  native = false,
  opts?: { hideZero?: boolean; billed?: { tuition?: boolean; mess?: boolean; otac?: boolean } },
) {
  const fmt = (n: number) => (native ? formatStudentAmount(n, currency) : formatUSD(convertToUsd(n, currency)))
  const billed = opts?.billed || { tuition: true, mess: split.mess !== 0, otac: split.otac !== 0 }
  const parts: string[] = []
  const push = (label: string, n: number, show?: boolean) => {
    if (!show) return
    if (opts?.hideZero && n === 0) return
    parts.push(`${label} ${fmt(n)}`)
  }
  push('T', split.tuition, billed.tuition !== false)
  push('M', split.mess, billed.mess)
  push('A', split.otac, billed.otac)
  return parts.join(' · ')
}

export function studentFeeBifurcation(s: Parameters<typeof studentDueSplit>[0] & {
  paidFee?: number
  tuitionReceived?: number
  messReceived?: number
  otacReceived?: number
  yearFees?: Array<{ tuitionReceived?: number }>
}) {
  const due = studentDueSplit(s)
  const storedMess = s.messReceived
  const storedOtac = s.otacReceived
  const hasStoredPaid = s.tuitionReceived != null || storedMess != null || storedOtac != null
  let paid = { tuition: 0, mess: 0, otac: 0, currency: due.currency }
  if (hasStoredPaid) {
    paid.mess = Math.round(Number(storedMess || 0))
    paid.otac = Math.round(Number(storedOtac || 0))
    paid.tuition = resolveTuitionReceived(s)
  } else if (due.hasSplit) {
    paid = { ...resolveComponentReceived({
      totalReceived: s.paidFee,
      messDue: due.mess,
      otacDue: due.otac,
    }), currency: due.currency }
  }
  return {
    hasSplit: due.hasSplit,
    due,
    paid,
    pending: {
      tuition: due.tuition - paid.tuition,
      mess: due.mess - paid.mess,
      otac: due.otac - paid.otac,
      currency: due.currency,
    },
    billed: {
      tuition: due.tuition > 0 || paid.tuition !== 0,
      mess: due.mess > 0 || paid.mess !== 0,
      otac: due.otac > 0 || paid.otac !== 0,
    },
  }
}

/** USD amounts for fee Excel/CSV columns (Tuition / Mess / Admin). */
export function feeSplitUsd(s: Parameters<typeof studentFeeBifurcation>[0]) {
  const bi = studentFeeBifurcation(s)
  const toUsd = (n: number) => convertToUsd(n, bi.due.currency)
  return {
    tuitionDueUsd: toUsd(bi.due.tuition),
    messDueUsd: toUsd(bi.due.mess),
    otacDueUsd: toUsd(bi.due.otac),
    tuitionReceivedUsd: toUsd(bi.paid.tuition),
    messReceivedUsd: toUsd(bi.paid.mess),
    otacReceivedUsd: toUsd(bi.paid.otac),
    tuitionPendingUsd: toUsd(bi.pending.tuition),
    messPendingUsd: toUsd(bi.pending.mess),
    otacPendingUsd: toUsd(bi.pending.otac),
  }
}

export function feeSplitCaptions(
  s: Parameters<typeof studentFeeBifurcation>[0],
  opts?: { native?: boolean },
): { due: string | null; paid: string | null; pending: string | null } {
  const bi = studentFeeBifurcation(s)
  if (!bi.hasSplit) return { due: null, paid: null, pending: null }
  const native = Boolean(opts?.native)
  const due = formatDueSplitLine(bi.due, bi.due.currency, native, { billed: bi.billed })
  const paid = formatDueSplitLine(bi.paid, bi.paid.currency, native, { billed: bi.billed })
  const pending = formatDueSplitLine(bi.pending, bi.pending.currency, native, { billed: bi.billed, hideZero: true })
  return {
    due: due || null,
    paid: paid || null,
    pending: pending || null,
  }
}

/** Compact caption under Total Due. Null when Mess/Admin are not billed. */
export function dueSplitCaption(
  s: Parameters<typeof studentDueSplit>[0],
  opts?: { native?: boolean },
): string | null {
  return feeSplitCaptions(s, opts).due
}

export function addOnDue(optedIn: unknown, amount: unknown, fallback = DEFAULT_MESS_USD): number {
  if (!optedIn) return 0
  const n = Number(amount)
  if (Number.isFinite(n) && n > 0) return Math.round(n)
  return fallback
}

export function composeTotalDue(parts: {
  tuition: unknown
  hostel?: unknown
  messDue?: unknown
  otacDue?: unknown
}): number {
  return normalizeFixed(
    Number(parts.tuition || 0)
    + Number(parts.hostel || 0)
    + Number(parts.messDue || 0)
    + Number(parts.otacDue || 0),
  )
}

/** Sheet Received Tuition — never Total Received minus Mess/Admin. */
export function resolveTuitionReceived(input: {
  tuitionReceived?: unknown
  paidFee?: unknown
  messReceived?: unknown
  otacReceived?: unknown
  yearFees?: Array<{ tuitionReceived?: unknown }>
}): number {
  if (input.tuitionReceived != null && input.tuitionReceived !== '') {
    const n = Number(input.tuitionReceived)
    if (Number.isFinite(n)) return Math.round(n)
  }
  const yearSum = (input.yearFees || []).reduce((sum, row) => {
    const n = Number(row?.tuitionReceived || 0)
    return sum + (Number.isFinite(n) ? Math.round(n) : 0)
  }, 0)
  if (yearSum !== 0) return yearSum
  return Math.max(
    0,
    Math.round(Math.abs(Number(input.paidFee || 0)))
      - Math.round(Number(input.messReceived || 0))
      - Math.round(Number(input.otacReceived || 0)),
  )
}

export function sumAppliedReceived(
  installments: Array<Record<string, unknown>> | undefined,
  currency = 'USD',
): { tuition: number; mess: number; otac: number } {
  const out = { tuition: 0, mess: 0, otac: 0 }
  for (const inst of installments || []) {
    const status = String(inst.status || 'success')
    if (status && status !== 'success') continue
    const bucket = normalizeAppliedTo(inst.appliedTo)
    const amt = currency === 'INR'
      ? Number(inst.inrAmount || inst.amount || 0)
      : Number(inst.amountUsd || inst.amount || 0)
    if (Number.isFinite(amt) && amt > 0) out[bucket] += Math.round(amt)
  }
  return out
}

export function resolveComponentReceived(opts: {
  installments?: Array<Record<string, unknown>>
  totalReceived: unknown
  messDue: number
  otacDue: number
  currency?: string
}): { tuition: number; mess: number; otac: number } {
  const tagged = sumAppliedReceived(opts.installments, opts.currency)
  const anyTag = (opts.installments || []).some((inst) => {
    const raw = String(inst.appliedTo || '').trim().toLowerCase()
    return raw === 'mess' || raw === 'otac' || raw === 'admin' || raw === 'admin charge'
  })
  if (anyTag) return tagged

  let rest = normalizeReceived(opts.totalReceived)
  const mess = Math.min(rest, Math.max(0, opts.messDue))
  rest -= mess
  const otac = Math.min(rest, Math.max(0, opts.otacDue))
  rest -= otac
  return { tuition: rest, mess, otac }
}

export function resolveImportedComponentFees(input: {
  fixed: unknown
  received: unknown
  sheetPending?: unknown
  academicFee?: unknown
  messCharges?: unknown
  otac?: unknown
  yearOfStudy?: unknown
  session?: unknown
}): {
  fixed: number
  received: number
  pending: number
  academicFee: number
  messOptedIn: boolean
  messCharges: number
  otacOptedIn: boolean
  otac: number
  usedSheetPending: boolean
  foldedAddOns: boolean
} {
  const received = normalizeReceived(input.received)
  const tuitionHint = Math.max(0, normalizeFixed(input.academicFee))
  let mess = Math.max(0, normalizeFixed(input.messCharges))
  let otac = Math.max(0, normalizeFixed(input.otac))
  let messOptedIn = mess > 0
  let otacOptedIn = otac > 0
  let fixed = normalizeFixed(input.fixed)
  let folded = false

  const addOns = mess + otac
  if (addOns > 0) {
    if (tuitionHint > 0 && Math.abs(fixed - tuitionHint) <= 1) {
      fixed += addOns
      folded = true
    } else if (tuitionHint > 0 && Math.abs(fixed - (tuitionHint + addOns)) <= 1) {
      /* already included */
    } else if (
      Math.abs(received - (fixed + addOns)) <= 2
      || Math.abs((received - fixed) - addOns) <= 2
    ) {
      fixed += addOns
      folded = true
    } else if (
      fixed >= 3000
      && fixed < addOns * 2
      && addOns >= 1000
      && addOns <= 4000
    ) {
      fixed += addOns
      folded = true
    }
  } else {
    const year = Number(input.yearOfStudy || 0)
    const session = String(input.session || '')
    const isFirstYear = year === 1 || /1st/i.test(String(input.yearOfStudy || ''))
    const isCurrentIntake = /2026/.test(session)
    const gap = received - fixed
    if (isFirstYear && isCurrentIntake && gap >= 2500 && gap <= 3500) {
      mess = DEFAULT_MESS_USD
      otac = DEFAULT_OTAC_USD
      messOptedIn = true
      otacOptedIn = true
      fixed += mess + otac
      folded = true
    }
  }

  const academicFee = tuitionHint > 0
    ? tuitionHint
    : Math.max(0, fixed - (messOptedIn ? mess : 0) - (otacOptedIn ? otac : 0))

  const calculated = calculateFees(fixed, received)
  const sheetRaw = Number(input.sheetPending)
  let pending = calculated.pending
  let usedSheetPending = false
  if (Number.isFinite(sheetRaw)) {
    const sheetPending = Math.round(sheetRaw)
    if (folded && sheetPending < 0 && calculated.pending >= -1) {
      pending = calculated.pending
    } else if (!folded) {
      pending = sheetPending
      usedSheetPending = true
    } else if (Math.abs(sheetPending - calculated.pending) <= 1) {
      pending = sheetPending
      usedSheetPending = true
    }
  }

  return {
    fixed,
    received,
    pending,
    academicFee,
    messOptedIn,
    messCharges: messOptedIn ? mess : 0,
    otacOptedIn,
    otac: otacOptedIn ? otac : 0,
    usedSheetPending,
    foldedAddOns: folded,
  }
}
