/**
 * Safe Excel student import.
 *
 * Default mode is dry-run (reads Excel + Mongo, writes nothing).
 * --confirm does NOT delete students.
 *
 * Examples:
 *   npx tsx scripts/import-excel.ts --file "students.xlsx" --university-code=MSU --session=2024-2030 --year=1
 *   npx tsx scripts/import-excel.ts --file "students.xlsx" --university-code=MSU --session=2024-2030 --year=1 --upsert
 *   npx tsx scripts/import-excel.ts --file "students.xlsx" --university-code=MSU --insert-only
 *
 * Production workflow:
 *   1. npx tsx scripts/backup-database.ts
 *   2. dry-run the Excel file and review the report
 *   3. import with --upsert or --insert-only
 *
 * Replace (destructive) is disabled unless:
 *   IMPORT_ALLOW_DESTRUCTIVE=true
 *   --replace --university-code=CODE --confirm-delete=DELETE-STUDENTS
 */
import 'dotenv/config'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import mongoose from 'mongoose'
import { connectDatabase } from '../server/db.js'
import {
  DESTRUCTIVE_CONFIRMATION,
  importStudentsFromFile,
  type ImportMode,
  type ImportReport,
} from '../server/studentImport.js'

const REPORT_DIR = path.resolve('server/seed/backups')

type CliArgs = {
  file: string
  plan: Exclude<ImportMode, 'dry-run'>
  dryRun: boolean
  universityCode: string
  session: string
  year: string
  applyPlacement: boolean
  sheet?: string
  batchSize?: number
  actor: string
  actorEmail: string
  confirmDelete: string
  allowDestructive: boolean
}

function printHelp() {
  console.log(`Safe student Excel import

Usage:
  npx tsx scripts/import-excel.ts --file <path.xlsx> [--university-code=MSU] [--session=2024-2030] [--year=1] [mode]

Modes:
  --dry-run        Validate and report only (default). Zero database writes.
  --upsert         Insert new SDM IDs and update existing ones. Never deletes.
  --insert-only    Insert new SDM IDs only. Existing students are skipped.
  --replace        DANGEROUS. Deletes that university's students, then inserts.
                   Requires IMPORT_ALLOW_DESTRUCTIVE=true and
                   --confirm-delete=${DESTRUCTIVE_CONFIRMATION}

File:
  --file path.xlsx           Required unless IMPORT_FILE is set
  IMPORT_FILE=/path/file.xlsx

Placement (optional; overrides sheet values when set):
  --university-code=MSU      Required when the sheet has no University column
  --session=2024-2030        Admission session applied to every row
  --year=1                   Year of study 1-6 applied to every row
  --apply-placement          Force university/session/year from flags (on automatically when --session or --year is set)

Other:
  --sheet=Sheet1
  --batch-size=500
  --actor="Name"
  --actor-email=you@domain

--confirm is ignored and does not wipe students.

Production procedure:
  1. Backup:  npx tsx scripts/backup-database.ts
  2. Dry-run: npx tsx scripts/import-excel.ts --file FILE --university-code=MSU --session=2024-2030 --year=1 --dry-run
  3. Review the printed summary and import-report JSON
  4. Import:  npx tsx scripts/import-excel.ts --file FILE --university-code=MSU --session=2024-2030 --year=1 --upsert
`)
}

function argValue(argv: string[], index: number, prefix: string): { value: string; next: number } {
  const token = argv[index]
  if (token.startsWith(`${prefix}=`)) return { value: token.slice(prefix.length + 1), next: index }
  return { value: argv[index + 1] || '', next: index + 1 }
}

