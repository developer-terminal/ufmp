/**
 * Publish PSU (Pskov State University) fees:
 *   2026-2032 stays $4,500 / year ($27,000) · package $20,000
 *   2023-2029 / 2024-2030: tuition $3,500 · 1st-year mess $1,500 · package $12,183 (₹12,00,000)
 *   2025-2031: tuition $4,000 · 1st-year mess $1,500 · package not applicable
 *
 * Does not delete or rewrite other universities.
 * Usage: npx tsx scripts/sync-psu-fees.ts
 */
import 'dotenv/config'
import mongoose from 'mongoose'
import { connectDatabase } from '../server/db.js'
import { University, SessionBatch } from '../server/models.js'
import {
  universities,
  UNIVERSITY_FEE_SESSION,
  PSU_PREVIOUS_SESSIONS,
} from '../src/data/universities.ts'

function sessionStartYear(session: string): number {
  const match = String(session || '').match(/^(\d{4})/)
  return match ? Number(match[1]) : Number.NaN
}

const source = universities.find((row) => row.code === 'PSU')
if (!source) {
  console.error('PSU is missing from src/data/universities.ts')
  process.exit(1)
}

await connectDatabase()

const previousSessions = PSU_PREVIOUS_SESSIONS.map((row) => row.session)
for (const session of previousSessions) {
  const startYear = sessionStartYear(session)
  const endYear = startYear + 6
  await SessionBatch.updateOne(
    { name: session },
    {
      $setOnInsert: {
        name: session,
        startYear,
        endYear,
        status: startYear <= 2023 ? 'completed' : 'active',
      },
    },
    { upsert: true },
  )
}

const existingDoc = await University.findOne({ code: 'PSU' }).lean()
const existingBySession = new Map(
  (existingDoc?.feeCatalogs || []).map((row) => [String(row.session), row]),
)
const sourceBySession = new Map((source.feeCatalogs || []).map((row) => [row.session, row]))

const sessions = [...new Set([
  ...previousSessions,
  UNIVERSITY_FEE_SESSION,
  ...existingBySession.keys(),
])].sort((a, b) => a.localeCompare(b))

const currentTemplate = sourceBySession.get(UNIVERSITY_FEE_SESSION)
if (!currentTemplate) {
  console.error('PSU 2026 fee catalog is missing')
  process.exit(1)
}

const feeCatalogs = sessions.flatMap((session) => {
  const fromSource = sourceBySession.get(session)
  if (fromSource) return [fromSource]
  const fromDb = existingBySession.get(session)
  if (fromDb && session === UNIVERSITY_FEE_SESSION) return [currentTemplate]
  if (fromDb) return [fromDb]
  return []
})

const updated = await University.findOneAndUpdate(
  { code: 'PSU' },
  {
    $set: {
      code: 'PSU',
      name: source.name,
      id: source.id,
      session: source.session,
      currencyNote: source.currencyNote,
      grandTotal: source.grandTotal,
      years: source.years,
      notes: source.notes,
      feeCatalogs,
      status: 'active',
      active: true,
    },
  },
  { returnDocument: 'after' },
)

if (!updated) {
  console.error('PSU university document was not found')
  await mongoose.disconnect()
  process.exit(1)
}

console.log(`Updated ${updated.code} ${updated.name}`)
for (const catalog of updated.feeCatalogs || []) {
  const y1 = catalog.years?.[0]
  const tuition = y1?.tuitionFee ?? y1?.totalFee?.usd
  const mess = y1?.messFee
  const pkg = catalog.grandTotal?.usd ?? 'N/A'
  console.log(`  ${catalog.session}: Y1 tuition $${tuition} · mess $${mess} · package $${pkg}`)
}

await mongoose.disconnect()
