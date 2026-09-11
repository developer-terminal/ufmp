/**
 * Relocate already-imported students whose Fixed/totalFee is still negative.
 * Matches CSV import: Fixed -X is stored as X, then pending = fixed − received.
 *
 * Usage:
 *   npx tsx scripts/relocate-negative-fixed-fees.ts
 *   npx tsx scripts/relocate-negative-fixed-fees.ts --confirm
 */
import 'dotenv/config'
import mongoose from 'mongoose'
import { connectDatabase } from '../server/db.js'
import { Student } from '../server/models.js'
import { calculateFees, derivePaymentStatusFromFees } from '../server/feeCalc.js'

const CONFIRM = process.argv.includes('--confirm')

function absIfNegative(value: unknown): number {
  const n = Number(value || 0)
  if (!Number.isFinite(n)) return 0
  return n < 0 ? Math.abs(Math.round(n)) : Math.round(n)
}

function relocateYearFees(yearFees: unknown): unknown[] | undefined {
  if (!Array.isArray(yearFees)) return undefined
  return yearFees.map((row) => {
    const rec = row && typeof row === 'object' ? { ...(row as Record<string, unknown>) } : {}
    const tuitionFixed = absIfNegative(rec.tuitionFixed)
    const combinedFixed = absIfNegative(rec.combinedFixed ?? rec.tuitionFixed)
    const tuitionReceived = Math.max(0, Number(rec.tuitionReceived || 0))
    const combinedReceived = Math.max(0, Number((rec.combinedReceived ?? rec.tuitionReceived) || 0))
    return {
      ...rec,
      tuitionFixed,
      combinedFixed,
      tuitionPending: tuitionFixed - tuitionReceived,
      combinedPending: combinedFixed - combinedReceived,
    }
  })
}

async function main() {
  await connectDatabase()
  const dbName = mongoose.connection.name

  const docs = await Student.find({
    $or: [
      { totalFee: { $lt: 0 } },
      { academicFee: { $lt: 0 } },
    ],
  })
    .select('_id sdmId name universityCode totalFee paidFee pendingFee academicFee yearFees')
    .lean()

  const preview = docs.slice(0, 8).map((doc) => {
    const nextTotal = absIfNegative(doc.totalFee)
    const nextPaid = Math.max(0, Number(doc.paidFee || 0))
    const fees = calculateFees(nextTotal, nextPaid)
    return {
      sdmId: doc.sdmId,
      universityCode: doc.universityCode,
      before: { totalFee: doc.totalFee, paidFee: doc.paidFee, pendingFee: doc.pendingFee },
      after: { totalFee: fees.fixed, paidFee: nextPaid, pendingFee: fees.pending, paymentStatus: derivePaymentStatusFromFees(fees.fixed, nextPaid, fees.pending) },
    }
  })

  console.log(`[relocate-fixed] database: ${dbName}`)
  console.log(`[relocate-fixed] students with negative Fixed/total: ${docs.length}`)
  console.log('[relocate-fixed] sample', JSON.stringify(preview, null, 2))

  if (!CONFIRM) {
    console.log('[relocate-fixed] dry run only. Re-run with --confirm to write.')
    await mongoose.disconnect()
    return
  }

  let updated = 0
  for (const doc of docs) {
    const nextTotal = absIfNegative(doc.totalFee)
    const nextAcademic = absIfNegative(doc.academicFee || doc.totalFee)
    const nextPaid = Math.max(0, Number(doc.paidFee || 0))
    const fees = calculateFees(nextTotal, nextPaid)
    const paymentStatus = derivePaymentStatusFromFees(fees.fixed, nextPaid, fees.pending)
    const yearFees = relocateYearFees(doc.yearFees)
    await Student.updateOne(
      { _id: doc._id },
      {
        $set: {
          totalFee: fees.fixed,
          academicFee: nextAcademic || fees.fixed,
          paidFee: nextPaid,
          pendingFee: fees.pending,
          paymentStatus,
          ...(yearFees ? { yearFees } : {}),
        },
      },
    )
    updated += 1
  }

  const remainingNeg = await Student.countDocuments({ $or: [{ totalFee: { $lt: 0 } }, { academicFee: { $lt: 0 } }] })
  const excess = await Student.countDocuments({
    $expr: {
      $and: [
        { $gt: ['$totalFee', 0] },
        { $gt: ['$paidFee', '$totalFee'] },
      ],
    },
  })
  const pending = await Student.countDocuments({ pendingFee: { $gt: 0 } })
  const paid = await Student.countDocuments({
    $expr: { $and: [{ $gt: ['$totalFee', 0] }, { $gte: ['$paidFee', '$totalFee'] }] },
  })

  console.log('[relocate-fixed] updated', updated)
  console.log('[relocate-fixed] remaining negative due', remainingNeg)
  console.log('[relocate-fixed] after counts', { pending, paid, excess })

  await mongoose.disconnect()
}

main().catch((err) => {
  console.error('[relocate-fixed] failed:', err instanceof Error ? err.message : err)
  process.exit(1)
})
