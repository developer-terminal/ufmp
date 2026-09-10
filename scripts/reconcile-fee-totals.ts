/**
 * Read-only fee reconciliation report.
 *
 * Compares stored paidFee/pendingFee against values calculated from installments.
 * Does NOT overwrite production data unless --apply is explicitly passed.
 *
 *   npm run fee:reconcile
 *   npm run fee:reconcile -- --apply
 */
import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import mongoose from 'mongoose'
import { connectDatabase } from '../server/db.js'
import { Student } from '../server/models.js'
import {
  buildStoredFeePatch,
  computeStudentFeeTotals,
  reconcileStudentFees,
} from '../server/feeModel.js'

const REPORT_DIR = path.resolve('server/seed/backups')
const APPLY = process.argv.includes('--apply')

async function main() {
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is not set')
    process.exit(1)
  }

  await connectDatabase()
  const docs = await Student.find({})
    .select('_id sdmId name studentName currency totalFee paidFee pendingFee installments paymentHistory academicFee hostelFee messCharges yearFees')
    .lean()

  const mismatches = docs
    .map((doc) => reconcileStudentFees(doc as Record<string, unknown>))
    .filter((row) => row.paidDiff !== 0 || row.pendingDiff !== 0)

  const report = {
    generatedAt: new Date().toISOString(),
    applied: false,
    totalStudents: docs.length,
    mismatchCount: mismatches.length,
    mismatches,
  }

  let updated = 0
  if (APPLY) {
    for (const row of mismatches) {
      const doc = docs.find((d) => String(d._id) === row.studentId)
      if (!doc) continue
      const totals = computeStudentFeeTotals(doc as Record<string, unknown>)
      await Student.updateOne({ _id: row.studentId }, { $set: buildStoredFeePatch(totals) })
      updated += 1
    }
    report.applied = true
    Object.assign(report, { updated })
  }

  fs.mkdirSync(REPORT_DIR, { recursive: true })
  const reportPath = path.join(REPORT_DIR, 'fee-reconciliation.json')
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2))

  console.log('========== FEE RECONCILIATION ==========')
  console.log(`Students:           ${docs.length}`)
  console.log(`Mismatches:         ${mismatches.length}`)
  if (APPLY) console.log(`Stored fields synced:${updated}`)
  else console.log('No records were changed. Re-run with --apply to sync stored totals from installments.')
  console.log(`Report: ${reportPath}`)
  console.log('========================================')

  await mongoose.disconnect()
}

main().catch((err) => {
  console.error('[fee-reconcile] error:', err instanceof Error ? err.message : err)
  process.exit(1)
})
