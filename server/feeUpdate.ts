import mongoose from 'mongoose'
import { mapDbStudentToFrontend } from './studentMapper.js'
import { sdmLookupFilter } from './sdmId.js'
import { normalizeCurrency } from './feeCalc.js'
import {
  buildStoredFeePatch,
  computeStudentFeeTotals,
  feeMutationFingerprint,
  normalizeInstallments,
  syncYearFeesFromTotals,
  validateInstallmentRows,
  validateFeeAmounts,
  type NormalizedInstallment,
} from './feeModel.js'
import {
  calculateStudentFee,
  buildStudentFeeStoragePatch,
} from './feeCalculationService.js'
import { addOnDue, composeTotalDue, resolveComponentReceived } from './feeAddOns.js'

export interface FeeUpdatePayload {
  sdmId?: string
  academicFee?: number
  hostelFee?: number
  messCharges?: number
  messOptedIn?: boolean
  otac?: number
  otacOptedIn?: boolean
  totalFee?: number
  paidFee?: number
  currency?: string
  paymentStatus?: string
  remark?: string
  exchangeRate?: number
  paymentHistory?: Array<Record<string, unknown>>
  installments?: Array<Record<string, unknown>>
  clientRequestId?: string
}

export interface AdminActor {
  id: string
  role: string
  name?: string
  email?: string
  /** When true, admin may override Total Due / Received / Currency / Payment Status. Super-admin always can. */
  allowTotalsOverride?: boolean
}

const feeUpdateLogSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
  studentName: String,
  sdmId: String,
  adminId: mongoose.Schema.Types.ObjectId,
  adminEmail: String,
  adminName: String,
  clientRequestId: { type: String, index: true },
  mutationFingerprint: String,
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
    status: String,
  }],
}, { timestamps: true })

feeUpdateLogSchema.index(
  { studentId: 1, clientRequestId: 1 },
  {
    unique: true,
    partialFilterExpression: { clientRequestId: { $type: 'string', $gt: '' } },
    name: 'fee_update_idempotency',
  },
)
feeUpdateLogSchema.index(
  { studentId: 1, mutationFingerprint: 1, createdAt: -1 },
  { name: 'fee_update_fingerprint' },
)

export const FeeUpdateLog = mongoose.models.FeeUpdateLog || mongoose.model('FeeUpdateLog', feeUpdateLogSchema)

const PAYMENT_MODES = new Set(['Quick', 'Meduhub', 'Other', 'Direct-U', 'Direct-I', 'Direct-E'])
const IDEMPOTENCY_WINDOW_MS = 5 * 60 * 1000

function normalizePaymentMode(mode: unknown): string {
  const value = String(mode || 'Quick')
  return PAYMENT_MODES.has(value) ? value : 'Quick'
}

function installmentKey(inst: Record<string, unknown>) {
  return Number(inst.installmentNo || inst.installmentNumber || 0)
}

function diffInstallments(
  before: Array<Record<string, unknown>>,
  after: NormalizedInstallment[],
) {
  const beforeMap = new Map(before.map((inst) => [installmentKey(inst), inst]))
  const afterMap = new Map(after.map((inst) => [inst.installmentNo, inst]))
  const changes: Array<{ installmentNo: number; action: 'added' | 'updated' | 'removed'; amountUsd: number; status: string }> = []

  for (const [no, inst] of afterMap) {
    const prev = beforeMap.get(no)
    if (!prev) {
      changes.push({ installmentNo: no, action: 'added', amountUsd: inst.amountUsd, status: inst.status })
    } else if (JSON.stringify(prev) !== JSON.stringify(inst)) {
      changes.push({ installmentNo: no, action: 'updated', amountUsd: inst.amountUsd, status: inst.status })
    }
  }
  for (const [no] of beforeMap) {
    if (!afterMap.has(no)) {
      changes.push({ installmentNo: no, action: 'removed', amountUsd: 0, status: 'removed' })
    }
  }
  return changes
}

