/**
 * Seeds a showcase student User account linked to one real student with pending fees.
 * Usage: npx tsx scripts/seed-showcase-student.ts
 */
import 'dotenv/config'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { Student, User } from '../server/models.js'

const SHOWCASE_EMAIL = process.env.SHOWCASE_EMAIL || 'showcase.student@ufm.com'
const SHOWCASE_PASSWORD = process.env.SHOWCASE_PASSWORD

async function main() {
  if (!SHOWCASE_PASSWORD || SHOWCASE_PASSWORD.length < 12) {
    throw new Error('Set SHOWCASE_PASSWORD (min 12 characters). Do not use a documented default.')
  }
  const uri = process.env.MONGODB_URI
  if (!uri) throw new Error('MONGODB_URI is not set')

  await mongoose.connect(uri)

  const student = await Student.findOne({
    $and: [
      {
        $or: [
          { universityCode: 'MSU' },
          { 'yearFees.0': { $exists: true } },
        ],
      },
      {
        $or: [
          { pendingFee: { $gt: 0 } },
          { totalFee: { $gt: 0 } },
        ],
      },
    ],
  })
    .sort({ pendingFee: -1, updatedAt: -1 })
    .select('_id name studentName sdmId email phone contact pendingFee totalFee paidFee session currentYearOfStudy course yearFees')

  if (!student) {
    console.error('No suitable student found to showcase.')
    process.exit(1)
  }

  const name = String(student.name || (student as any).studentName || 'Showcase Student')
  const sdmId = String(student.sdmId || '')
  const passwordHash = await bcrypt.hash(SHOWCASE_PASSWORD, 12)

  await User.findOneAndUpdate(
    { email: SHOWCASE_EMAIL },
    {
      $set: {
        name,
        email: SHOWCASE_EMAIL,
        passwordHash,
        role: 'student',
        studentId: student._id,
        status: 'active',
      },
    },
    { upsert: true, new: true },
  )

  // Also ensure a user linked by studentId exists for SDM+phone login path
  const phone = String(student.phone || (student as any).contact || '').trim()
  if (phone) {
    await User.findOneAndUpdate(
      { studentId: student._id, role: 'student' },
      {
        $setOnInsert: {
          name,
          email: String(student.email || `${sdmId.replace(/^rus-sdm-/i, '')}@ruseducation.in`),
          passwordHash: await bcrypt.hash(phone.replace(/\s+/g, ''), 12),
          role: 'student',
          studentId: student._id,
          status: 'active',
        },
      },
      { upsert: true },
    )
  }

  const yearRows = Array.isArray(student.yearFees) ? student.yearFees.length : 0

  console.log('')
  console.log('Showcase student account ready')
  console.log('--------------------------------')
  console.log(`Student : ${name}`)
  console.log(`SDM ID  : ${sdmId}`)
  console.log(`Year    : ${student.course || student.currentYearOfStudy || '—'}`)
  console.log(`Session : ${student.session || '—'}`)
  console.log(`Fixed   : ${student.totalFee ?? 0}`)
  console.log(`Paid    : ${student.paidFee ?? 0}`)
  console.log(`Pending : ${student.pendingFee ?? 0}`)
  console.log(`Year fee rows: ${yearRows}`)
  console.log('')
  console.log('Login (email):')
  console.log(`  ${SHOWCASE_EMAIL}`)
  console.log('  (password taken from SHOWCASE_PASSWORD; not printed)')
  if (sdmId.toLowerCase().startsWith('rus-sdm-') && phone) {
    console.log('')
    console.log('Login (SDM + phone):')
    console.log(`  ${sdmId}`)
    console.log(`  ${phone}`)
  }
  console.log('')

  await mongoose.disconnect()
}

main().catch(async (err) => {
  console.error(err)
  try { await mongoose.disconnect() } catch { /* ignore */ }
  process.exit(1)
})
