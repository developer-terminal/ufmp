/**
 * @deprecated Use `npm run fee:reconcile` instead.
 * Recalculate paidFee/pendingFee from installment ledger for all students.
 * Usage: npx tsx scripts/resync-fees-from-installments.ts --confirm
 */
import 'dotenv/config'
import { connectDatabase } from '../server/db.js'
import { Student } from '../server/models.js'
import {
  buildStoredFeePatch,
  computeStudentFeeTotals,
  hasInstallmentLedger,
  reconcileStudentFees,
} from '../server/feeModel.js'

const CONFIRM = process.argv.includes('--confirm')

async function main() {
  await connectDatabase()
  const docs = await Student.find({}).lean()
  let updated = 0
  for (const doc of docs) {
    if (!hasInstallmentLedger(doc as Record<string, unknown>)) continue
    const row = reconcileStudentFees(doc as Record<string, unknown>)
    if (row.paidDiff === 0 && row.pendingDiff === 0) continue

    console.log(
      `${doc.name} (${doc.sdmId}): paid ${row.storedPaidFee}→${row.calculatedPaidFee} pending ${row.storedPendingFee}→${row.calculatedPendingFee}`,
    )
    if (CONFIRM) {
      const totals = computeStudentFeeTotals(doc as Record<string, unknown>)
      await Student.findByIdAndUpdate(doc._id, { $set: buildStoredFeePatch(totals) })
    }
    updated += 1
  }
  console.log(`${CONFIRM ? 'Updated' : 'Would update'} ${updated} students`)
  if (!CONFIRM) console.log('Re-run with --confirm to apply, or use: npm run fee:reconcile -- --apply')
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
