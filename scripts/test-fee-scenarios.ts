/**
 * Live automation: update 3 students' Fixed/Received and assert Pending.
 *
 * Usage: npx tsx scripts/test-fee-scenarios.ts --confirm
 *
 * Student A: Fixed 5000, Received 7000 → Pending -2000
 * Student B: Fixed 500,  Received 500  → Pending 0
 * Student C: Fixed 1000, Received 500  → Pending 500
 */
import 'dotenv/config'
import { connectDatabase } from '../server/db.js'
import { Student, Payment, User } from '../server/models.js'
import { applyFeeUpdate } from '../server/feeUpdate.js'
import { calculateFees } from '../server/feeCalc.js'

const CASES = [
  { label: 'A', fixed: 5000, received: 7000, expectPending: -2000 },
  { label: 'B', fixed: 500, received: 500, expectPending: 0 },
  { label: 'C', fixed: 1000, received: 500, expectPending: 500 },
] as const

const studentListFilter = {
  $or: [
    { universityCode: 'MSU' },
    { 'yearFees.0': { $exists: true } },
  ],
}

async function main() {
  if (!process.argv.includes('--confirm')) {
    console.error('Refusing without --confirm (writes to MongoDB).')
    console.error('Usage: npx tsx scripts/test-fee-scenarios.ts --confirm')
    process.exit(1)
  }

  console.log('Unit calc preflight:')
  for (const c of CASES) {
    const f = calculateFees(c.fixed, c.received)
    const ok = f.pending === c.expectPending
    console.log(`  ${c.label}: Pending=${f.pending} expect=${c.expectPending} ${ok ? 'PASS' : 'FAIL'}`)
    if (!ok) process.exit(1)
  }

  await connectDatabase()
  const students = await Student.find(studentListFilter).sort({ sdmId: 1 }).limit(3).lean()
  if (students.length < 3) {
    console.error(`Need ≥3 students, found ${students.length}`)
    process.exit(1)
  }

  const admin = await User.findOne({ role: { $in: ['admin', 'super-admin'] } })
  if (!admin) {
    console.error('No admin user found')
    process.exit(1)
  }

  console.log('\nLive fee-update + persist checks:')
  for (let i = 0; i < 3; i++) {
    const s = students[i]
    const c = CASES[i]
    const result = await applyFeeUpdate(
      Student,
      Payment,
      String(s._id),
      {
        sdmId: String(s.sdmId || ''),
        totalFee: c.fixed,
        paidFee: c.received,
        currency: 'USD',
        academicFee: c.fixed,
        hostelFee: 0,
        messCharges: 0,
        paymentHistory: [],
        installments: [],
        remark: `automation test case ${c.label}`,
      },
      { id: String(admin._id), role: admin.role, name: admin.name, email: admin.email },
      studentListFilter,
    )

    if (!result.ok) {
      console.error(`  Case ${c.label} FAIL:`, result.error)
      process.exit(1)
    }

    const st = result.student
    const pass =
      st.totalFee === c.fixed &&
      st.paidFee === c.received &&
      st.pendingFee === c.expectPending

    console.log(
      `  Case ${c.label} ${st.name} (${st.sdmId}): Fixed=$${st.totalFee} Received=$${st.paidFee} Pending=$${st.pendingFee} ${pass ? 'PASS' : 'FAIL'}`,
    )
    if (!pass) process.exit(1)

    const fresh = await Student.findById(s._id).lean()
    if (!fresh) {
      console.error(`  Case ${c.label} persist FAIL: document missing`)
      process.exit(1)
    }
    const persistOk =
      Number(fresh.totalFee) === c.fixed &&
      Number(fresh.paidFee) === c.received &&
      Number(fresh.pendingFee) === c.expectPending
    console.log(
      `    DB persist: Fixed=$${fresh.totalFee} Received=$${fresh.paidFee} Pending=$${fresh.pendingFee} ${persistOk ? 'PASS' : 'FAIL'}`,
    )
    if (!persistOk) process.exit(1)
  }

  console.log('\nALL LIVE TESTS PASSED')
  process.exit(0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
