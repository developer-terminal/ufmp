/**
 * Publish TSMU (Tver State Medical University) session-wise fees:
 *   2026-2032 stays $12,521 Y1 / $8,992 Y2–6 · package not applicable
 *   2024-2030: package N/A · Y1 $5,040 · Y2 ₽395,750 · Y3 ₽380,380 · Y4–6 not decided
 *   2025-2031: package ₽560,000 · Y1 ₽447,200 · Y2–6 not decided
 *
 * Does not delete or rewrite other universities.
 * Usage: npx tsx scripts/sync-tsmu-fees.ts
 */
import 'dotenv/config'
import mongoose from 'mongoose'
import { connectDatabase } from '../server/db.js'
import { University, SessionBatch } from '../server/models.js'
import {
  universities,
  UNIVERSITY_FEE_SESSION,
  TSMU_PREVIOUS_SESSIONS,
} from '../src/data/universities.ts'

function sessionStartYear(session: string): number {
  const match = String(session || '').match(/^(\d{4})/)
  return match ? Number(match[1]) : Number.NaN
}

function yearSummary(row: Record<string, unknown> | undefined): string {
  if (!row) return '—'
  const total = row.totalFee as { usd?: number; rub?: number } | undefined
  if (total?.usd) return `$${total.usd}`
  if (total?.rub) return `₽${total.rub}`
  const tuition = row.tuitionFee
  if (typeof tuition === 'number' && tuition > 0) return `$${tuition}`
  if (tuition && typeof tuition === 'object' && Number((tuition as { rub?: number }).rub) > 0) {
    return `₽${(tuition as { rub?: number }).rub}`
  }
  return 'Not Decided yet'
}

const source = universities.find((row) => row.code === 'TSMU')
if (!source) {
  console.error('TSMU is missing from src/data/universities.ts')
  process.exit(1)
}

await connectDatabase()

const previousSessions = TSMU_PREVIOUS_SESSIONS.map((row) => row.session)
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

const existingDoc = await University.findOne({ $or: [{ code: 'TSMU' }, { code: 'TVSMU' }] }).lean()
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
  console.error('TSMU 2026 fee catalog is missing')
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
  { $or: [{ code: 'TSMU' }, { code: 'TVSMU' }] },
  {
    $set: {
      code: 'TSMU',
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
  console.error('TSMU / TVSMU university document was not found')
  await mongoose.disconnect()
  process.exit(1)
}

console.log(`Updated ${updated.code} ${updated.name}`)
for (const catalog of updated.feeCatalogs || []) {
  const pkg = catalog.grandTotal?.rub
    ? `₽${catalog.grandTotal.rub}`
    : catalog.grandTotal?.usd
      ? `$${catalog.grandTotal.usd}`
      : 'N/A'
  const years = (catalog.years || []).map((row: Record<string, unknown>) => `Y${row.year} ${yearSummary(row)}`).join(' · ')
  console.log(`  ${catalog.session}: package ${pkg} · ${years}`)
}

await mongoose.disconnect()
