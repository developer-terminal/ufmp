type PaymentStatus = 'paid' | 'pending' | 'partial' | 'overdue'
import {
  calculateFees,
  derivePaymentStatusFromFees,
  normalizeCurrency,
  normalizeFixed,
  normalizeReceived,
} from './feeCalc.js'
import {
  calculateStudentFee,
} from './feeCalculationService.js'
import {
  normalizeInstallments,
  storedFeeTotals,
} from './feeModel.js'
import {
  formatStudyYearLabel,
  getEffectiveYearOfStudy,
} from './academicYear.js'
import { normalizeReceiptUrl } from './fileStorage.js'
import { canonicalSdmId } from './sdmId.js'

export function formatYearLabel(year: number | string | undefined): string {
  return formatStudyYearLabel(year)
}

export function mapDbStudentToFrontend(doc: Record<string, any>) {
  const yearFees = (doc.yearFees || []) as Array<Record<string, unknown>>
  const stored = storedFeeTotals(doc)
  const paymentHistory = normalizeInstallments(
    (doc.installments || doc.paymentHistory || []) as Array<Record<string, unknown>>,
    normalizeCurrency(doc.currency),
    {
      totalDue: stored.fixed,
      university: String(doc.universityCode || doc.university || doc.universityId || ''),
    },
  ).map((inst) => ({
    ...inst,
    receiptUrl: normalizeReceiptUrl(inst.receiptUrl, (inst as { fileId?: string }).fileId),
  }))
  const feeSnapshot = calculateStudentFee(doc)
  const feeTotals = {
    fixed: stored.fixed,
    received: stored.received,
    pending: stored.pending,
    academicFee: stored.academicFee || feeSnapshot.academicFee,
    paymentStatus: stored.paymentStatus,
    currency: stored.currency,
  }
  const paymentStatus = feeSnapshot.paymentStatus

  const rawSdm = String(doc.sdmId || '')
  const sdmId = canonicalSdmId(rawSdm)

  const effectiveYear = getEffectiveYearOfStudy(doc)
  const yearLabel = formatYearLabel(effectiveYear)
  const course = yearLabel

  const paidInUniv = doc.paidInUniversity || {
    '1stSem': doc.paidInUniv_1stSem,
    '2ndSem': doc.paidInUniv_2ndSem,
  }

  return {
    id: String(doc._id || doc.id),
    sdmId,
    name: String(doc.name || doc.studentName || ''),
    email: String(doc.email || `${rawSdm || 'student'}@ruseducation.in`),
    phone: String(doc.phone || doc.contact || ''),
    passportNumber: String(doc.passportNumber || ''),
    university: String(doc.university || ''),
    universityId: String(doc.universityId || ''),
    universityCode: String(doc.universityCode || ''),
    course,
    session: String(doc.session || ''),
    sessionId: String(doc.sessionId || doc.session || '2024-2030'),
    admissionType: String(doc.admissionType || 'Fresh'),
    packageType: String(doc.packageType || doc.mode || ''),
    address: String(doc.address || ''),
    state: doc.state || '',
    city: doc.city || '',
    pinCode: doc.pinCode || '',
    adminId: String(doc.adminId || 'admin-1'),
    hostelFee: Number(doc.hostelFee || 0),
    messCharges: Number(doc.messCharges || 0),
    messOptedIn: Boolean(doc.messOptedIn),
    messReceived: Number(doc.messReceived || 0),
    messPending: Number(doc.messPending || 0),
    otac: Number(doc.otac || 0),
    otacOptedIn: Boolean(doc.otacOptedIn),
    otacReceived: Number(doc.otacReceived || 0),
    otacPending: Number(doc.otacPending || 0),
    tuitionReceived: doc.tuitionReceived != null ? Number(doc.tuitionReceived) : undefined,
    tuitionPending: doc.tuitionPending != null ? Number(doc.tuitionPending) : undefined,
    academicFee: feeTotals.academicFee,
    otherCharges: Number(doc.otherCharges || doc.otac || 0),
    scholarship: Number(doc.scholarship || 0),
    discount: Number(doc.discount || 0),
    fine: Number(doc.fine || 0),
    totalFee: feeTotals.fixed,
    paidFee: feeTotals.received,
    pendingFee: feeTotals.pending,
    overdueFee: 0,
    upcomingFee: feeSnapshot.upcomingFee,
    feeMode: feeSnapshot.feeMode,
    paymentStatus,
    lastPaymentDate: doc.lastPaymentDate,
    nextDueDate: doc.nextDueDate || '2026-09-01T00:00:00Z',
    hostelBlock: doc.hostelBlock || '',
    hostelRoom: doc.hostelRoom || '',
    guardianName: String(doc.guardianName || doc.father?.name || ''),
    guardianPhone: String(doc.guardianPhone || doc.father?.phone || doc.phone || doc.contact || ''),
    guardianRelation: String(doc.guardianRelation || 'Father'),
    fatherName: doc.fatherName || doc.father?.name || '',
    fatherPhone: doc.fatherPhone || doc.father?.phone || '',
    fatherEmail: doc.fatherEmail || doc.father?.email || '',
    motherName: doc.motherName || doc.mother?.name || '',
    motherPhone: doc.motherPhone || doc.mother?.phone || '',
    motherEmail: doc.motherEmail || doc.mother?.email || '',
    status: String(doc.status || 'Studying'),
    enrollmentYearOfStudy: Number(doc.enrollmentYearOfStudy || 1),
    currentYearOfStudy: effectiveYear,
    yearManualOverride: doc.yearManualOverride != null ? Number(doc.yearManualOverride) : null,
    yearManualReason: doc.yearManualReason ? String(doc.yearManualReason) : undefined,
    branchName: String(doc.branchName || doc.branch || ''),
    branch: String(doc.branch || doc.branchName || ''),
    counsellor: String(doc.counsellor || doc.agentName || ''),
    contactNumber: String(doc.contactNumber || doc.contact || doc.phone || ''),
    agentName: String(doc.agentName || doc.counsellor || ''),
    currency: feeTotals.currency,
    paidInUniversity: paidInUniv,
    remark: String(doc.remark || ''),
    srNo: String(doc.srNo || ''),
    lastFeeReminderAt: doc.lastFeeReminderAt
      ? new Date(doc.lastFeeReminderAt).toISOString()
      : undefined,
    passedOutAt: doc.passedOutAt ? new Date(doc.passedOutAt).toISOString() : undefined,
    passoutReason: doc.passoutReason ? String(doc.passoutReason) as 'auto' | 'manual' : undefined,
    passoutByAdminName: doc.passoutByAdminName ? String(doc.passoutByAdminName) : undefined,
    yearFees,
    feeRecords: doc.feeRecords || [],
    paymentHistory,
  }
}

