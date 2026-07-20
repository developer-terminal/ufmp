import type { PaymentStatus } from '../src/types/index.js'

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
  return raw.map((inst, idx) => {
    const rate = Number(inst.rate || inst.exchangeRate || 0)
    const inrAmount = Number(inst.amount || inst.inrAmount || 0)
    const amountUsd = inst.amountUsd != null
      ? Number(inst.amountUsd)
      : rate > 1
        ? Math.round((inrAmount / rate) * 100) / 100
        : inrAmount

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
      amount: inrAmount,
      inrAmount,
      amountUsd,
      mode: String(inst.mode || 'Online'),
      retainBy: String(inst.retainBy || ''),
      status: (inst.status as 'success' | 'pending' | 'failed') || 'success',
    }
  })
}

function deriveFeeTotals(doc: Record<string, unknown>, yearFees: Array<Record<string, unknown>>, paymentHistory: ReturnType<typeof mapInstallments>) {
  let paidFee = Number(doc.paidFee || 0)
  let pendingFee = Number(doc.pendingFee || 0)
  let totalFee = Number(doc.totalFee || 0)
  let academicFee = Number(doc.academicFee || 0)

  if (yearFees.length > 0) {
    const latest = yearFees[yearFees.length - 1]
    const fixed = Number(latest.combinedFixed || latest.tuitionFixed || 0)
    const received = Number(latest.combinedReceived || latest.tuitionReceived || 0)
    const pending = Number(latest.combinedPending ?? latest.tuitionPending ?? 0)

    if (!academicFee) academicFee = fixed
    if (!totalFee) totalFee = fixed
    if (!paidFee) paidFee = received
    if (pendingFee === 0 && pending !== 0) pendingFee = pending
  }

  if (!paidFee && paymentHistory.length > 0) {
    paidFee = paymentHistory.reduce((sum, p) => sum + (p.amountUsd || 0), 0)
  }

  const paymentStatus = (doc.paymentStatus as PaymentStatus) || derivePaymentStatus(paidFee, pendingFee)

  return { paidFee, pendingFee, totalFee, academicFee, paymentStatus }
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
    sessionId: String(doc.sessionId || '2026-27'),
    admissionType: String(doc.admissionType || 'Fresh'),
    packageType: String(doc.packageType || doc.mode || ''),
    address: String(doc.address || ''),
    state: doc.state || '',
    city: doc.city || '',
    pinCode: doc.pinCode || '',
    adminId: String(doc.adminId || 'admin-1'),
    hostelFee: Number(doc.hostelFee || 0),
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
    currency: String(doc.currency || 'USD'),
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
    yearFees: data.yearFees || [],
    installments: data.paymentHistory || [],
    paymentHistory: data.paymentHistory || [],
    remark: data.remark || data.remarks,
  }
}
