/**
 * Dump every MongoDB collection to JSON (no URI printed).
 * Usage: npx tsx scripts/backup-database.ts
 */
import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import { connectDatabase } from '../server/db.js'
import mongoose from 'mongoose'

const OUT = path.resolve('_backup_db')

async function main() {
  if (!process.env.MONGODB_URI) {
    console.error('[backup] MONGODB_URI is not set. Add it to .env before backing up.')
    process.exit(1)
  }

  await connectDatabase()
  const db = mongoose.connection.db
  if (!db) {
    console.error('[backup] No database connection')
    process.exit(1)
  }

  fs.rmSync(OUT, { recursive: true, force: true })
  fs.mkdirSync(path.join(OUT, 'collections'), { recursive: true })

  const collections = await db.listCollections().toArray()
  const manifest: Array<{ name: string; count: number; file: string }> = []

  for (const col of collections) {
    const name = col.name
    if (name.startsWith('system.')) continue
    const docs = await db.collection(name).find({}).toArray()
    const file = `collections/${name}.json`
    fs.writeFileSync(path.join(OUT, file), JSON.stringify(docs, null, 2))
    manifest.push({ name, count: docs.length, file })
    console.log(`[backup] ${name}: ${docs.length} document(s)`)
  }

  fs.writeFileSync(
    path.join(OUT, 'manifest.json'),
    JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        database: db.databaseName,
        collections: manifest,
        restoreHint: 'Use scripts/restore-database.ts or mongoimport each collections/*.json',
      },
      null,
      2,
    ),
  )

  console.log(`[backup] Wrote ${manifest.length} collection(s) to ${OUT}`)
  await mongoose.disconnect()
}

main().catch((err) => {
  console.error('[backup] failed:', err instanceof Error ? err.message : err)
  process.exit(1)
})
