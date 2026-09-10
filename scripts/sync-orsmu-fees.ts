/**
 * Publish ORSMU fees:
 *   2026-2032 stays $6,500 / year ($39,000) · package $29,000
 *   2021–2025 sessions get $6,000 / year ($36,000) · package $23,000
 *   (2021 matches 2022)
 *
 * Does not delete or rewrite other universities.
 * Usage: npx tsx scripts/sync-orsmu-fees.ts
 */
import 'dotenv/config'
import mongoose from 'mongoose'
import { connectDatabase } from '../server/db.js'
import { University, SessionBatch } from '../server/models.js'
import {
  universities,
  FEE_CATALOG_SESSIONS,
  ORSMU_PREVIOUS_SESSIONS,
  UNIVERSITY_FEE_SESSION,
} from '../src/data/universities.ts'

function sessionStartYear(session: string): number {
  const match = String(session || '').match(/^(\d{4})/)
  return match ? Number(match[1]) : Number.NaN
}

const source = universities.find((row) => row.code === 'ORSMU')
if (!source) {
  console.error('ORSMU is missing from src/data/universities.ts')
  process.exit(1)
}

await connectDatabase()

for (const session of ORSMU_PREVIOUS_SESSIONS) {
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

const dbSessions = (await SessionBatch.find({}).select('name').lean())
  .map((row) => String(row.name || '').trim())
  .filter(Boolean)

const sessions = [...new Set([
  ...ORSMU_PREVIOUS_SESSIONS,
  ...FEE_CATALOG_SESSIONS,
  ...dbSessions,
])].sort((a, b) => a.localeCompare(b))
const bySession = new Map((source.feeCatalogs || []).map((row) => [row.session, row]))
const previousTemplate = source.feeCatalogs?.find((row) => row.session !== UNIVERSITY_FEE_SESSION)
const currentTemplate = source.feeCatalogs?.find((row) => row.session === UNIVERSITY_FEE_SESSION)
  || source.feeCatalogs?.[0]
if (!currentTemplate) {
  console.error('ORSMU 2026 fee catalog is missing')
  process.exit(1)
}

const feeCatalogs = sessions.map((session) => {
  const existing = bySession.get(session)
  if (existing) return existing
  const start = sessionStartYear(session)
  const template = start < 2026 && previousTemplate ? previousTemplate : currentTemplate
  return {
    ...template,
    session,
    currencyNote: String(template.currencyNote || 'Tuition in USD').replace(/Session \d{4}-\d{4}/, `Session ${session}`),
  }
})

const updated = await University.findOneAndUpdate(
  { $or: [{ code: 'ORSMU' }, { code: 'OSMU' }] },
  {
    $set: {
      code: 'ORSMU',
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
  console.error('ORSMU / OSMU university document was not found')
  await mongoose.disconnect()
  process.exit(1)
}

console.log(`Updated ${updated.code} ${updated.name}`)
for (const catalog of updated.feeCatalogs || []) {
  const y1 = catalog.years?.[0]?.tuitionFee ?? catalog.years?.[0]?.totalFee?.usd
  console.log(`  ${catalog.session}: yearly Y1 $${y1} · package $${catalog.grandTotal?.usd ?? 'N/A'}`)
}

await mongoose.disconnect()
