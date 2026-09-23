/**
 * Fix Excel auto-fill session bugs (2026-2033 … 2026-2047 → 2026-2032).
 *
 * Academic Session page uses SessionBatch (usually fine).
 * Dashboard "Admission Session" dropdown lists distinct student.session values —
 * so bogus sessions appear there until student records are corrected.
 *
 * UI Import Students only fills blank fields and will NOT overwrite session
 * (hence "0 updated"). This script force-sets session/sessionId.
 *
 * Usage:
 *   npx tsx scripts/fix-bogus-sessions.ts
 *   npx tsx scripts/fix-bogus-sessions.ts --apply
 *   npx tsx scripts/fix-bogus-sessions.ts --university-code=PSU --apply
 *   npx tsx scripts/fix-bogus-sessions.ts --target=2026-2032 --apply
 */
import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import { connectDatabase } from '../server/db.js'
import { Student } from '../server/models.js'

const APPLY = process.argv.includes('--apply')
const REPORT_DIR = path.resolve('server/seed/backups')

function argValue(flag: string): string | undefined {
  const hit = process.argv.find((a) => a.startsWith(`${flag}=`))
  return hit ? hit.slice(flag.length + 1).trim() : undefined
}

/** Excel drag-fill turned 2026-2032 into 2026-2033, 2026-2034, … */
function isBogusAutofillSession(session: string, target: string): boolean {
  const s = String(session || '').trim()
  if (!s || s === target) return false
  // Same start year, wrong end year (not a normal 6-year batch label)
  const m = /^(\d{4})-(\d{4})$/.exec(s)
  if (!m) return false
  const start = Number(m[1])
  const end = Number(m[2])
  const [tStart, tEnd] = target.split('-').map(Number)
  if (start !== tStart) return false
  // Valid MBBS batch: end === start + 6
  if (end === start + 6) return false
  // Autofill typically increments end year only while keeping start
  return end !== tEnd
}

async function main() {
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is not set')
    process.exit(1)
  }

  const target = argValue('--target') || '2026-2032'
  const universityCode = (argValue('--university-code') || '').toUpperCase()

  await connectDatabase()
  fs.mkdirSync(REPORT_DIR, { recursive: true })

  const filter: Record<string, unknown> = {}
  if (universityCode) {
    filter.$or = [
      { universityCode },
      { universityCode: universityCode.toLowerCase() },
      { university: new RegExp(universityCode === 'PSU' ? 'Pskov' : universityCode, 'i') },
    ]
  }

  const docs = await Student.find(filter)
    .select('_id sdmId name session sessionId universityCode university')
    .lean()

  const bogus = docs.filter((doc) => isBogusAutofillSession(String(doc.session || ''), target))
  const bySession = new Map<string, number>()
  for (const doc of bogus) {
    const key = String(doc.session || '')
    bySession.set(key, (bySession.get(key) || 0) + 1)
  }

  console.log(`[sessions] scanned=${docs.length} bogus=${bogus.length} target=${target}${universityCode ? ` university=${universityCode}` : ''}`)
  console.log('[sessions] bogus session counts:')
  for (const [session, count] of [...bySession.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    console.log(`  ${session}: ${count}`)
  }

  const reportPath = path.join(
    REPORT_DIR,
    `bogus-sessions-${APPLY ? 'applied' : 'dry-run'}-${Date.now()}.json`,
  )
  fs.writeFileSync(reportPath, JSON.stringify({
    generatedAt: new Date().toISOString(),
    applied: APPLY,
    target,
    universityCode: universityCode || null,
    scanned: docs.length,
    bogusCount: bogus.length,
    bySession: Object.fromEntries(bySession),
    sample: bogus.slice(0, 40).map((d) => ({
      id: String(d._id),
      sdmId: d.sdmId,
      name: d.name,
      session: d.session,
      universityCode: d.universityCode,
    })),
  }, null, 2))
  console.log(`[sessions] report: ${reportPath}`)

  if (!APPLY) {
    console.log('[sessions] dry-run only. Re-run with --apply to set session + sessionId to', target)
    process.exit(0)
  }

  if (bogus.length === 0) {
    console.log('[sessions] nothing to update')
    process.exit(0)
  }

  const ids = bogus.map((d) => d._id)
  const result = await Student.updateMany(
    { _id: { $in: ids } },
    { $set: { session: target, sessionId: target } },
  )

  console.log(`[sessions] matched=${result.matchedCount} modified=${result.modifiedCount}`)
  console.log('[sessions] Refresh Admin Dashboard — bogus Admission Session options should disappear.')
  process.exit(0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
