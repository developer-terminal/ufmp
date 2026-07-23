import mongoose from 'mongoose'
import { mapDbStudentToFrontend } from './studentMapper.js'
import {
  calculateFees,
  derivePaymentStatusFromFees,
  normalizeCurrency,
  normalizeFixed,
  normalizeReceived,
} from './feeCalc.js'

export interface FeeUpdatePayload {
  sdmId?: string
  academicFee?: number
  hostelFee?: number
  messCharges?: number
  totalFee?: number
  paidFee?: number
  currency?: string
  paymentStatus?: string
  remark?: string
  exchangeRate?: number
  paymentHistory?: Array<Record<string, unknown>>
  installments?: Array<Record<string, unknown>>
}

export interface AdminActor {
  id: string
  role: string
  name?: string
  email?: string
}

const feeUpdateLogSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
  studentName: String,
  sdmId: String,
  adminId: mongoose.Schema.Types.ObjectId,
  adminEmail: String,
  adminName: String,
  timestamp: { type: Date, default: Date.now, index: true },
  previousValues: {
    totalFee: Number,
    paidFee: Number,
    pendingFee: Number,
    academicFee: Number,
    hostelFee: Number,
    messCharges: Number,
    paymentStatus: String,
    installmentCount: Number,
  },
  newValues: {
    totalFee: Number,
    paidFee: Number,
    pendingFee: Number,
    academicFee: Number,
    hostelFee: Number,
    messCharges: Number,
    paymentStatus: String,
    installmentCount: Number,
  },
  delta: {
    totalFee: Number,
    paidFee: Number,
    pendingFee: Number,
  },
  installmentChanges: [{
    installmentNo: Number,
    action: { type: String, enum: ['added', 'updated', 'removed'] },
    amountUsd: Number,
  }],
}, { timestamps: true })

export const FeeUpdateLog = mongoose.models.FeeUpdateLog || mongoose.model('FeeUpdateLog', feeUpdateLogSchema)

const PAYMENT_MODES = new Set(['Online', 'Cash', 'Cheque', 'UPI', 'Bank Transfer'])

function normalizePaymentMode(mode: unknown): string {
  const value = String(mode || 'Online')
  return PAYMENT_MODES.has(value) ? value : 'Online'
}

/**
 * Normalize installment rows.
 * For USD/RUB students, `amount` is in student currency (not INR) — never divide by rate.
 * For INR students, `amount` is INR.
 */
function normalizeInstallments(
  raw: Array<Record<string, unknown>> | undefined,
  currency: string = 'USD',
) {
  const cur = normalizeCurrency(currency)
  return (raw || []).map((inst, idx) => {
    const rate = Number(inst.rate || inst.exchangeRate || 85.5)
    const installmentNo = Number(inst.installmentNo || inst.installmentNumber || idx + 1)
    const inputAmount = Number(inst.amount || 0)
    let amountUsd = Number(inst.amountUsd)
    let inrAmount = Number(inst.inrAmount)

    if (cur === 'INR') {
      if (!Number.isFinite(inrAmount) || inrAmount <= 0) {
        inrAmount = Number.isFinite(inputAmount) && inputAmount > 0 ? inputAmount : 0
      }
      if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
        amountUsd = rate > 1 && inrAmount > 0
          ? Math.round((inrAmount / rate) * 100) / 100
          : inrAmount
      }
    } else {
      // USD / RUB: prefer amountUsd; else treat `amount` as student-currency (do NOT / rate)
      if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
        amountUsd = Number.isFinite(inputAmount) && inputAmount > 0 ? inputAmount : 0
      }
      if (!Number.isFinite(inrAmount) || inrAmount <= 0) {
        inrAmount = rate > 1 ? Math.round(amountUsd * rate) : Math.round(amountUsd)
      }
    }

    const dateVal = inst.date
    const dateStr = dateVal instanceof Date
      ? dateVal.toISOString().split('T')[0]
      : String(dateVal || new Date().toISOString().split('T')[0])

    const canonicalAmount = cur === 'INR' ? inrAmount : amountUsd

    return {
      id: String(inst.id || `inst-${installmentNo}-${Date.now()}`),
      installmentNo,
      installmentNumber: installmentNo,
      date: dateStr,
      rate,
      exchangeRate: rate,
      amount: canonicalAmount,
      inrAmount,
      amountUsd,
      mode: String(inst.mode || 'Online'),
      retainBy: String(inst.retainBy || ''),
      status: (inst.status as string) || 'success',
      receiptUrl: String(inst.receiptUrl || ''),
    }
  }).sort((a, b) => a.installmentNo - b.installmentNo)
}

