import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import { connectDatabase } from '../server/db.js'
import { Student } from '../server/models.js'
import { mapFrontendToDb } from '../server/studentMapper.js'

const EXPECTED_COUNT = 72
const SEED_PATH = path.resolve('server/seed/mari_students.json')
const BACKUP_DIR = path.resolve('server/seed/backups')

const studentListFilter = {
  $or: [
    { universityCode: 'MSU' },
    { 'yearFees.0': { $exists: true } },
  ],
}

function normalizeSdmId(sdmId: string): string {
  const raw = String(sdmId || '').trim()
  return raw.startsWith('rus-sdm-') ? raw : `rus-sdm-${raw}`
}

async function main() {
  const confirmed = process.argv.includes('--confirm')
  if (!confirmed) {
    console.error('Refusing to run without --confirm flag.')
    console.error('Usage: npm run reset:students -- --confirm')
    process.exit(1)
  }

  if (!fs.existsSync(SEED_PATH)) {
    console.error(`Seed file not found: ${SEED_PATH}`)
    process.exit(1)
  }

  const seedRecords = JSON.parse(fs.readFileSync(SEED_PATH, 'utf-8')) as Array<Record<string, unknown>>
  if (seedRecords.length !== EXPECTED_COUNT) {
    console.warn(`Warning: seed file has ${seedRecords.length} records (expected ${EXPECTED_COUNT})`)
  }

  await connectDatabase()

  fs.mkdirSync(BACKUP_DIR, { recursive: true })
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backupPath = path.join(BACKUP_DIR, `students-backup-${timestamp}.json`)

  const existing = await Student.find(studentListFilter).lean()
  console.log(`[reset] MSU students in DB before delete: ${existing.length}`)
  fs.writeFileSync(backupPath, JSON.stringify(existing, null, 2))
  console.log(`[reset] Backup written to ${backupPath}`)

  const deleteResult = await Student.deleteMany(studentListFilter)
  console.log(`[reset] Deleted ${deleteResult.deletedCount} student record(s)`)

  const payloads = seedRecords.map((record) => {
    const mapped = mapFrontendToDb({
      ...record,
      sdmId: normalizeSdmId(String(record.sdmId || '')),
      session: record.session || '2024-2030',
      sessionId: record.sessionId || '2024-2030',
      university: record.university || 'Mari State University',
      universityId: record.universityId || 'mari-state-university',
    })
    return {
      ...mapped,
      universityCode: 'MSU',
      session: mapped.session || '2024-2030',
      sessionId: mapped.sessionId || '2024-2030',
    }
  })

  await Student.insertMany(payloads)
  const finalCount = await Student.countDocuments(studentListFilter)
  const sample = await Student.find(studentListFilter).sort({ sdmId: 1 }).limit(3).lean()

  console.log(`[reset] Inserted ${payloads.length} students from seed file`)
  console.log(`[reset] Final MSU student count: ${finalCount}`)
  if (sample.length) {
    console.log('[reset] Sample sdmIds:', sample.map((s) => s.sdmId).join(', '))
  }

  if (finalCount !== EXPECTED_COUNT) {
    console.error(`[reset] FAILED: expected ${EXPECTED_COUNT} students, got ${finalCount}`)
    process.exit(1)
  }

  console.log('[reset] SUCCESS: Atlas reset to 72 students.')
  process.exit(0)
}

main().catch((err) => {
  console.error('[reset] error:', err.message)
  process.exit(1)
})
