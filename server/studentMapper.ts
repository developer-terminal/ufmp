type PaymentStatus = 'paid' | 'pending' | 'partial' | 'overdue'
import {
  calculateFees,
  derivePaymentStatusFromFees,
  normalizeCurrency,
  normalizeFixed,
  normalizeReceived,
} from './feeCalc.js'

export function formatYearLabel(year: number | string | undefined): string {
  const n = Number(year)
  if (!n || Number.isNaN(n)) return typeof year === 'string' ? year : 'MBBS'
  const ordinals = ['1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year', '6th Year']
  return ordinals[n - 1] || `${n}th Year`
}

function derivePaymentStatus(paid: number, pending: number): PaymentStatus {
  if (pending <= 0 && paid > 0) return 'paid'
  if (paid > 0 && pending > 0) return 'partial'
  if (paid <= 0 && pending > 0) return 'pending'
  return 'paid'
}

function mapInstallments(doc: Record<string, unknown>) {
  const raw = (doc.installments || doc.paymentHistory || []) as Array<Record<string, unknown>>
  const currency = normalizeCurrency(doc.currency)
  return raw.map((inst, idx) => {
    const rate = Number(inst.rate || inst.exchangeRate || 85.50)
    let amountUsd = Number(inst.amountUsd)
    let inrAmount = Number(inst.inrAmount)
    const inputAmount = Number(inst.amount || 0)

    if (currency === 'INR') {
      if (!Number.isFinite(inrAmount) || inrAmount <= 0) {
        inrAmount = Number.isFinite(inputAmount) ? inputAmount : 0
      }
      if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
        amountUsd = rate > 1 && inrAmount > 0
          ? Math.round((inrAmount / rate) * 100) / 100
          : inrAmount
      }
    } else {
      if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
        // amount is student currency for USD/RUB — do not divide by rate
        amountUsd = Number.isFinite(inputAmount) ? inputAmount : 0
      }
      if (!Number.isFinite(inrAmount) || inrAmount <= 0) {
        inrAmount = rate > 1 ? Math.round(amountUsd * rate) : Math.round(amountUsd)
      }
    }

    const dateVal = inst.date
    const dateStr = dateVal instanceof Date
      ? dateVal.toISOString().split('T')[0]
      : String(dateVal || '')

    return {
      id: String(inst.id || `pay-${doc._id || doc.id}-${idx}`),
      installmentNo: Number(inst.installmentNo || inst.installmentNumber || idx + 1),
      installmentNumber: Number(inst.installmentNo || inst.installmentNumber || idx + 1),
      date: dateStr,
      rate,
      exchangeRate: rate,
      amount: currency === 'INR' ? inrAmount : amountUsd,
      inrAmount,
      amountUsd,
      mode: String(inst.mode || 'Online'),
      retainBy: String(inst.retainBy || ''),
      status: (inst.status as 'success' | 'pending' | 'failed') || 'success',
      receiptUrl: String(inst.receiptUrl || ''),
    }
  })
}

function deriveFeeTotals(doc: Record<string, unknown>, yearFees: Array<Record<string, unknown>>, paymentHistory: ReturnType<typeof mapInstallments>) {
  const hostelFee = Number(doc.hostelFee || 0)
  const messCharges = Number(doc.messCharges || 0)
  let academicFee = Number(doc.academicFee || 0)

  let fixed = normalizeFixed(doc.totalFee)
  if (!fixed && yearFees.length > 0) {
    const latest = yearFees[yearFees.length - 1]
    fixed = normalizeFixed(latest.combinedFixed || latest.tuitionFixed || 0)
  }
  if (!fixed && (academicFee || hostelFee || messCharges)) {
    fixed = normalizeFixed(academicFee + hostelFee + messCharges)
  }
  if (!academicFee && fixed) {
    academicFee = Math.max(0, fixed - hostelFee - messCharges)
  }

  const successfulInstallments = paymentHistory.filter((p) => p.status === 'success' || !p.status)
  const currency = normalizeCurrency(doc.currency)
  const paidFromInstallments = successfulInstallments.reduce((sum, p) => {
    if (currency === 'INR') return sum + (p.inrAmount || p.amount || 0)
    return sum + (p.amountUsd || p.amount || 0)
  }, 0)
  const storedPaidFee = normalizeReceived(doc.paidFee)

  // Installment ledger drives Received when present (keeps Pending in sync after fee updates)
  const received = successfulInstallments.length > 0
    ? normalizeReceived(paidFromInstallments)
    : storedPaidFee

  const fees = calculateFees(fixed, received)
  const paymentStatus = derivePaymentStatusFromFees(fees.fixed, fees.received, fees.pending) as PaymentStatus

  return {
    paidFee: fees.received,
    pendingFee: fees.pending,
    totalFee: fees.fixed,
    academicFee,
    paymentStatus,
  }
}

