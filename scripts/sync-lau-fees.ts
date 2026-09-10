/**
 * Publish LAU (Lincoln American University, Guyana) fees from the multi-session sheet:
 *   2024–2026 intakes: package $45,000 · Y1 $13,000 · Y2–Y6 $8,000
 *   2021–2023 intakes: package $35,000 · Y1 $11,000 · Y2–Y6 $6,000
 *
 * Does not delete or rewrite other universities.
 * Usage: npx tsx scripts/sync-lau-fees.ts
 */
import 'dotenv/config'
import mongoose from 'mongoose'
import { connectDatabase } from '../server/db.js'
import { University, SessionBatch } from '../server/models.js'
import {
  universities,
  UNIVERSITY_FEE_SESSION,
  LAU_FEE_SESSIONS,
} from '../src/data/universities.ts'

function sessionStartYear(session: string): number {
  const match = String(session || '').match(/^(\d{4})/)
  return match ? Number(match[1]) : Number.NaN
}

const source = universities.find((row) => row.code === 'LAU')
if (!source) {
  console.error('LAU is missing from src/data/universities.ts')
  process.exit(1)
}

await connectDatabase()

const catalogSessions = LAU_FEE_SESSIONS.map((row) => row.session)
for (const session of catalogSessions) {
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

const existingDoc = await University.findOne({ code: 'LAU' }).lean()
const existingBySession = new Map(
  (existingDoc?.feeCatalogs || []).map((row) => [String(row.session), row]),
)
const sourceBySession = new Map((source.feeCatalogs || []).map((row) => [row.session, row]))

const sessions = [...new Set([
  ...catalogSessions,
  UNIVERSITY_FEE_SESSION,
  ...existingBySession.keys(),
])].sort((a, b) => a.localeCompare(b))

const currentTemplate = sourceBySession.get(UNIVERSITY_FEE_SESSION)
if (!currentTemplate) {
  console.error('LAU 2026 fee catalog is missing')
  process.exit(1)
}

const previousByStart = new Map(
  LAU_FEE_SESSIONS
    .filter((row) => row.session !== UNIVERSITY_FEE_SESSION)
    .map((row) => [sessionStartYear(row.session), sourceBySession.get(row.session)]),
)

const feeCatalogs = sessions.map((session) => {
  const fromSource = sourceBySession.get(session)
  if (fromSource) return fromSource

  const start = sessionStartYear(session)
  if (start < 2026) {
    const template = previousByStart.get(start) || sourceBySession.get('2023-2029') || currentTemplate
    return {
      ...template,
      session,
      currencyNote: String(template.currencyNote || 'Tuition and fees strictly in USD').replace(
        /Session \d{4}-\d{4}/,
        `Session ${session}`,
      ),
    }
  }

  const fromDb = existingBySession.get(session)
  if (fromDb) return fromDb

  return {
    ...currentTemplate,
    session,
    currencyNote: String(currentTemplate.currencyNote || 'Tuition and fees strictly in USD').replace(
      /Session \d{4}-\d{4}/,
      `Session ${session}`,
    ),
  }
})

const updated = await University.findOneAndUpdate(
  { code: 'LAU' },
  {
    $set: {
      code: 'LAU',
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
      location: source.location,
    },
  },
  { returnDocument: 'after', upsert: true },
)

if (!updated) {
  console.error('LAU university document was not found / created')
  await mongoose.disconnect()
  process.exit(1)
}

console.log(`Updated ${updated.code} ${updated.name}`)
for (const catalog of updated.feeCatalogs || []) {
  const y1 = catalog.years?.[0]?.tuitionFee ?? catalog.years?.[0]?.totalFee?.usd
  const y2 = catalog.years?.[1]?.tuitionFee ?? catalog.years?.[1]?.totalFee?.usd
  console.log(
    `  ${catalog.session}: Y1 $${y1} · Y2–Y6 $${y2} · package $${catalog.grandTotal?.usd ?? 'N/A'} · ${catalog.years?.length || 0} years`,
  )
}

await mongoose.disconnect()
