/**
 * Read-only diagnosis for a fee-update 500. Does not persist student changes.
 * Usage: npx tsx scripts/diagnose-fee-update.ts 12451
 */
import 'dotenv/config'
import mongoose from 'mongoose'
import { connectDatabase } from '../server/db.js'
import { Payment, Student } from '../server/models.js'
import { FeeUpdateLog } from '../server/feeUpdate.js'
import { sdmLookupFilter } from '../server/sdmId.js'

async function main() {
  const raw = String(process.argv[2] || '12451').trim()
  await connectDatabase()

  const topology = mongoose.connection.db
    ? ((mongoose.connection as any).client?.options?.hosts || mongoose.connection.host)
    : 'unknown'
  const replica = (mongoose.connection as any).client?.topology?.description?.type

  console.log('[diag] db', {
    name: mongoose.connection.name,
    host: mongoose.connection.host,
    readyState: mongoose.connection.readyState,
    replica,
    topology,
  })

  const student = await Student.findOne({
    $or: [
      sdmLookupFilter(raw),
      { sdmId: raw },
      { sdmId: `rus-sdm-${raw}` },
    ],
  }).lean()

  if (!student) {
    console.log('[diag] student not found for', raw)
    await mongoose.disconnect()
    return
  }

  const installments = (student.installments || student.paymentHistory || []) as Array<Record<string, unknown>>
  console.log('[diag] student', {
    _id: String(student._id),
    sdmId: student.sdmId,
    name: student.name || student.studentName,
    universityCode: student.universityCode,
    currency: student.currency,
    status: student.status,
    paymentStatus: student.paymentStatus,
    totalFee: student.totalFee,
    paidFee: student.paidFee,
    pendingFee: student.pendingFee,
    academicFee: student.academicFee,
    hostelFee: student.hostelFee,
    messCharges: student.messCharges,
    installmentCount: installments.length,
    yearFeeCount: Array.isArray(student.yearFees) ? student.yearFees.length : 0,
    lastPaymentDate: student.lastPaymentDate,
  })
  console.log('[diag] installments', installments.map((row) => ({
    no: row.installmentNo || row.installmentNumber,
    amount: row.amount,
    amountUsd: row.amountUsd,
    inrAmount: row.inrAmount,
    rate: row.rate || row.exchangeRate,
    mode: row.mode,
    status: row.status,
    date: row.date,
  })))

  const session = await mongoose.startSession()
  try {
    await session.withTransaction(async () => {
      const count = await Student.countDocuments({ _id: student._id }).session(session)
      if (count !== 1) throw new Error(`transaction count mismatch: ${count}`)
    })
    console.log('[diag] transaction probe: OK (replica-set transactions work)')
  } catch (err: any) {
    console.log('[diag] transaction probe FAILED', {
      name: err?.name,
      code: err?.code,
      codeName: err?.codeName,
      message: err?.message,
    })
  } finally {
    await session.endSession()
  }

  const [logs, payments] = await Promise.all([
    FeeUpdateLog.countDocuments({ studentId: student._id }),
    Payment.countDocuments({ studentId: student._id }),
  ])
  console.log('[diag] related', { feeUpdateLogs: logs, payments })

  const latestLog = await FeeUpdateLog.findOne({ studentId: student._id }).sort({ createdAt: -1 }).lean()
  const latestPay = await Payment.findOne({ studentId: student._id }).sort({ createdAt: -1 }).lean()
  console.log('[diag] latest log', latestLog ? {
    createdAt: (latestLog as any).createdAt,
    clientRequestId: (latestLog as any).clientRequestId,
    newValues: (latestLog as any).newValues,
    delta: (latestLog as any).delta,
  } : null)
  console.log('[diag] latest payment', latestPay ? {
    receiptNo: latestPay.receiptNo,
    amountUsd: latestPay.amountUsd,
    amountInr: latestPay.amountInr,
    mode: latestPay.mode,
    status: latestPay.status,
    collectedBy: latestPay.collectedBy,
  } : null)
  console.log('[diag] raw installment keys', installments.map((row) => Object.keys(row)))
  console.log('[diag] raw installments', JSON.stringify(installments, null, 2))

  const db = mongoose.connection.db
  if (db) {
    for (const name of ['students', 'payments', 'feeupdatelogs']) {
      const coll = db.collection(name)
      const infos = await coll.listSearchIndexes().toArray().catch(() => [])
      const indexes = await coll.indexes().catch((err: Error) => ({ error: err.message }))
      const validator = await db.command({ listCollections: 1, filter: { name } }).catch((err: Error) => ({ error: err.message }))
      const options = Array.isArray((validator as any)?.cursor?.firstBatch)
        ? (validator as any).cursor.firstBatch[0]?.options
        : null
      console.log(`[diag] collection ${name}`, {
        indexes,
        validator: options?.validator || null,
        validationLevel: options?.validationLevel || null,
      })
      void infos
    }
  }

  await mongoose.disconnect()
}

main().catch(async (err) => {
  console.error('[diag] failed', err instanceof Error ? err.message : err)
  await mongoose.disconnect().catch(() => undefined)
  process.exit(1)
})