export function mapDbStudentToFrontend(doc: Record<string, any>) {
  const yearFees = (doc.yearFees || []) as Array<Record<string, unknown>>
  const paymentHistory = mapInstallments(doc)
  const feeTotals = deriveFeeTotals(doc, yearFees, paymentHistory)

  const rawSdm = String(doc.sdmId || '')
  const sdmId = rawSdm.startsWith('rus-sdm-') ? rawSdm : (rawSdm ? `rus-sdm-${rawSdm}` : '')

  const yearOfStudy = doc.yearOfStudy || doc.currentYearOfStudy || doc.enrollmentYearOfStudy
  const course = doc.course || (yearOfStudy ? formatYearLabel(yearOfStudy) : 'MBBS')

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
    university: String(doc.university || 'Mari State University'),
    universityId: String(doc.universityId || 'mari-state-university'),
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
    academicFee: feeTotals.academicFee,
    otherCharges: Number(doc.otherCharges || 0),
    scholarship: Number(doc.scholarship || 0),
    discount: Number(doc.discount || 0),
    fine: Number(doc.fine || 0),
    totalFee: feeTotals.totalFee,
    paidFee: feeTotals.paidFee,
    pendingFee: feeTotals.pendingFee,
    paymentStatus: feeTotals.paymentStatus,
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
    enrollmentYearOfStudy: Number(doc.enrollmentYearOfStudy || yearOfStudy || 1),
    currentYearOfStudy: Number(doc.currentYearOfStudy || yearOfStudy || 1),
    branchName: String(doc.branchName || doc.branch || ''),
    branch: String(doc.branch || doc.branchName || ''),
    counsellor: String(doc.counsellor || doc.agentName || ''),
    contactNumber: String(doc.contactNumber || doc.contact || doc.phone || ''),
    agentName: String(doc.agentName || doc.counsellor || ''),
    currency: normalizeCurrency(doc.currency),
    paidInUniversity: paidInUniv,
    remark: String(doc.remark || ''),
    srNo: String(doc.srNo || ''),
    yearFees,
    feeRecords: doc.feeRecords || [],
    paymentHistory,
  }
}

export function mapFrontendToDb(data: Record<string, any>) {
  const yearLabel = data.enrollmentYearOfStudy
    ? formatYearLabel(data.enrollmentYearOfStudy)
    : data.course

  return {
    sdmId: data.sdmId,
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
    mode: data.packageType,
    packageType: data.packageType,
    branch: data.branchName || data.branch,
    branchName: data.branchName || data.branch,
    counsellor: data.agentName || data.counsellor,
    agentName: data.agentName || data.counsellor,
    yearOfStudy: yearLabel,
    course: yearLabel,
    enrollmentYearOfStudy: data.enrollmentYearOfStudy,
    currentYearOfStudy: data.enrollmentYearOfStudy,
    university: data.university || 'Mari State University',
    universityId: data.universityId || 'mari-state-university',
    universityCode: 'MSU',
    status: data.status || 'Studying',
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
    guardianName: data.guardianName,
    guardianPhone: data.guardianPhone,
    guardianRelation: data.guardianRelation,
    hostelBlock: data.hostelBlock,
    hostelRoom: data.hostelRoom,
    academicFee: Number(data.academicFee) || 0,
    hostelFee: Number(data.hostelFee) || 0,
    messCharges: Number(data.messCharges) || 0,
    otherCharges: Number(data.otherCharges) || 0,
    currency: normalizeCurrency(data.currency),
    yearFees: data.yearFees || [],
    installments: data.paymentHistory || data.installments || [],
    paymentHistory: data.paymentHistory || data.installments || [],
    totalFee: normalizeFixed(data.totalFee),
    paidFee: normalizeReceived(data.paidFee),
    pendingFee: calculateFees(data.totalFee, data.paidFee).pending,
    paymentStatus: data.paymentStatus || derivePaymentStatusFromFees(
      normalizeFixed(data.totalFee),
      normalizeReceived(data.paidFee),
      calculateFees(data.totalFee, data.paidFee).pending,
    ),
    remark: data.remark || data.remarks,
  }
}
