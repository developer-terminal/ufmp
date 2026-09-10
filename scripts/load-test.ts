/**
 * Phase 9 load test — synthetic data only.
 *
 * Usage:
 *   tsx scripts/load-test.ts [--size 10000|50000|100000] [--seed-only] [--clean]
 *
 * Connects to the database at MONGODB_URI (requires MONGODB_URI in env or .env).
 * Creates and measures queries on a SEPARATE test collection (Student__loadtest).
 * Does NOT touch any real Student data.
 *
 * Options:
 *   --size N      Number of synthetic students to insert (default 10000)
 *   --seed-only   Only seed data, do not run benchmarks
 *   --clean       Drop the test collection after running
 */

import 'dotenv/config'
import mongoose from 'mongoose'
import { performance } from 'node:perf_hooks'
import process from 'node:process'

const COLLECTION = 'students_loadtest'

// ── CLI args ──────────────────────────────────────────────────────────────────
const args = process.argv.slice(2)
const SIZE = Number(args[args.indexOf('--size') + 1] || 10_000)
const SEED_ONLY = args.includes('--seed-only')
const CLEAN = args.includes('--clean')

if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI must be set in environment')
  process.exit(1)
}

// ── Schema (mirrors Student but in isolated collection) ───────────────────────
const schema = new mongoose.Schema({
  srNo: String,
  sdmId: { type: String, index: true },
  name: String,
  email: String,
  phone: String,
  counsellor: String,
  agentName: String,
  branch: String,
  branchName: String,
  university: String,
  universityCode: String,
  session: String,
  course: String,
  yearOfStudy: String,
  currentYearOfStudy: Number,
  status: String,
  currency: String,
  pendingFee: Number,
  totalFee: Number,
  paidFee: Number,
  createdAt: Date,
})

schema.index({ universityCode: 1, session: 1 })
schema.index({ pendingFee: 1 })
schema.index({ status: 1, pendingFee: 1 })
schema.index({ currentYearOfStudy: 1 })
schema.index({ srNo: 1, createdAt: -1 })
schema.index({ createdAt: -1 })
schema.index(
  { name: 'text', sdmId: 'text', email: 'text', phone: 'text', counsellor: 'text', branch: 'text' },
  { name: 'text_search', weights: { sdmId: 20, name: 10 }, default_language: 'none' },
)

const Model = mongoose.models[COLLECTION] || mongoose.model(COLLECTION, schema, COLLECTION)

// ── Synthetic data generators ─────────────────────────────────────────────────
const UNIVERSITIES = ['MSU', 'OSMU', 'VSMU', 'KhNMU', 'ONMU']
const SESSIONS = ['2022-2028', '2023-2029', '2024-2030', '2025-2031']
const YEARS = [1, 2, 3, 4, 5, 6]
const STATUSES = ['Studying', 'Studying', 'Studying', 'Rusticated', 'Passed Out', 'Withdrawn']
const CURRENCIES = ['USD', 'USD', 'USD', 'INR', 'RUB']
const BRANCHES = ['General Medicine', 'Pediatrics', 'Surgery', 'Dentistry', 'Pharmacy']

function rand<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

function makeName(i: number) {
  const first = ['Amit', 'Priya', 'Raj', 'Sneha', 'Vikram', 'Anjali', 'Kiran', 'Deepak', 'Pooja', 'Arjun']
  const last = ['Kumar', 'Sharma', 'Singh', 'Patel', 'Gupta', 'Reddy', 'Nair', 'Mehta', 'Joshi', 'Verma']
  return `${rand(first)} ${rand(last)} ${i}`
}

function generateBatch(start: number, count: number) {
  return Array.from({ length: count }, (_, j) => {
    const i = start + j
    const uni = rand(UNIVERSITIES)
    const session = rand(SESSIONS)
    const year = rand(YEARS)
    const totalFee = 5000 + Math.floor(Math.random() * 15000)
    const paidFee = Math.floor(Math.random() * totalFee)
    const status = rand(STATUSES)
    const daysAgo = Math.floor(Math.random() * 730) // up to 2 years ago
    return {
      srNo: String(i + 1),
      sdmId: `loadtest-${i + 1}`,
      name: makeName(i),
      email: `student${i + 1}@loadtest.invalid`,
      phone: `9${String(i + 1).padStart(9, '0')}`,
      counsellor: `Counsellor ${(i % 20) + 1}`,
      agentName: `Agent ${(i % 10) + 1}`,
      branch: rand(BRANCHES),
      branchName: rand(BRANCHES),
      university: uni,
      universityCode: uni,
      session,
      course: `${year}${['st', 'nd', 'rd', 'th', 'th', 'th'][year - 1]} Year`,
      yearOfStudy: `${year}${['st', 'nd', 'rd', 'th', 'th', 'th'][year - 1]} Year`,
      currentYearOfStudy: year,
      status,
      currency: rand(CURRENCIES),
      totalFee,
      paidFee,
      pendingFee: totalFee - paidFee,
      createdAt: new Date(Date.now() - daysAgo * 86400000),
    }
  })
}