function parseArgs(argv: string[]): CliArgs {
  let file = process.env.IMPORT_FILE || ''
  let plan: CliArgs['plan'] = 'upsert'
  let writeRequested = false
  let dryRunFlag = false
  let universityCode = process.env.IMPORT_UNIVERSITY_CODE || ''
  let session = process.env.IMPORT_SESSION || ''
  let year = process.env.IMPORT_YEAR || ''
  let applyPlacementFlag = false
  let sheet: string | undefined
  let batchSize: number | undefined
  let actor = process.env.IMPORT_ACTOR || ''
  let actorEmail = process.env.IMPORT_ACTOR_EMAIL || ''
  let confirmDelete = ''
  const allowDestructive = process.env.IMPORT_ALLOW_DESTRUCTIVE === 'true'

  for (let i = 2; i < argv.length; i++) {
    const token = argv[i]
    if (token === '--help' || token === '-h') {
      printHelp()
      process.exit(0)
    }
    if (token === '--dry-run') {
      dryRunFlag = true
      continue
    }
    if (token === '--upsert') {
      plan = 'upsert'
      writeRequested = true
      continue
    }
    if (token === '--insert-only') {
      plan = 'insert-only'
      writeRequested = true
      continue
    }
    if (token === '--replace') {
      plan = 'replace'
      writeRequested = true
      continue
    }
    if (token === '--confirm') {
      continue
    }
    if (token === '--file' || token.startsWith('--file=') || token === '--excel' || token.startsWith('--excel=')) {
      const prefix = token.startsWith('--excel') ? '--excel' : '--file'
      const parsed = token.includes('=') ? argValue(argv, i, prefix) : argValue(argv, i, prefix)
      file = parsed.value
      i = token.includes('=') ? i : parsed.next
      continue
    }
    if (token === '--university-code' || token.startsWith('--university-code=')) {
      const parsed = argValue(argv, i, '--university-code')
      universityCode = parsed.value
      i = token.includes('=') ? i : parsed.next
      continue
    }
    if (token === '--session' || token.startsWith('--session=')) {
      const parsed = argValue(argv, i, '--session')
      session = parsed.value
      i = token.includes('=') ? i : parsed.next
      continue
    }
    if (token === '--year' || token.startsWith('--year=')) {
      const parsed = argValue(argv, i, '--year')
      year = parsed.value
      i = token.includes('=') ? i : parsed.next
      continue
    }
    if (token === '--apply-placement') {
      applyPlacementFlag = true
      continue
    }
    if (token === '--sheet' || token.startsWith('--sheet=')) {
      const parsed = argValue(argv, i, '--sheet')
      sheet = parsed.value
      i = token.includes('=') ? i : parsed.next
      continue
    }
    if (token === '--batch-size' || token.startsWith('--batch-size=')) {
      const parsed = argValue(argv, i, '--batch-size')
      batchSize = Number(parsed.value) || undefined
      i = token.includes('=') ? i : parsed.next
      continue
    }
    if (token === '--actor' || token.startsWith('--actor=')) {
      const parsed = argValue(argv, i, '--actor')
      actor = parsed.value
      i = token.includes('=') ? i : parsed.next
      continue
    }
    if (token === '--actor-email' || token.startsWith('--actor-email=')) {
      const parsed = argValue(argv, i, '--actor-email')
      actorEmail = parsed.value
      i = token.includes('=') ? i : parsed.next
      continue
    }
    if (token === '--confirm-delete' || token.startsWith('--confirm-delete=')) {
      const parsed = argValue(argv, i, '--confirm-delete')
      confirmDelete = parsed.value
      i = token.includes('=') ? i : parsed.next
      continue
    }
    if (!token.startsWith('-') && !file) {
      file = token
      continue
    }
    console.error(`Unknown argument: ${token}`)
    printHelp()
    process.exit(1)
  }

  if (!actor) {
    try {
      actor = os.userInfo().username
    } catch {
      actor = 'cli'
    }
  }

  return {
    file,
    plan,
    dryRun: dryRunFlag || !writeRequested,
    universityCode,
    session,
    year,
    applyPlacement: applyPlacementFlag || Boolean(session || year),
    sheet,
    batchSize,
    actor,
    actorEmail,
    confirmDelete,
    allowDestructive,
  }
}