function serializeMongoError(err: any) {
  const writeErrors = err?.writeErrors || err?.errorResponse?.writeErrors
  return {
    name: err?.name,
    code: err?.code,
    codeName: err?.codeName,
    message: err?.message,
    errmsg: err?.errmsg,
    writeErrors: Array.isArray(writeErrors)
      ? writeErrors.map((item: any) => item?.errmsg || item?.err?.errmsg || item?.message)
      : undefined,
  }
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
  scopeFilter?: Record<string, unknown>,
) {
  const tryFind = async (listFilter: Record<string, unknown> = {}) => {
    let doc = null
    const isObjectId = mongoose.Types.ObjectId.isValid(id) && /^[a-f0-9]{24}$/i.test(id)

    if (isObjectId) {
      doc = await Student.findOne(andFilters(listFilter, { _id: id })).lean()
      if (doc) return doc
      if (Object.keys(listFilter).length > 0) {
        const orphan = await Student.findById(id).select('sdmId').lean()
        if (orphan?.sdmId) {
          const sdmFilter = sdmLookupFilter(String(orphan.sdmId))
          if (sdmFilter) {
            doc = await Student.findOne(andFilters(listFilter, sdmFilter)).lean()
            if (doc) return doc
          }
        }
      }
    }

    const sdmFilter = sdmLookupFilter(id)
    if (sdmFilter) {
      doc = await Student.findOne(andFilters(listFilter, sdmFilter)).lean()
    }
    return doc
  }

  if (scopeFilter === undefined) {
    return tryFind({})
  }
  return tryFind(scopeFilter || {})
}

