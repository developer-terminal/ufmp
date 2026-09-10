/**
 * Reconcile stored fee fields for all students via calculateStudentFee.
 * Optionally rebuilds yearFees payment allocation when year ledgers exist.
 *
 * Usage: npx tsx scripts/reconcile-year-fees.ts
 */
import 'dotenv/config'
import mongoose from 'mongoose'
import { allocatePaymentToYearFees } from '../server/feeModel.ts'
import {
  buildStudentFeeStoragePatch,
  calculateStudentFee,
} from '../server/feeCalculationService.ts'

const uri = process.env.MONGODB_URI
if (!uri) {
  console.error('MONGODB_URI is required')
  process.exit(1)
}

const studentSchema = new mongoose.Schema({}, { strict: false })
const universitySchema = new mongoose.Schema({}, { strict: false })
const Student = mongoose.models.Student || mongoose.model('Student', studentSchema)
const University = mongoose.models.University || mongoose.model('University', universitySchema)

async function main() {
  await mongoose.connect(uri)
  console.log('Connected')

  const universities = await University.find({}).lean()
  const uniByName = new Map<string, Record<string, unknown>>()
  for (const uni of universities) {
    const name = String((uni as Record<string, unknown>).name || '').trim()
    if (name) uniByName.set(name.toLowerCase(), uni as Record<string, unknown>)
  }

  const cursor = Student.find({}).cursor()
  let updated = 0
  let scanned = 0

  for await (const doc of cursor) {
    scanned += 1
    const raw = doc.toObject() as Record<string, unknown>
    const uniName = String(raw.university || '').trim().toLowerCase()
    const university = uniName ? uniByName.get(uniName) ?? null : null

    const yearFeesRaw = Array.isArray(raw.yearFees) ? raw.yearFees : []
    const yearFees = yearFeesRaw.length > 0
      ? allocatePaymentToYearFees(
          yearFeesRaw as Array<Record<string, unknown>>,
          raw.paidFee,
        )
      : yearFeesRaw

    const draft = yearFees.length > 0 ? { ...raw, yearFees } : raw
    const snapshot = calculateStudentFee(draft, { university })
    const patch = buildStudentFeeStoragePatch(snapshot)

    await Student.updateOne(
      { _id: doc._id },
      {
        $set: {
          ...patch,
          ...(yearFees.length > 0 ? { yearFees } : {}),
        },
      },
    )
    updated += 1
  }

  console.log(`Reconciled fee fields for ${updated} / ${scanned} students`)
  await mongoose.disconnect()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
