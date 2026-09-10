/**
 * Inspect MongoDB indexes on all application collections.
 *
 * Usage:
 *   tsx scripts/inspect-indexes.ts
 *
 * Reads MONGODB_URI from .env. Read-only — does not modify any data or indexes.
 */

import 'dotenv/config'
import mongoose from 'mongoose'

const COLLECTIONS = [
  'students',
  'payments',
  'users',
  'activities',
  'clearances',
  'editrequests',
  'studentnotifications',
  'feeupdatelogs',
  'storedfiles',
  'importruns',
  'universities',
  'sessionbatches',
  'appsettings',
]

async function main() {
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI must be set in environment')
    process.exit(1)
  }

  console.log('[inspect-indexes] Connecting...')
  const conn = await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15_000 })
  const db = conn.connection.db!

  for (const collName of COLLECTIONS) {
    const coll = db.collection(collName)
    let indexes: any[]
    try {
      indexes = await coll.indexes()
    } catch {
      console.log(`\n${collName}: (does not exist yet)`)
      continue
    }

    console.log(`\n${collName} (${indexes.length} indexes):`)
    for (const idx of indexes) {
      const keys = JSON.stringify(idx.key)
      const flags = [
        idx.unique ? 'unique' : '',
        idx.sparse ? 'sparse' : '',
        idx.partialFilterExpression ? `partial: ${JSON.stringify(idx.partialFilterExpression)}` : '',
        idx.default_language ? `lang: ${idx.default_language}` : '',
      ].filter(Boolean).join(', ')
      console.log(`  ${idx.name.padEnd(40)} ${keys}${flags ? `  [${flags}]` : ''}`)
    }

    // Warn about missing critical indexes per collection
    const indexNames = new Set(indexes.map((i) => i.name))
    const keyStrings = new Set(indexes.map((i) => JSON.stringify(i.key)))

    if (collName === 'students') {
      if (!indexNames.has('student_list_sort') && !keyStrings.has('{"srNo":1,"createdAt":-1}')) {
        console.log('  ⚠ Missing: student_list_sort { srNo:1, createdAt:-1 } — list pagination slow')
      }
      if (!indexNames.has('student_text_search') && !keyStrings.has('{"_fts":"text","_ftsx":1}')) {
        console.log('  ⚠ Missing: student_text_search — text search will do full scans')
      }
      if (!indexNames.has('activity_createdAt') && !indexNames.has('student_createdAt')) {
        console.log('  ⚠ Missing: student_createdAt { createdAt:-1 } — date range filters slow')
      }
    }
    if (collName === 'activities') {
      if (!indexNames.has('activity_createdAt')) {
        console.log('  ⚠ Missing: activity_createdAt — every activity log query does a full scan')
      }
    }
  }

  console.log('\n[inspect-indexes] Done.')
  await mongoose.disconnect()
}

main().catch((err) => {
  console.error('[inspect-indexes] Error:', err.message)
  process.exit(1)
})
