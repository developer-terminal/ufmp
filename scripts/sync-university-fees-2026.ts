/**
 * Replace all university fee catalog records with the 2026-2032 fee sheet.
 * Usage: npx tsx scripts/sync-university-fees-2026.ts
 */
import 'dotenv/config'
import mongoose from 'mongoose'
import { universities as feeCatalog } from '../src/data/universities.ts'

const uri = process.env.MONGODB_URI
if (!uri) {
  console.error('MONGODB_URI is required')
  process.exit(1)
}

const universitySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    location: { type: String, required: true },
    session: { type: String, required: true },
    currencyNote: String,
    grandTotal: { usd: Number, rub: Number },
    years: [{ type: mongoose.Schema.Types.Mixed }],
    notes: [String],
    studentsCount: { type: Number, default: 0 },
    status: { type: String, default: 'active' },
    active: { type: Boolean, default: true },
  },
  { timestamps: true, strict: false },
)

const University = mongoose.models.University || mongoose.model('University', universitySchema)

async function main() {
  await mongoose.connect(uri)
  console.log('Connected')

  const before = await University.countDocuments({})
  const deleted = await University.deleteMany({})
  console.log(`Deleted ${deleted.deletedCount} university fee record(s) (had ${before})`)

  const docs = feeCatalog.map((u) => ({
    id: u.id,
    name: u.name,
    code: u.code,
    location: u.location,
    session: u.session,
    currencyNote: u.currencyNote,
    grandTotal: u.grandTotal || {},
    years: u.years,
    notes: u.notes || [],
    feeCatalogs: u.feeCatalogs || [{
      session: u.session,
      currencyNote: u.currencyNote,
      grandTotal: u.grandTotal || {},
      years: u.years,
      notes: u.notes || [],
    }],
    studentsCount: u.studentsCount || 0,
    status: u.status || 'active',
    active: true,
  }))

  const inserted = await University.insertMany(docs)
  console.log(`Inserted ${inserted.length} universities for session ${feeCatalog[0]?.session}:`)
  for (const row of inserted) {
    const pkg = row.grandTotal?.usd != null ? `package $${row.grandTotal.usd}` : 'package N/A'
    const y1 = row.years?.[0]?.totalFee?.usd ?? row.years?.[0]?.tuitionFee
    console.log(`  - ${row.code} ${row.name} · Y1 $${y1} · ${pkg}`)
  }

  // Remap legacy student university codes to the new catalog codes (fees only change; keep name links).
  const Student = mongoose.connection.collection('students')
  const remaps: Array<{ from: string; to: string; name?: RegExp }> = [
    { from: 'MSU', to: 'MARSU' },
    { from: 'OSMU', to: 'ORSMU' },
    { from: 'TVSMU', to: 'TSMU' },
  ]
  for (const { from, to } of remaps) {
    const result = await Student.updateMany(
      { universityCode: from },
      { $set: { universityCode: to } },
    )
    if (result.modifiedCount) console.log(`Students: ${from} → ${to}: ${result.modifiedCount}`)
  }

  // Old TSU meant Tula; new TSU is Tambov — only remap Tula-named students.
  const tulaRemap = await Student.updateMany(
    {
      universityCode: 'TSU',
      university: { $regex: /tula/i },
    },
    { $set: { universityCode: 'TULASU', university: 'Tula State University', universityId: 'tula-state-university' } },
  )
  if (tulaRemap.modifiedCount) {
    console.log(`Students: Tula TSU → TULASU: ${tulaRemap.modifiedCount}`)
  }

  await mongoose.disconnect()
  console.log('Done')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