function calcPaidFromInstallments(
  installments: ReturnType<typeof normalizeInstallments>,
  currency = 'USD',
) {
  const cur = normalizeCurrency(currency)
  return installments
    .filter((p) => p.status === 'success' || !p.status)
    .reduce((sum, p) => {
      if (cur === 'INR') return sum + (p.inrAmount || p.amount || 0)
      if (cur === 'RUB') return sum + (p.amountUsd || p.amount || 0)
      return sum + (p.amountUsd || p.amount || 0)
    }, 0)
}

function derivePaymentStatus(paidFee: number, pendingFee: number, totalFee: number) {
  if (pendingFee <= 0 && totalFee > 0) return 'paid'
  if (paidFee > 0 && pendingFee > 0) return 'partial'
  if (paidFee <= 0 && pendingFee > 0) return 'pending'
  return 'paid'
}

function syncYearFees(
  yearFees: Array<Record<string, unknown>>,
  totals: { totalFee: number; paidFee: number; pendingFee: number; academicFee: number; hostelFee: number; messCharges: number },
) {
  if (!yearFees.length) return yearFees

  const updated = yearFees.map((entry) => ({ ...entry }))
  const targetIdx = updated.length - 1
  const entry = { ...updated[targetIdx] }

  const combinedFixed = totals.totalFee > 0
    ? totals.totalFee
    : Number(entry.combinedFixed || entry.tuitionFixed || 0)
  const combinedReceived = totals.paidFee
  const combinedPending = Math.max(0, combinedFixed - combinedReceived)

  entry.combinedFixed = combinedFixed
  entry.combinedReceived = combinedReceived
  entry.combinedPending = combinedPending
  entry.tuitionFixed = totals.academicFee > 0 ? totals.academicFee : Number(entry.tuitionFixed || combinedFixed)
  entry.tuitionReceived = combinedReceived
  entry.tuitionPending = combinedPending
  if (totals.hostelFee > 0) {
    entry.hostelFixed = totals.hostelFee
    entry.hostelReceived = 0
    entry.hostelPending = totals.hostelFee
  }
  if (totals.messCharges > 0) {
    entry.messFixed = totals.messCharges
    entry.messReceived = 0
    entry.messPending = totals.messCharges
  }

  updated[targetIdx] = entry
  return updated
}

function installmentKey(inst: Record<string, unknown>) {
  return Number(inst.installmentNo || inst.installmentNumber || 0)
}

