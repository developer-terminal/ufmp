import 'dotenv/config'
import { connectDatabase } from '../server/db.js'
import { Student } from '../server/models.js'

const EXPECTED_COUNT = 72

const studentListFilter = {
  $or: [
    { universityCode: 'MSU' },
    { 'yearFees.0': { $exists: true } },
  ],
}

async function main() {
  await connectDatabase()
  const count = await Student.countDocuments(studentListFilter)
  const students = await Student.find(studentListFilter).sort({ sdmId: 1 }).lean()

  console.log(`[verify] MSU student count: ${count} (expected ${EXPECTED_COUNT})`)
  console.log('[verify] sdmIds:', students.map((s) => s.sdmId).join(', '))

  if (count !== EXPECTED_COUNT) {
    console.error('[verify] FAILED: count mismatch')
    process.exit(1)
  }

  console.log('[verify] SUCCESS')
  process.exit(0)
}

main().catch((err) => {
  console.error('[verify] error:', err.message)
  process.exit(1)
})
