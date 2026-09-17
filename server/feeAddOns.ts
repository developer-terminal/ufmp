import { calculateFees, normalizeFixed, normalizeReceived } from './feeCalc.js'

export const DEFAULT_MESS_USD = 1500
export const DEFAULT_OTAC_USD = 1500

export type FeeAppliedTo = 'tuition' | 'mess' | 'otac'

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

/** Tagged installments win. Untagged ledger (import / old data) waterfalls Received onto Mess, then OTAC, then tuition. */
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

export function hasExplicitAddOnColumns(messCharges: unknown, otac: unknown): boolean {
  return Number(messCharges) > 0 || Number(otac) > 0
}

export function parseYesNo(raw: unknown): boolean | undefined {
  const v = String(raw ?? '').trim().toLowerCase()
  if (!v) return undefined
  if (['yes', 'y', 'true', '1', 'on', 'opted', 'opted in'].includes(v)) return true
  if (['no', 'n', 'false', '0', 'off'].includes(v)) return false
  return undefined
}

/** When Fixed already includes Mess+OTAC, tuition is Fixed − add-ons; otherwise Fixed is tuition-only. */
export function inferTuitionDue(fixed: unknown, academicFee: unknown, messDue: unknown, otacDue: unknown): number {
  const tuitionHint = Math.max(0, normalizeFixed(academicFee))
  if (tuitionHint > 0) return tuitionHint
  const total = normalizeFixed(fixed)
  const mess = Math.max(0, normalizeFixed(messDue))
  const otac = Math.max(0, normalizeFixed(otacDue))
  const addOns = mess + otac
  if (addOns > 0 && total >= addOns + 3000) return Math.max(0, total - addOns)
  return Math.max(0, total)
}

export function applyOptInOverrides(
  base: { messOptedIn: boolean; messCharges: number; otacOptedIn: boolean; otac: number },
  flags: { messOptedIn?: boolean; otacOptedIn?: boolean },
): { messOptedIn: boolean; messCharges: number; otacOptedIn: boolean; otac: number } {
  let { messOptedIn, messCharges, otacOptedIn, otac } = base
  if (flags.messOptedIn === false) {
    messOptedIn = false
    messCharges = 0
  } else if (flags.messOptedIn === true) {
    messOptedIn = true
    messCharges = addOnDue(true, messCharges)
  }
  if (flags.otacOptedIn === false) {
    otacOptedIn = false
    otac = 0
  } else if (flags.otacOptedIn === true) {
    otacOptedIn = true
    otac = addOnDue(true, otac)
  }
  return { messOptedIn, messCharges, otacOptedIn, otac }
}

function amt(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? Math.round(n) : 0
}

/**
 * Sheet Tuition/Mess/Admin columns.
 * Total Due = tuition + hostel + mess + admin due.
 * Total Received = tuition + hostel + mess + admin received.
 * Total Pending = (due − received) per bucket, summed (negative = excess).
 */
export function composeFromSheetComponents(input: {
  tuitionDue?: unknown
  hostelDue?: unknown
  messDue?: unknown
  otacDue?: unknown
  tuitionPaid?: unknown
  hostelPaid?: unknown
  messPaid?: unknown
  otacPaid?: unknown
  totalReceived?: unknown
  sheetPending?: unknown
}) {
  const tuitionDue = Math.max(0, amt(input.tuitionDue))
  const hostelDue = Math.max(0, amt(input.hostelDue))
  const messDue = Math.max(0, amt(input.messDue))
  const otacDue = Math.max(0, amt(input.otacDue))
  const tuitionPaid = amt(input.tuitionPaid)
  const hostelPaid = amt(input.hostelPaid)
  const messPaid = amt(input.messPaid)
  const otacPaid = amt(input.otacPaid)
  const paidSum = tuitionPaid + hostelPaid + messPaid + otacPaid
  const fixed = tuitionDue + hostelDue + messDue + otacDue
  const receivedRaw = Number(input.totalReceived)
  const listedReceived = Number.isFinite(receivedRaw) ? normalizeReceived(receivedRaw) : 0
  const received = paidSum > 0 ? paidSum : listedReceived
  const pending = (tuitionDue - tuitionPaid)
    + (hostelDue - hostelPaid)
    + (messDue - messPaid)
    + (otacDue - otacPaid)
  return {
    fixed,
    received,
    pending,
    academicFee: tuitionDue,
    hostelFee: hostelDue,
    messOptedIn: messDue > 0,
    messCharges: messDue,
    messReceived: messPaid,
    messPending: messDue - messPaid,
    otacOptedIn: otacDue > 0,
    otac: otacDue,
    otacReceived: otacPaid,
    otacPending: otacDue - otacPaid,
    tuitionReceived: tuitionPaid,
    usedSheetPending: false,
    foldedAddOns: false,
    sheetPaidSplit: true,
  }
}

/**
 * Fold Mess + OTAC into Fixed when the sheet Fixed is tuition-only.
 * USD Received is the paid figure — do not use INR installment cells here.
 */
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
      /* Fixed already includes add-ons */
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
      // Tuition-only Fixed (e.g. 4500). Skip when Fixed already looks like tuition+add-ons (e.g. 7500).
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
