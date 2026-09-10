/**
 * Restore collections from _backup_db/collections/*.json
 * Usage: npx tsx scripts/restore-database.ts --confirm
 *
 * WARNING: upserts by _id. Does not drop extra documents created after the backup.
 */
import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import { connectDatabase } from '../server/db.js'
import mongoose from 'mongoose'

const DIR = path.resolve('_backup_db/collections')

async function main() {
  if (!process.argv.includes('--confirm')) {
    console.error('Refusing to restore without --confirm')
    console.error('Usage: npx tsx scripts/restore-database.ts --confirm')
    process.exit(1)
  }
  if (!process.env.MONGODB_URI) {
    console.error('[restore] MONGODB_URI is not set')
    process.exit(1)
  }
  if (!fs.existsSync(DIR)) {
    console.error('[restore] Missing', DIR)
    process.exit(1)
  }

  await connectDatabase()
  const db = mongoose.connection.db
  if (!db) process.exit(1)

  const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.json'))
  for (const file of files) {
    const name = file.replace(/\.json$/, '')
    const docs = JSON.parse(fs.readFileSync(path.join(DIR, file), 'utf8')) as Array<Record<string, unknown>>
    if (!Array.isArray(docs) || docs.length === 0) {
      console.log(`[restore] ${name}: skip (empty)`)
      continue
    }
    const ops = docs.map((doc) => ({
      replaceOne: {
        filter: { _id: doc._id },
        replacement: doc,
        upsert: true,
      },
    }))
    const result = await db.collection(name).bulkWrite(ops, { ordered: false })
    console.log(`[restore] ${name}: upserted=${result.upsertedCount} modified=${result.modifiedCount}`)
  }

  console.log('[restore] done')
  await mongoose.disconnect()
}

main().catch((err) => {
  console.error('[restore] failed:', err instanceof Error ? err.message : err)
  process.exit(1)
})