// ── Measurement helper ────────────────────────────────────────────────────────
async function measure(label: string, fn: () => Promise<unknown>): Promise<{ label: string; ms: number; result: unknown }> {
  const t0 = performance.now()
  const result = await fn()
  const ms = Math.round(performance.now() - t0)
  const summary = Array.isArray(result) ? `${result.length} docs` : JSON.stringify(result).slice(0, 80)
  console.log(`  [${ms.toString().padStart(6)}ms] ${label} → ${summary}`)
  return { label, ms, result }
}

// ── Main ──────────────────────────────────────────────────────────────────────
async function main() {
  console.log(`\n[load-test] Connecting to MongoDB...`)
  await mongoose.connect(process.env.MONGODB_URI!, { serverSelectionTimeoutMS: 15_000 })

  // Ensure indexes on the test collection
  await Model.collection.createIndexes([
    { key: { universityCode: 1, session: 1 } },
    { key: { pendingFee: 1 } },
    { key: { status: 1, pendingFee: 1 } },
    { key: { currentYearOfStudy: 1 } },
    { key: { srNo: 1, createdAt: -1 } },
    { key: { createdAt: -1 } },
  ] as any).catch(() => {})
  try {
    await (Model.collection as any).createIndex(
      { name: 'text', sdmId: 'text', email: 'text', phone: 'text', counsellor: 'text', branch: 'text' },
      { name: 'text_search', weights: { sdmId: 20, name: 10 }, default_language: 'none' },
    )
  } catch { /* may already exist */ }

  // ── Seed ──────────────────────────────────────────────────────────────────
  const existing = await Model.estimatedDocumentCount()
  if (existing < SIZE) {
    const toInsert = SIZE - existing
    console.log(`[load-test] Seeding ${toInsert} synthetic students into '${COLLECTION}'...`)
    const BATCH = 1000
    for (let i = 0; i < toInsert; i += BATCH) {
      const batch = generateBatch(existing + i, Math.min(BATCH, toInsert - i))
      await Model.insertMany(batch, { ordered: false }).catch(() => {})
      process.stdout.write(`\r  Inserted ${Math.min(existing + i + BATCH, SIZE)} / ${SIZE}`)
    }
    console.log('\n[load-test] Seed complete.')
  } else {
    console.log(`[load-test] Collection already has ${existing} docs — skipping seed.`)
  }

  if (SEED_ONLY) {
    await mongoose.disconnect()
    return
  }

  const total = await Model.countDocuments()
  console.log(`\n[load-test] Benchmarking with ${total} documents\n`)
  const memBefore = process.memoryUsage().heapUsed

  const results: Array<{ label: string; ms: number }> = []
  const run = async (label: string, fn: () => Promise<unknown>) => {
    const r = await measure(label, fn)
    results.push({ label, ms: r.ms })
  }

  // 1. Paginated list (page 1, sort by srNo + createdAt)
  await run('list page 1 (no filter)', () =>
    Model.find({}).select('-installments -paymentHistory').sort({ srNo: 1, createdAt: -1 }).skip(0).limit(30).lean(),
  )
  await run('list page 1000 (skip 29970)', () =>
    Model.find({}).sort({ srNo: 1, createdAt: -1 }).skip(29_970).limit(30).lean(),
  )

  // 2. University-scoped list
  await run('list scoped to MSU', () =>
    Model.find({ universityCode: 'MSU' }).sort({ srNo: 1, createdAt: -1 }).skip(0).limit(30).lean(),
  )

  // 3. Full-text search
  await run('text search "Kumar"', () =>
    Model.find({ $text: { $search: 'Kumar' } }).limit(30).lean(),
  )
  await run('text search sdmId prefix "loadtest-500"', () =>
    Model.find({ $or: [{ sdmId: /^loadtest-500/i }, { $text: { $search: 'loadtest-500' } }] }).limit(10).lean(),
  )

  // 4. Status + fee filters
  await run('filter pending fees (pendingFee > 0)', () =>
    Model.find({ pendingFee: { $gt: 0 } }).sort({ srNo: 1, createdAt: -1 }).limit(30).lean(),
  )
  await run('filter status=Rusticated', () =>
    Model.find({ status: 'Rusticated' }).sort({ srNo: 1, createdAt: -1 }).limit(30).lean(),
  )

  // 5. Year filter
  await run('year filter currentYearOfStudy=3', () =>
    Model.find({ $or: [{ currentYearOfStudy: 3 }, { course: '3rd Year' }] }).limit(30).lean(),
  )

  // 6. countDocuments (for pagination total)
  await run('countDocuments (no filter)', () => Model.countDocuments({}))
  await run('countDocuments MSU + pending', () => Model.countDocuments({ universityCode: 'MSU', pendingFee: { $gt: 0 } }))

  // 7. Dashboard aggregation (currency breakdown)
  await run('aggregation: currency breakdown', () =>
    Model.aggregate([
      { $match: { universityCode: 'MSU' } },
      {
        $group: {
          _id: '$currency',
          totalStudents: { $sum: 1 },
          pendingCount: { $sum: { $cond: [{ $gt: ['$pendingFee', 0] }, 1, 0] } },
          pendingAmount: { $sum: { $cond: [{ $gt: ['$pendingFee', 0] }, '$pendingFee', 0] } },
        },
      },
    ]),
  )

  // 8. Date range filter
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000)
  await run('date filter createdAt last 30 days', () =>
    Model.find({ createdAt: { $gte: thirtyDaysAgo } }).sort({ createdAt: -1 }).limit(30).lean(),
  )

  // 9. Distinct values (replaces unbounded $addToSet)
  await run('distinct universities (scoped)', () => Model.distinct('universityCode', {}))
  await run('distinct sessions (scoped)', () => Model.distinct('session', {}))
  await run('distinct branches', () => Model.distinct('branch', {}))

  // 10. Notification select-all (pendingFee > 0, scoped)
  await run('notify select-all count (MSU pending)', () =>
    Model.countDocuments({ universityCode: 'MSU', pendingFee: { $gt: 0 } }),
  )
  await run('notify select-all fetch 500 (MSU pending)', () =>
    Model.find({ universityCode: 'MSU', pendingFee: { $gt: 0 } }).limit(500).lean(),
  )

  // 11. Export (20k limit)
  await run('export rows (MSU, 20k limit)', () =>
    Model.find({ universityCode: 'MSU' }).sort({ srNo: 1, createdAt: -1 }).limit(20_000).lean(),
  )

  // ── Memory report ──────────────────────────────────────────────────────────
  const memAfter = process.memoryUsage().heapUsed
  const memDelta = Math.round((memAfter - memBefore) / 1024 / 1024)
  console.log(`\n[load-test] Heap delta during benchmarks: ${memDelta} MB`)

  // ── Summary ────────────────────────────────────────────────────────────────
  console.log(`\n${'─'.repeat(60)}`)
  console.log(`Load test summary — ${total} documents`)
  console.log(`${'─'.repeat(60)}`)
  const slow = results.filter((r) => r.ms > 1000)
  const medium = results.filter((r) => r.ms > 200 && r.ms <= 1000)
  const fast = results.filter((r) => r.ms <= 200)
  console.log(`  Fast  (<200ms):  ${fast.length}`)
  console.log(`  Medium (200-1000ms): ${medium.length}`)
  console.log(`  Slow  (>1000ms): ${slow.length}`)
  if (slow.length > 0) {
    console.log(`\n  Slow queries:`)
    slow.forEach((r) => console.log(`    [${r.ms}ms] ${r.label}`))
  }

  if (CLEAN) {
    console.log(`\n[load-test] Dropping test collection '${COLLECTION}'...`)
    await Model.collection.drop().catch(() => {})
  }

  await mongoose.disconnect()
  console.log('[load-test] Done.')
}

main().catch((err) => {
  console.error('[load-test] Fatal:', err)
  process.exit(1)
})
