import mongoose from 'mongoose'
import { University } from './models.js'
import { getBillingAcademicYearLabel } from './academicYear.js'
import {
  normalizeFixed,
} from './feeCalc.js'
import { buildStoredFeePatch, computeStudentFeeTotals, allocatePaymentToYearFees } from './feeModel.js'

export interface YearFeeAmounts {
  tuitionFixed: number
  hostelFixed: number
  messFixed: number
  adminCharge: number
  combinedFixed: number
}

function numFromMixed(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.round(value)
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>
    if (obj.usd != null && Number.isFinite(Number(obj.usd))) return Math.round(Number(obj.usd))
  }
  return 0
}

export function resolveUniversityYearAmounts(uniYear: Record<string, unknown>): YearFeeAmounts {
  const tuitionFixed =
    typeof uniYear.tuitionFee === 'number'
      ? Math.round(uniYear.tuitionFee)
      : numFromMixed(uniYear.tuitionFee) || Math.round(Number(uniYear.tuitionFeeRub) || 0)

  const messFixed = typeof uniYear.messFee === 'number' ? Math.round(uniYear.messFee) : 0
  const hostelFixed = Math.round(Number(uniYear.hostelFeeRub) || 0)
  const adminCharge = Math.round(Number(uniYear.adminCharge) || 0)
  const combinedFromTotal = numFromMixed(uniYear.totalFee)
  const combinedFixed =
    combinedFromTotal > 0
      ? combinedFromTotal
      : tuitionFixed + messFixed + hostelFixed + adminCharge

  return { tuitionFixed, hostelFixed, messFixed, adminCharge, combinedFixed }
}

export function buildYearFeeRow(academicYear: string, amounts: YearFeeAmounts) {
  const { tuitionFixed, hostelFixed, messFixed, combinedFixed } = amounts
  return {
    academicYear,
    tuitionFixed,
    tuitionReceived: 0,
    tuitionPending: tuitionFixed,
    hostelFixed,
    hostelReceived: 0,
    hostelPending: hostelFixed,
    messFixed,
    messReceived: 0,
    messPending: messFixed,
    combinedFixed,
    combinedReceived: 0,
    combinedPending: combinedFixed,
    refund: 0,
  }
}

function isOneTimePackage(student: Record<string, unknown>): boolean {
  const mode = String(student.packageType || student.mode || '').toLowerCase()
  return mode.includes('one') || mode === 'package'
}

function resolveUniversityYears(uni: Record<string, unknown>, student: Record<string, unknown>) {
  const session = String(student.session || student.sessionId || '').trim()
  const catalogs = Array.isArray(uni.feeCatalogs) ? uni.feeCatalogs as Array<Record<string, unknown>> : []
  if (session) {
    const hit = catalogs.find((row) => String(row.session) === session)
    if (hit?.years && Array.isArray(hit.years) && hit.years.length) {
      return hit.years as Array<Record<string, unknown>>
    }
  }
  if (catalogs.length === 1 && catalogs[0]?.years) {
    return catalogs[0].years as Array<Record<string, unknown>>
  }
  return (uni.years || []) as Array<Record<string, unknown>>
}

async function findUniversityForStudent(student: Record<string, unknown>) {
  const clauses: Record<string, unknown>[] = []
  const universityId = String(student.universityId || '')
  if (universityId && mongoose.isValidObjectId(universityId)) {
    clauses.push({ _id: universityId })
  }
  const code = String(student.universityCode || '').trim().toUpperCase()
  if (code) clauses.push({ code })
  const name = String(student.university || '').trim()
  if (name) clauses.push({ name })
  if (!clauses.length) return null
  return University.findOne({ $or: clauses, active: { $ne: false } })
}

/**
 * When study year advances, append university year-N fee into yearFees
 * and add it to Fixed / Pending.
 */
export async function applyUniversityFeeForStudyYear(
  student: Record<string, unknown>,
  studyYear: number,
  options?: { academicYearLabel?: string; force?: boolean },
): Promise<{
  applied: boolean
  amount: number
  academicYear: string
  reason?: string
  patch?: Record<string, unknown>
}> {
  const academicYear = options?.academicYearLabel || getBillingAcademicYearLabel()

  if (isOneTimePackage(student)) {
    return { applied: false, amount: 0, academicYear, reason: 'one-time package' }
  }

  const existingFees = Array.isArray(student.yearFees)
    ? (student.yearFees as Array<Record<string, unknown>>)
    : []

  if (!options?.force && existingFees.some((row) => String(row.academicYear) === academicYear)) {
    return { applied: false, amount: 0, academicYear, reason: 'fee already exists for academic year' }
  }

  const uni = await findUniversityForStudent(student)
  if (!uni) {
    return { applied: false, amount: 0, academicYear, reason: 'university not found' }
  }

  const uniRecord = typeof (uni as { toObject?: () => Record<string, unknown> }).toObject === 'function'
    ? (uni as { toObject: () => Record<string, unknown> }).toObject()
    : uni as Record<string, unknown>
  const uniYears = resolveUniversityYears(uniRecord, student)
  const uniYear = uniYears.find((y) => Number(y.year) === Number(studyYear))
  if (!uniYear) {
    return { applied: false, amount: 0, academicYear, reason: `no university fee for year ${studyYear}` }
  }

  const catalogAmounts = resolveUniversityYearAmounts(uniYear as unknown as Record<string, unknown>)
  const amounts = {
    ...catalogAmounts,
    messFixed: 0,
    adminCharge: 0,
    combinedFixed: catalogAmounts.tuitionFixed + catalogAmounts.hostelFixed,
  }
  if (amounts.combinedFixed <= 0) {
    return { applied: false, amount: 0, academicYear, reason: 'university year fee is zero' }
  }

  const newRow = buildYearFeeRow(academicYear, amounts)
  const yearFeesDraft = [...existingFees.filter((row) => String(row.academicYear) !== academicYear), newRow]

  const previousFixed = normalizeFixed(student.totalFee)
  const nextFixed = previousFixed + amounts.combinedFixed
  const totals = computeStudentFeeTotals(student, {
    totalFee: nextFixed,
    academicFee: amounts.tuitionFixed,
    hostelFee: amounts.hostelFixed,
    messCharges: amounts.messFixed,
    yearFees: yearFeesDraft,
  })
  const yearFees = allocatePaymentToYearFees(yearFeesDraft, totals.received)
  const stored = buildStoredFeePatch(totals)

  const patch: Record<string, unknown> = {
    yearFees,
    academicFee: amounts.tuitionFixed,
    hostelFee: amounts.hostelFixed,
    messCharges: amounts.messFixed,
    ...stored,
    paymentStatus: totals.paymentStatus,
    yearFeeAppliedFor: academicYear,
  }

  return {
    applied: true,
    amount: amounts.combinedFixed,
    academicYear,
    patch,
  }
}