function diffInstallments(
  before: Array<Record<string, unknown>>,
  after: ReturnType<typeof normalizeInstallments>,
) {
  const beforeMap = new Map(before.map((inst) => [installmentKey(inst), inst]))
  const afterMap = new Map(after.map((inst) => [inst.installmentNo, inst]))
  const changes: Array<{ installmentNo: number; action: 'added' | 'updated' | 'removed'; amountUsd: number }> = []

  for (const [no, inst] of afterMap) {
    const prev = beforeMap.get(no)
    if (!prev) {
      changes.push({ installmentNo: no, action: 'added', amountUsd: inst.amountUsd })
    } else if (JSON.stringify(prev) !== JSON.stringify(inst)) {
      changes.push({ installmentNo: no, action: 'updated', amountUsd: inst.amountUsd })
    }
  }
  for (const [no] of beforeMap) {
    if (!afterMap.has(no)) {
      changes.push({ installmentNo: no, action: 'removed', amountUsd: 0 })
    }
  }
  return changes
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function andFilters(...parts: Array<Record<string, unknown> | null | undefined>) {
  const clauses = parts.filter((p): p is Record<string, unknown> => !!p && Object.keys(p).length > 0)
  if (clauses.length === 0) return {}
  if (clauses.length === 1) return clauses[0]
  return { $and: clauses }
}

export async function findStudentDocument(
  Student: mongoose.Model<any>,
  id: string,
  studentListFilter?: Record<string, unknown>,
) {
  const tryFind = async (listFilter: Record<string, unknown> = {}) => {
    let doc = null
    const isObjectId = mongoose.Types.ObjectId.isValid(id) && /^[a-f0-9]{24}$/i.test(id)

    if (isObjectId) {
      // Prefer exact _id within list scope; do not let a stale ObjectId fall through to a different SDM twin
      doc = await Student.findOne(andFilters(listFilter, { _id: id })).lean()
      if (doc) return doc
      if (Object.keys(listFilter).length > 0) {
        // ObjectId may point at an out-of-scope duplicate — resolve its SDM then find the in-scope twin
        const orphan = await Student.findById(id).select('sdmId').lean()
        if (orphan?.sdmId) {
          const cleanSdm = String(orphan.sdmId).replace(/^rus-sdm-/i, '')
          doc = await Student.findOne(andFilters(listFilter, {
            $or: [
              { sdmId: new RegExp(`^${escapeRegex(String(orphan.sdmId))}$`, 'i') },
              { sdmId: new RegExp(`^${escapeRegex(cleanSdm)}$`, 'i') },
              { sdmId: new RegExp(`^rus-sdm-${escapeRegex(cleanSdm)}$`, 'i') },
            ],
          })).lean()
          if (doc) return doc
        }
      }
    }

    const cleanSdm = id.replace(/^rus-sdm-/i, '')
    doc = await Student.findOne(andFilters(listFilter, {
      $or: [
        { sdmId: new RegExp(`^${escapeRegex(id)}$`, 'i') },
        { sdmId: new RegExp(`^${escapeRegex(cleanSdm)}$`, 'i') },
        { sdmId: new RegExp(`^rus-sdm-${escapeRegex(cleanSdm)}$`, 'i') },
      ],
    })).lean()
    return doc
  }

  if (studentListFilter && Object.keys(studentListFilter).length > 0) {
    const filtered = await tryFind(studentListFilter)
    if (filtered) return filtered
  }

  return tryFind({})
}

export async function updateStudentDocument(
  Student: mongoose.Model<any>,
  id: string,
  payload: Record<string, unknown>,
  studentListFilter?: Record<string, unknown>,
) {
  const existing = await findStudentDocument(Student, id, studentListFilter)
  if (!existing) return null
  return Student.findByIdAndUpdate(existing._id, { $set: payload }, { new: true, runValidators: false }).lean()
}

export async function deleteStudentDocument(
  Student: mongoose.Model<any>,
  id: string,
  studentListFilter?: Record<string, unknown>,
) {
  const existing = await findStudentDocument(Student, id, studentListFilter)
  if (!existing) return null
  return Student.findByIdAndDelete(existing._id)
}

export async function applyFeeUpdate(
  Student: mongoose.Model<any>,
  Payment: mongoose.Model<any>,
  id: string,
  body: FeeUpdatePayload,
  admin: AdminActor,
  studentListFilter?: Record<string, unknown>,
) {
  console.log('[fee-update] request received', { studentId: id, adminId: admin.id })

  let existing = await findStudentDocument(Student, id, studentListFilter)
  if (!existing && body.sdmId) {
    existing = await findStudentDocument(Student, body.sdmId, studentListFilter)
  }
  if (!existing) {
    existing = await findStudentDocument(Student, id)
  }
  if (!existing && body.sdmId) {
    existing = await findStudentDocument(Student, body.sdmId)
  }
  if (!existing) {
    console.log('[fee-update] student not found', id, body.sdmId || '')
    return {
      ok: false as const,
      status: 404,
      error: `Student not found for id "${id}"${body.sdmId ? ` / sdmId "${body.sdmId}"` : ''}. Use SDM ID (e.g. 14726) not local JSON ids.`,
    }
  }

  const hostelFee = Number(body.hostelFee ?? existing.hostelFee ?? 0)
  const messCharges = Number(body.messCharges ?? existing.messCharges ?? 0)

  // Fixed: prefer explicit totalFee, else academic+hostel+mess, else existing
  let fixed = body.totalFee != null
    ? normalizeFixed(body.totalFee)
    : normalizeFixed(
      (body.academicFee != null || body.hostelFee != null || body.messCharges != null)
        ? Number(body.academicFee ?? existing.academicFee ?? 0) + hostelFee + messCharges
        : existing.totalFee,
    )
  if (fixed <= 0) fixed = normalizeFixed(existing.totalFee)

  const currency = normalizeCurrency(body.currency ?? existing.currency)

  const beforeInstallments = (existing.installments || existing.paymentHistory || []) as Array<Record<string, unknown>>
  const normalizedInstallments = normalizeInstallments(
    body.paymentHistory || body.installments,
    currency,
  )

  // Received: when installment ledger has entries, it is the source of truth.
  // Otherwise use explicit paidFee / existing. Always >= 0.
  let received: number
  if (normalizedInstallments.length > 0) {
    received = normalizeReceived(calcPaidFromInstallments(normalizedInstallments, currency))
  } else if (body.paidFee != null) {
    received = normalizeReceived(body.paidFee)
  } else {
    received = normalizeReceived(existing.paidFee)
  }

  const fees = calculateFees(fixed, received)
  const academicFee = body.academicFee != null
    ? Number(body.academicFee)
    : Math.max(0, fees.fixed - hostelFee - messCharges)

  const paymentStatus = body.paymentStatus
    || derivePaymentStatusFromFees(fees.fixed, fees.received, fees.pending)

  console.log('[fee-update] validation passed', {
    studentId: String(existing._id),
    totalFee: fees.fixed,
    paidFee: fees.received,
    pendingFee: fees.pending,
    currency,
    installmentCount: normalizedInstallments.length,
  })

  const previousValues = {
    totalFee: Number(existing.totalFee || 0),
    paidFee: Number(existing.paidFee || 0),
    pendingFee: Number(existing.pendingFee || 0),
    academicFee: Number(existing.academicFee || 0),
    hostelFee: Number(existing.hostelFee || 0),
    messCharges: Number(existing.messCharges || 0),
    paymentStatus: String(existing.paymentStatus || 'pending'),
    installmentCount: beforeInstallments.length,
  }

  const newValues = {
    totalFee: fees.fixed,
    paidFee: fees.received,
    pendingFee: fees.pending,
    academicFee,
    hostelFee,
    messCharges,
    paymentStatus,
    installmentCount: normalizedInstallments.length,
  }

  const yearFees = syncYearFees(
    (existing.yearFees || []) as Array<Record<string, unknown>>,
    {
      totalFee: fees.fixed,
      paidFee: fees.received,
      pendingFee: fees.pending,
      academicFee,
      hostelFee,
      messCharges,
    },
  )

  const updatePayload = {
    academicFee,
    hostelFee,
    messCharges,
    totalFee: fees.fixed,
    paidFee: fees.received,
    pendingFee: fees.pending,
    paymentStatus,
    currency,
    remark: body.remark ?? existing.remark ?? '',
    installments: normalizedInstallments,
    paymentHistory: normalizedInstallments,
    yearFees,
    feeUpdatedAt: new Date(),
    lastPaymentDate: normalizedInstallments.length
      ? normalizedInstallments[normalizedInstallments.length - 1].date
      : existing.lastPaymentDate,
  }

  const adminObjectId = mongoose.Types.ObjectId.isValid(admin.id) ? new mongoose.Types.ObjectId(admin.id) : undefined
  const installmentChanges = diffInstallments(beforeInstallments, normalizedInstallments)

  const beforeKeys = new Set(beforeInstallments.map(installmentKey))
  const newPayments = normalizedInstallments
    .filter((inst) => {
      if (inst.status !== 'success' && inst.status) return false
      const isNew = !beforeKeys.has(inst.installmentNo)
      const prev = beforeInstallments.find((p) => installmentKey(p) === inst.installmentNo)
      const amountChanged = prev && Number(prev.amountUsd || prev.amount) !== inst.amountUsd
      return isNew || amountChanged
    })
    .map((inst) => ({
      studentId: existing._id,
      receiptNo: `RCP-${existing._id}-${inst.installmentNo}-${Date.now()}`,
      amountUsd: inst.amountUsd,
      exchangeRate: inst.rate,
      amountInr: inst.inrAmount,
      mode: normalizePaymentMode(inst.mode),
      status: inst.status === 'failed' ? 'failed' : inst.status === 'pending' ? 'pending' : 'success',
      collectedBy: adminObjectId,
      description: `Installment ${inst.installmentNo} — ${existing.name || existing.studentName}`,
    }))
    .filter((p) => p.collectedBy)

  const session = await mongoose.startSession()
  let updated: Record<string, unknown> | null = null

  try {
    await session.withTransaction(async () => {
      updated = await Student.findByIdAndUpdate(
        existing._id,
        { $set: updatePayload },
        { new: true, runValidators: false, session },
      ).lean()

      if (!updated) {
        throw new Error('Failed to persist fee update')
      }

      await FeeUpdateLog.create([{
        studentId: existing._id,
        studentName: existing.name || existing.studentName,
        sdmId: existing.sdmId,
        adminId: adminObjectId,
        adminEmail: admin.email,
        adminName: admin.name,
        previousValues,
        newValues,
        delta: {
          totalFee: newValues.totalFee - previousValues.totalFee,
          paidFee: newValues.paidFee - previousValues.paidFee,
          pendingFee: newValues.pendingFee - previousValues.pendingFee,
        },
        installmentChanges,
      }], { session })

      if (newPayments.length > 0) {
        await Payment.insertMany(newPayments, { session })
      }
    })
  } catch (err: any) {
    console.log('[fee-update] DB transaction failed', err.message)
    return { ok: false as const, status: 500, error: 'Failed to persist fee update' }
  } finally {
    await session.endSession()
  }

  if (!updated) {
    return { ok: false as const, status: 500, error: 'Failed to persist fee update' }
  }

  console.log('[fee-update] DB write executed', {
    studentId: String((updated as any)._id),
    modifiedFields: Object.keys(updatePayload),
  })

  console.log('[fee-update] audit log written', {
    studentId: String(existing._id),
    delta: {
      totalFee: newValues.totalFee - previousValues.totalFee,
      paidFee: newValues.paidFee - previousValues.paidFee,
    },
  })

  for (const inst of normalizedInstallments.filter((i) => newPayments.some((p) => p.description?.includes(`Installment ${i.installmentNo}`)))) {
    console.log('[fee-update] payment history record created', {
      studentId: String(existing._id),
      installmentNo: inst.installmentNo,
      amountUsd: inst.amountUsd,
    })
  }

  return { ok: true as const, student: mapDbStudentToFrontend(updated) }
}