function printReport(report: ImportReport, reportPath: string, placement: { session: string; year: string }) {
  console.log('\n========== IMPORT SUMMARY ==========')
  console.log(`Mode:              ${report.mode}${report.dryRun ? ' (zero writes)' : ''}`)
  console.log(`Source:            ${report.sourceFileName}`)
  console.log(`University:        ${report.universityCode || '(from rows)'}`)
  console.log(`Session:           ${placement.session || '(from rows)'}`)
  console.log(`Year:              ${placement.year || '(from rows)'}`)
  console.log(`Rows read:         ${report.rowsRead}`)
  console.log(`Inserted:          ${report.inserted}`)
  console.log(`Updated:           ${report.updated}`)
  console.log(`Unchanged:         ${report.unchanged}`)
  console.log(`Skipped:           ${report.skipped}`)
  console.log(`Invalid:           ${report.invalid}`)
  console.log(`Duplicate SDM IDs: ${report.duplicate}`)
  console.log(`Conflicts:         ${report.conflicts.length}`)
  console.log(`Failed batches:    ${report.failed}`)
  console.log(`Would delete:      ${report.wouldDelete}`)
  console.log(`Deleted:           ${report.deleted}`)
  console.log(`Need account setup:${report.accountSetupRequired}`)
  console.log(`Users created:     ${report.usersCreated}`)
  console.log(`Duration:          ${report.durationMs}ms`)
  console.log(`Report file:       ${reportPath}`)
  if (report.missingRequired.length) {
    console.log('\nMissing required fields (first 20):')
    for (const row of report.missingRequired.slice(0, 20)) {
      console.log(`  row ${row.excelRow}: ${row.reason}`)
    }
  }
  if (report.invalidRows.length) {
    console.log('\nInvalid rows (first 20):')
    for (const row of report.invalidRows.slice(0, 20)) {
      console.log(`  row ${row.excelRow}: ${row.reason}`)
    }
  }
  if (report.duplicateSdmIds.length) {
    console.log('\nConflicting/duplicate SDM IDs in file:')
    for (const d of report.duplicateSdmIds.slice(0, 20)) {
      console.log(`  ${d.sdmId} at rows ${d.excelRows.join(', ')}`)
    }
  }
  if (report.conflicts.length) {
    console.log('\nUniversity conflicts:')
    for (const row of report.conflicts.slice(0, 20)) {
      console.log(`  row ${row.excelRow}: ${row.reason}`)
    }
  }
  if (report.wouldChange.length) {
    console.log('\nStudents that would change (first 20):')
    for (const row of report.wouldChange.slice(0, 20)) {
      console.log(`  ${row.action} ${row.sdmId} ${row.name}${row.reason ? ` (${row.reason})` : ''}`)
    }
  }
  if (report.errors.length) {
    console.log('\nBatch errors:')
    for (const err of report.errors.slice(0, 20)) console.log(`  ${err}`)
  }
  console.log('====================================\n')
}

async function main() {
  const args = parseArgs(process.argv)
  if (!args.file) {
    console.error('Excel file is required. Use --file path.xlsx or IMPORT_FILE.')
    printHelp()
    process.exit(1)
  }

  const filePath = path.resolve(args.file)
  if (!fs.existsSync(filePath)) {
    console.error(`Excel file not found: ${filePath}`)
    console.error('MongoDB was not contacted.')
    process.exit(1)
  }

  if (process.argv.includes('--confirm')) {
    console.warn('[import] --confirm is not a delete switch and is ignored. Default import never wipes students.')
  }

  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is not set. Dry-run still needs a database connection to compare existing SDM IDs.')
    process.exit(1)
  }

  await connectDatabase()

  const report = await importStudentsFromFile(filePath, {
    mode: args.plan,
    dryRun: args.dryRun,
    universityCode: args.universityCode || undefined,
    session: args.session || undefined,
    year: args.year || undefined,
    applyPlacement: args.applyPlacement,
    sheet: args.sheet,
    batchSize: args.batchSize,
    actor: args.actor,
    actorEmail: args.actorEmail,
    allowDestructive: args.allowDestructive,
    confirmDelete: args.confirmDelete,
  })

  fs.mkdirSync(REPORT_DIR, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const reportPath = path.join(REPORT_DIR, `import-report-${stamp}.json`)
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2))
  printReport(report, reportPath, { session: args.session, year: args.year })

  await mongoose.disconnect()
  process.exit(report.failed > 0 ? 1 : 0)
}

main().catch(async (err) => {
  console.error('[import] error:', err instanceof Error ? err.message : err)
  await mongoose.disconnect().catch(() => undefined)
  process.exit(1)
})
