/**
 * Detect SDM ID duplicates and optionally rewrite unique records to canonical form.
 * Never deletes student records.
 *
 * Usage:
 *   npx tsx scripts/normalize-sdm-ids.ts
 *   npx tsx scripts/normalize-sdm-ids.ts --apply
 */
import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import { connectDatabase } from '../server/db.js'
import { Student } from '../server/models.js'
import { applyCanonicalSdmIds, auditStudentSdmIds } from '../server/sdmDuplicates.js'

const APPLY = process.argv.includes('--apply')
const REPORT_DIR = path.resolve('server/seed/backups')

async function main() {
  await connectDatabase()
  fs.mkdirSync(REPORT_DIR, { recursive: true })

  const audit = APPLY
    ? await applyCanonicalSdmIds(Student)
    : await auditStudentSdmIds(Student)

  const reportPath = path.join(REPORT_DIR, 'sdm-duplicate-report.json')
  fs.writeFileSync(reportPath, JSON.stringify({
    generatedAt: new Date().toISOString(),
    applied: APPLY,
    totalStudents: audit.totalStudents,
    missingSdmId: audit.missingSdmId,
    uniqueCanonical: audit.uniqueCanonical,
    duplicateGroupCount: audit.duplicateGroups.length,
    uniqueRewritesPending: audit.uniqueRewrites.length,
    updated: 'updated' in audit ? audit.updated : 0,
    duplicateGroups: audit.duplicateGroups,
    uniqueRewrites: audit.uniqueRewrites,
  }, null, 2))

  console.log(`[sdm] students=${audit.totalStudents} missingSdmId=${audit.missingSdmId} uniqueCanonical=${audit.uniqueCanonical}`)
  console.log(`[sdm] duplicate groups=${audit.duplicateGroups.length} (not deleted)`)
  if (APPLY) {
    console.log(`[sdm] canonicalized unique records: ${'updated' in audit ? audit.updated : 0}`)
  } else {
    console.log(`[sdm] unique records that would be rewritten: ${audit.uniqueRewrites.length}`)
    console.log('[sdm] re-run with --apply to rewrite unique SDM values (duplicates are skipped)')
  }
  console.log(`[sdm] report: ${reportPath}`)

  if (audit.duplicateGroups.length) {
    console.log('[sdm] unique index cannot be applied until duplicates are resolved manually.')
    for (const group of audit.duplicateGroups.slice(0, 20)) {
      console.log(`  ${group.canonicalSdmId} × ${group.count}: ${group.records.map((r) => r.id).join(', ')}`)
    }
  }

  process.exit(0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