function parseFlexibleNumber(value: unknown): number | undefined {
  if (value == null || value === '') return undefined
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  const text = String(value).replace(/,/g, '').trim()
  if (!text || /included|optional|n\/?a|not available|approx/i.test(text)) return undefined
  const match = text.match(/-?\d+(\.\d+)?/)
  if (!match) return undefined
  const n = Number(match[0])
  return Number.isFinite(n) ? n : undefined
}

function omitUndefined<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as T
}

export function mapFrontendToDb(data: Record<string, any>) {
  const enrollment = parseFlexibleNumber(data.enrollmentYearOfStudy)
  const overrideProvided = Object.prototype.hasOwnProperty.call(data, 'yearManualOverride')
  const hasManual =
    overrideProvided &&
    data.yearManualOverride !== undefined &&
    data.yearManualOverride !== null &&
    data.yearManualOverride !== '' &&
    Number(data.yearManualOverride) > 0
  const hasCurrentYear =
    data.currentYearOfStudy !== undefined &&
    data.currentYearOfStudy !== null &&
    data.currentYearOfStudy !== ''

  const effectiveYear = hasManual
    ? Number(data.yearManualOverride)
    : hasCurrentYear
      ? Number(data.currentYearOfStudy)
      : enrollment
        ? getEffectiveYearOfStudy({
            session: data.session || data.sessionId,
            enrollmentYearOfStudy: enrollment,
            currentYearOfStudy: data.currentYearOfStudy,
            yearManualOverride: null,
          })
        : undefined

  const yearLabel = effectiveYear != null ? formatYearLabel(effectiveYear) : undefined
  const academicFee = parseFlexibleNumber(data.academicFee)
  const hostelFee = parseFlexibleNumber(data.hostelFee)
  const messCharges = parseFlexibleNumber(data.messCharges)
  const otherCharges = parseFlexibleNumber(data.otherCharges)
  const totalFee = parseFlexibleNumber(data.totalFee ?? data.packageTotal)
  const paidFee = parseFlexibleNumber(data.paidFee)

  return omitUndefined({
    sdmId: data.sdmId ? canonicalSdmId(String(data.sdmId)) : data.sdmId,
    name: data.name,
    studentName: data.name,
    email: data.email,
    phone: data.phone,
    contact: data.phone,
    passportNumber: data.passportNumber,
    address: data.address,
    state: data.state,
    city: data.city,
    pinCode: data.pinCode,
    session: data.session,
    sessionId: data.sessionId,
    admissionType: data.admissionType,
    mode: data.packageType || data.mode,
    packageType: data.packageType || data.mode,
    branch: data.branchName || data.branch,
    branchName: data.branchName || data.branch,
    counsellor: data.agentName || data.counsellor,
    agentName: data.agentName || data.counsellor,
    yearOfStudy: yearLabel,
    course: yearLabel || data.course,
    enrollmentYearOfStudy: enrollment,
    currentYearOfStudy: hasCurrentYear || hasManual ? effectiveYear : undefined,
    yearManualOverride: overrideProvided ? (hasManual ? Number(data.yearManualOverride) : null) : undefined,
    yearManualReason: overrideProvided ? (hasManual ? (data.yearManualReason || '') : '') : undefined,
    university: data.university,
    universityId: data.universityId,
    universityCode: data.universityCode,
    status: data.status,
    father: {
      name: data.fatherName,
      phone: data.fatherPhone,
      email: data.fatherEmail,
    },
    mother: {
      name: data.motherName,
      phone: data.motherPhone,
      email: data.motherEmail,
    },
    fatherName: data.fatherName,
    fatherPhone: data.fatherPhone,
    fatherEmail: data.fatherEmail,
    motherName: data.motherName,
    motherPhone: data.motherPhone,
    motherEmail: data.motherEmail,
    guardianName: data.guardianName,
    guardianPhone: data.guardianPhone,
    guardianRelation: data.guardianRelation,
    hostelBlock: data.hostelBlock,
    hostelRoom: data.hostelRoom,
    academicFee,
    hostelFee,
    messCharges,
    messOptedIn: data.messOptedIn != null ? Boolean(data.messOptedIn) : undefined,
    otac: parseFlexibleNumber(data.otac),
    otacOptedIn: data.otacOptedIn != null ? Boolean(data.otacOptedIn) : undefined,
    otherCharges,
    currency: data.currency ? normalizeCurrency(data.currency) : undefined,
    ...(Array.isArray(data.yearFees) ? { yearFees: data.yearFees } : {}),
    ...(Array.isArray(data.paymentHistory) || Array.isArray(data.installments)
      ? {
          installments: data.paymentHistory || data.installments,
          paymentHistory: data.paymentHistory || data.installments,
        }
      : {}),
    totalFee: totalFee != null ? normalizeFixed(totalFee) : undefined,
    paidFee: paidFee != null ? normalizeReceived(paidFee) : undefined,
    pendingFee: totalFee != null && paidFee != null
      ? calculateFees(totalFee, paidFee).pending
      : undefined,
    paymentStatus: data.paymentStatus,
    remark: data.remark || data.remarks,
  })
}
