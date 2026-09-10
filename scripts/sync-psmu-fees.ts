/**
 * Publish PSMU (Perm State Medical University) fees:
 *   2026-2032 stays $6,500 / year ($39,000) · package $29,000
 *   2021-2027 / 2022-2028: tuition $5,500 · 1st-year mess $1,200 · package $23,000
 *   2023-2029 / 2024-2030 / 2025-2031: tuition $5,500 · 1st-year mess $1,500 · package $23,000
 *
 * Does not delete or rewrite other universities.
 * Usage: npx tsx scripts/sync-psmu-fees.ts
 */
import 'dotenv/config'
import mongoose from 'mongoose'
import { connectDatabase } from '../server/db.js'
import { University, SessionBatch } from '../server/models.js'
import {
  universities,
  UNIVERSITY_FEE_SESSION,
  PSMU_PREVIOUS_SESSIONS,
} from '../src/data/universities.ts'

function sessionStartYear(session: string): number {
  const match = String(session || '').match(/^(\d{4})/)
  return match ? Number(match[1]) : Number.NaN
}

const source = universities.find((row) => row.code === 'PSMU')
if (!source) {
  console.error('PSMU is missing from src/data/universities.ts')
  process.exit(1)
}

await connectDatabase()

const previousSessions = PSMU_PREVIOUS_SESSIONS.map((row) => row.session)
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

const dbSessions = (await SessionBatch.find({}).select('name').lean())
  .map((row) => String(row.name || '').trim())
  .filter(Boolean)

const sessions = [...new Set([...previousSessions, UNIVERSITY_FEE_SESSION, ...dbSessions])].sort((a, b) =>
  a.localeCompare(b),
)
const bySession = new Map((source.feeCatalogs || []).map((row) => [row.session, row]))
const previousByStart = new Map(
  (source.feeCatalogs || [])
    .filter((row) => row.session !== UNIVERSITY_FEE_SESSION)
    .map((row) => [sessionStartYear(row.session), row]),
)
const latestPrevious = source.feeCatalogs?.find((row) => row.session === '2025-2031')
  || source.feeCatalogs?.find((row) => row.session !== UNIVERSITY_FEE_SESSION)
const currentTemplate = source.feeCatalogs?.find((row) => row.session === UNIVERSITY_FEE_SESSION)
  || source.feeCatalogs?.[0]
if (!currentTemplate) {
  console.error('PSMU 2026 fee catalog is missing')
  process.exit(1)
}

const feeCatalogs = sessions.map((session) => {
  const existing = bySession.get(session)
  if (existing) return existing
  const start = sessionStartYear(session)
  const template =
    start < 2026
      ? previousByStart.get(start) || latestPrevious || currentTemplate
      : currentTemplate
  return {
    ...template,
    session,
    currencyNote: String(template.currencyNote || 'Tuition in USD').replace(/Session \d{4}-\d{4}/, `Session ${session}`),
  }
})

const updated = await University.findOneAndUpdate(
  { code: 'PSMU' },
  {
    $set: {
      code: 'PSMU',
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
  console.error('PSMU university document was not found')
  await mongoose.disconnect()
  process.exit(1)
}

console.log(`Updated ${updated.code} ${updated.name}`)
for (const catalog of updated.feeCatalogs || []) {
  const y1 = catalog.years?.[0]
  const tuition = y1?.tuitionFee ?? y1?.totalFee?.usd
  const mess = y1?.messFee
  console.log(
    `  ${catalog.session}: Y1 tuition $${tuition} · mess $${mess} · package $${catalog.grandTotal?.usd ?? 'N/A'}`,
  )
}

await mongoose.disconnect()
