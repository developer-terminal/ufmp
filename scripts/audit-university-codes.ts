/**
 * Report (and optionally fill) student universityCode issues.
 *
 * Default is report-only. Never converts unknown universities.
 *
 *   npx tsx scripts/audit-university-codes.ts
 *   npx tsx scripts/audit-university-codes.ts --apply
 *
 * --apply only fills missing/empty codes when the university name or id
 * uniquely matches the catalog. Conflicting MSU stamps are reported, not changed.
 */
import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import mongoose from 'mongoose'
import { connectDatabase } from '../server/db.js'
import { Student } from '../server/models.js'
import { IMPORT_UNIVERSITIES, resolveUniversity } from '../server/importUniversities.js'
import { normalizeUniversityCode } from '../server/universityScope.js'

const REPORT_DIR = path.resolve('server/seed/backups')
const APPLY = process.argv.includes('--apply')
const KNOWN = new Set(IMPORT_UNIVERSITIES.map((row) => row.code))

type Issue = {
  id: string
  sdmId: string
  name: string
  universityCode: string
  university: string
  universityId: string
  reason: string
}

async function main() {
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is not set')
    process.exit(1)
  }

  await connectDatabase()
  const docs = await Student.find({})
    .select('_id sdmId name studentName universityCode university universityId')
    .lean()

  const missing: Issue[] = []
  const invalid: Issue[] = []
  const unexpectedMsu: Issue[] = []
  const fillable: Array<Issue & { nextCode: string }> = []

  for (const doc of docs) {
    const id = String(doc._id)
    const sdmId = String(doc.sdmId || '')
    const name = String(doc.name || doc.studentName || '')
    const universityCode = normalizeUniversityCode(doc.universityCode)
    const university = String(doc.university || '')
    const universityId = String(doc.universityId || '')
    const resolved = resolveUniversity(university || universityId)
    const issueBase = { id, sdmId, name, universityCode, university, universityId, reason: '' }

    if (!universityCode) {
      const row = { ...issueBase, reason: 'Missing universityCode' }
      missing.push(row)
      if (resolved.ok) fillable.push({ ...row, nextCode: resolved.university.code })
      continue
    }

    if (!KNOWN.has(universityCode)) {
      invalid.push({ ...issueBase, reason: `Unknown universityCode ${universityCode}` })
      continue
    }

    if (resolved.ok && resolved.university.code !== universityCode) {
      unexpectedMsu.push({
        ...issueBase,
        reason: `Code ${universityCode} does not match ${university || universityId} (${resolved.university.code})`,
      })
    }
  }

  const report = {
    generatedAt: new Date().toISOString(),
    applied: false,
    totalStudents: docs.length,
    missingUniversityCode: missing.length,
    invalidUniversityCode: invalid.length,
    conflictingUniversity: unexpectedMsu.length,
    fillableFromName: fillable.length,
    missing,
    invalid,
    unexpectedMsu,
    fillable,
  }

  if (APPLY) {
    let updated = 0
    for (const row of fillable) {
      await Student.updateOne({ _id: row.id }, { $set: { universityCode: row.nextCode } })
      updated += 1
    }
    report.applied = true
    Object.assign(report, { updated })
  }

  fs.mkdirSync(REPORT_DIR, { recursive: true })
  const reportPath = path.join(REPORT_DIR, 'university-code-audit.json')
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2))

  console.log('========== UNIVERSITY CODE AUDIT ==========')
  console.log(`Students:              ${docs.length}`)
  console.log(`Missing universityCode:${missing.length}`)
  console.log(`Invalid universityCode:${invalid.length}`)
  console.log(`Conflicting labels:    ${unexpectedMsu.length}`)
  console.log(`Safe fills available:  ${fillable.length}`)
  if (APPLY) console.log(`Filled missing codes:  ${fillable.length}`)
  else console.log('No records were converted. Re-run with --apply to fill unique name/id matches only.')
  console.log(`Report: ${reportPath}`)
  console.log('==========================================')

  await mongoose.disconnect()
}

main().catch((err) => {
  console.error('[university-audit] error:', err instanceof Error ? err.message : err)
  process.exit(1)
})