export async function updateStudentDocument(
  Student: mongoose.Model<any>,
  id: string,
  payload: Record<string, unknown>,
  studentListFilter?: Record<string, unknown>,
) {
  const existing = await findStudentDocument(Student, id, studentListFilter)
  if (!existing) return null
  return Student.findByIdAndUpdate(existing._id, { $set: payload }, { returnDocument: 'after', runValidators: false }).lean()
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
    console.log('[fee-update] student not found', id, body.sdmId || '')
    return {
      ok: false as const,
      status: 404,
      error: `Student not found for id "${id}"${body.sdmId ? ` / sdmId "${body.sdmId}"` : ''}. Use SDM ID (e.g. 14726) not local JSON ids.`,
    }
  }

  const allowTotalsOverride = admin.role === 'super-admin' || admin.role === 'admin' || Boolean(admin.allowTotalsOverride)
  const currency = normalizeCurrency(
    allowTotalsOverride ? (body.currency ?? existing.currency) : existing.currency,
  )
  const hostelFee = Number(body.hostelFee ?? existing.hostelFee ?? 0)
  const messOptedIn = body.messOptedIn ?? Boolean(existing.messOptedIn)
  const otacOptedIn = body.otacOptedIn ?? Boolean(existing.otacOptedIn)
  const messCharges = addOnDue(messOptedIn, body.messCharges ?? existing.messCharges)
  const otac = addOnDue(otacOptedIn, body.otac ?? existing.otac)
  const storedTuition = Number(existing.academicFee || 0) || Math.max(
    0,
    Number(existing.totalFee || 0)
      - Number(existing.messCharges || 0)
      - Number(existing.otac || 0)
      - Number(existing.hostelFee || 0),
  )
  const academicFeeInput = allowTotalsOverride && body.academicFee != null
    ? Number(body.academicFee)
    : storedTuition
  const composedDue = allowTotalsOverride
    ? ((messOptedIn || otacOptedIn)
      ? composeTotalDue({
        tuition: academicFeeInput || Number(body.totalFee ?? existing.totalFee ?? 0) - messCharges - otac,
        hostel: hostelFee,
        messDue: messCharges,
        otacDue: otac,
      })
      : undefined)
    : composeTotalDue({
      tuition: academicFeeInput,
      hostel: hostelFee,
      messDue: messCharges,
      otacDue: otac,
    })

  const beforeInstallments = (existing.installments || existing.paymentHistory || []) as Array<Record<string, unknown>>
  const rawLedger = body.paymentHistory || body.installments

  const installmentValidation = validateInstallmentRows(rawLedger)
  if (!installmentValidation.ok) {
    return { ok: false as const, status: installmentValidation.status, error: installmentValidation.error, code: installmentValidation.code }
  }

  const normalizedInstallments = normalizeInstallments(
    rawLedger,
    currency,
    {
      totalDue: composedDue ?? Number(body.totalFee ?? existing.totalFee ?? 0),
      university: String(existing.universityCode || existing.university || existing.universityId || ''),
    },
  )

  const totals = computeStudentFeeTotals(existing, {
    totalFee: composedDue ?? (allowTotalsOverride ? body.totalFee : existing.totalFee),
    paidFee: allowTotalsOverride ? body.paidFee : (rawLedger ? undefined : existing.paidFee),
    academicFee: allowTotalsOverride ? (body.academicFee ?? academicFeeInput) : academicFeeInput,
    hostelFee,
    messCharges,
    messOptedIn,
    otac,
    otacOptedIn,
    paymentHistory: normalizedInstallments as unknown as Array<Record<string, unknown>>,
  })

  const validation = validateFeeAmounts(totals, normalizedInstallments)
  if (!validation.ok) {
    return { ok: false as const, status: validation.status, error: validation.error, code: validation.code }
  }

  const academicFee = allowTotalsOverride && body.academicFee != null
    ? Number(body.academicFee)
    : (academicFeeInput || totals.academicFee)

  const paymentStatus = allowTotalsOverride
    ? (body.paymentStatus || totals.paymentStatus)
    : totals.paymentStatus
  const mutationFingerprint = feeMutationFingerprint(String(existing._id), totals, normalizedInstallments)
  const clientRequestId = String(body.clientRequestId || '').trim() || undefined

  const adminObjectId = mongoose.Types.ObjectId.isValid(admin.id) ? new mongoose.Types.ObjectId(admin.id) : undefined

  if (clientRequestId) {
    const prior = await FeeUpdateLog.findOne({
      studentId: existing._id,
      clientRequestId,
    }).sort({ createdAt: -1 }).lean()
    if (prior) {
      const student = await Student.findById(existing._id).lean()
      if (student) {
        console.log('[fee-update] idempotent replay', { studentId: String(existing._id), clientRequestId })
        return { ok: true as const, student: mapDbStudentToFrontend(student), idempotent: true as const }
      }
    }
  }

  const recentDuplicate = await FeeUpdateLog.findOne({
    studentId: existing._id,
    mutationFingerprint,
    createdAt: { $gte: new Date(Date.now() - IDEMPOTENCY_WINDOW_MS) },
  }).lean()
  if (recentDuplicate) {
    const student = await Student.findById(existing._id).lean()
    if (student) {
      console.log('[fee-update] duplicate fingerprint suppressed', { studentId: String(existing._id) })
      return { ok: true as const, student: mapDbStudentToFrontend(student), idempotent: true as const }
    }
  }

  console.log('[fee-update] validation passed', {
    studentId: String(existing._id),
    totalFee: totals.fixed,
    paidFee: totals.received,
    pendingFee: totals.pending,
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

  const yearFees = syncYearFeesFromTotals(
    (existing.yearFees || []) as Array<Record<string, unknown>>,
    { ...totals, academicFee, hostelFee, messCharges },
  )

  const feeSnapshot = calculateStudentFee(
    { ...existing, yearFees, messOptedIn, otacOptedIn, otac },
    {
      overrides: {
        totalFee: composedDue ?? (allowTotalsOverride ? body.totalFee : existing.totalFee),
        paidFee: allowTotalsOverride ? body.paidFee : (rawLedger ? undefined : existing.paidFee),
        academicFee,
        hostelFee,
        messCharges,
        messOptedIn,
        otac,
        otacOptedIn,
        installments: normalizedInstallments as unknown as Array<Record<string, unknown>>,
      },
    },
  )
  const storagePatch = buildStudentFeeStoragePatch(feeSnapshot)
  const componentSplit = resolveComponentReceived({
    installments: normalizedInstallments as unknown as Array<Record<string, unknown>>,
    totalReceived: storagePatch.paidFee,
    messDue: messCharges,
    otacDue: otac,
    currency,
  })

  const newValues = {
    totalFee: storagePatch.totalFee,
    paidFee: storagePatch.paidFee,
    pendingFee: storagePatch.pendingFee,
    academicFee,
    hostelFee,
    messCharges,
    paymentStatus: paymentStatus,
    installmentCount: normalizedInstallments.length,
  }

  const updatePayload = {
    academicFee,
    hostelFee,
    messCharges,
    messOptedIn,
    messReceived: componentSplit.mess,
    messPending: messCharges - componentSplit.mess,
    otac,
    otacOptedIn,
    otacReceived: componentSplit.otac,
    otacPending: otac - componentSplit.otac,
    tuitionReceived: componentSplit.tuition,
    tuitionPending: academicFee - componentSplit.tuition,
    otherCharges: otac,
    ...storagePatch,
    paymentStatus: paymentStatus,
    currency,
    remark: body.remark ?? existing.remark ?? '',
    installments: normalizedInstallments,
    paymentHistory: normalizedInstallments,
    yearFees,
    feeUpdatedAt: new Date(),
    lastPaymentDate: normalizedInstallments.length
      ? String(normalizedInstallments[normalizedInstallments.length - 1].date)
      : existing.lastPaymentDate,
  }

  const installmentChanges = diffInstallments(beforeInstallments, normalizedInstallments)

  const beforeNormalized = normalizeInstallments(beforeInstallments, currency, {
    totalDue: Number(existing.totalFee || totals.fixed || 0),
    university: String(existing.universityCode || existing.university || existing.universityId || ''),
  })
  const beforeByNo = new Map(beforeNormalized.map((inst) => [inst.installmentNo, inst]))
  const newPayments = normalizedInstallments
    .filter((inst) => {
      if (inst.status && inst.status !== 'success') return false
      const prev = beforeByNo.get(inst.installmentNo)
      const amountChanged = Boolean(prev && Number(prev.amountUsd) !== Number(inst.amountUsd))
      return !prev || amountChanged
    })
    .map((inst) => {
      const inr = Number(inst.inrAmount)
      return {
        studentId: existing._id,
        receiptNo: `RCP-${existing._id}-${inst.installmentNo}-${Math.round(Number(inst.amountUsd || 0) * 100)}`,
        amountUsd: Number(inst.amountUsd) || 0,
        exchangeRate: Number(inst.rate) || 0,
        amountInr: Number.isFinite(inr) && inr >= 0 ? Math.round(inr) : 0,
        mode: normalizePaymentMode(inst.mode),
        status: inst.status === 'failed' ? 'failed' : inst.status === 'pending' ? 'pending' : 'success',
        collectedBy: adminObjectId,
        description: `Installment ${inst.installmentNo} — ${existing.name || existing.studentName}`,
      }
    })
    .filter((p) => p.collectedBy)

  let updated: Record<string, unknown> | null = null

  try {
    updated = await Student.findByIdAndUpdate(
      existing._id,
      { $set: updatePayload },
      { returnDocument: 'after', runValidators: false },
    ).lean()

    if (!updated) {
      console.log('[fee-update] student update returned empty', { studentId: String(existing._id) })
      return { ok: false as const, status: 500, error: 'Failed to persist fee update' }
    }

    try {
      await FeeUpdateLog.create({
        studentId: existing._id,
        studentName: existing.name || existing.studentName,
        sdmId: existing.sdmId,
        adminId: adminObjectId,
        adminEmail: admin.email,
        adminName: admin.name,
        ...(clientRequestId ? { clientRequestId } : {}),
        mutationFingerprint,
        previousValues,
        newValues,
        delta: {
          totalFee: newValues.totalFee - previousValues.totalFee,
          paidFee: newValues.paidFee - previousValues.paidFee,
          pendingFee: newValues.pendingFee - previousValues.pendingFee,
        },
        installmentChanges,
      })
    } catch (logErr: any) {
      if (logErr?.code === 11000 && clientRequestId) {
        const student = await Student.findById(existing._id).lean()
        if (student) {
          return { ok: true as const, student: mapDbStudentToFrontend(student), idempotent: true as const }
        }
      }
      console.log('[fee-update] audit log failed', serializeMongoError(logErr))
    }

    if (newPayments.length > 0) {
      try {
        await Payment.insertMany(newPayments, { ordered: false })
      } catch (payErr: any) {
        if (payErr?.code !== 11000) {
          console.log('[fee-update] payment insert failed', serializeMongoError(payErr))
        }
      }
    }
  } catch (err: any) {
    if (err?.code === 11000 && clientRequestId) {
      const student = await Student.findById(existing._id).lean()
      if (student) {
        return { ok: true as const, student: mapDbStudentToFrontend(student), idempotent: true as const }
      }
    }
    console.log('[fee-update] DB write failed', serializeMongoError(err))
    return { ok: false as const, status: 500, error: 'Failed to persist fee update' }
  }

  console.log('[fee-update] DB write executed', {
    studentId: String((updated as any)._id),
    modifiedFields: Object.keys(updatePayload),
  })

  console.log('[fee-update] audit log written', {
    studentId: String(existing._id),
    adminId: admin.id,
    delta: {
      totalFee: newValues.totalFee - previousValues.totalFee,
      paidFee: newValues.paidFee - previousValues.paidFee,
      pendingFee: newValues.pendingFee - previousValues.pendingFee,
    },
    installmentChanges: installmentChanges.length,
  })

  const { maybeApplyAutoPassout } = await import('./passout.js')
  const afterPassout = await maybeApplyAutoPassout(Student, updated as Record<string, unknown>)
  if (afterPassout) {
    updated = afterPassout
    console.log('[fee-update] auto passout applied', { studentId: String(existing._id) })
  }

  return { ok: true as const, student: mapDbStudentToFrontend(updated) }
}
