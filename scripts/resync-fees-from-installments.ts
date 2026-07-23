/**
 * Recalculate paidFee/pendingFee from installment ledger for all students.
 * Usage: npx tsx scripts/resync-fees-from-installments.ts --confirm
 */
import 'dotenv/config'
import { connectDatabase } from '../server/db.js'
import { Student } from '../server/models.js'
import { calculateFees, normalizeCurrency, normalizeFixed, normalizeReceived } from '../server/feeCalc.js'

const CONFIRM = process.argv.includes('--confirm')

function paidFromInstallments(doc: Record<string, any>) {
  const currency = normalizeCurrency(doc.currency)
  const hist = (doc.installments || doc.paymentHistory || []) as Array<Record<string, any>>
  return hist
    .filter((p) => !p.status || p.status === 'success')
    .reduce((sum, p) => {
      if (currency === 'INR') return sum + Number(p.inrAmount || p.amount || 0)
      return sum + Number(p.amountUsd || p.amount || 0)
    }, 0)
}

async function main() {
  await connectDatabase()
  const docs = await Student.find({}).lean()
  let updated = 0
  for (const doc of docs) {
    const hist = (doc.installments || doc.paymentHistory || []) as unknown[]
    if (!hist.length) continue
    const fixed = normalizeFixed(doc.totalFee)
    const received = normalizeReceived(paidFromInstallments(doc))
    const fees = calculateFees(fixed, received)
    const currentPaid = normalizeReceived(doc.paidFee)
    const currentPending = Number(doc.pendingFee)
    if (currentPaid === fees.received && currentPending === fees.pending) continue

    console.log(
      `${doc.name} (${doc.sdmId}): paid ${currentPaid}→${fees.received} pending ${currentPending}→${fees.pending}`,
    )
    if (CONFIRM) {
      await Student.findByIdAndUpdate(doc._id, {
        $set: {
          paidFee: fees.received,
          pendingFee: fees.pending,
          paymentStatus: fees.pending <= 0 && fees.received > 0 ? 'paid' : fees.received > 0 ? 'partial' : 'pending',
        },
      })
    }
    updated += 1
  }
  console.log(`${CONFIRM ? 'Updated' : 'Would update'} ${updated} students`)
  if (!CONFIRM) console.log('Re-run with --confirm to apply.')
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
