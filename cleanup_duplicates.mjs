/**
 * Remove duplicate legacy student records (1115 without yearFees / universityCode)
 * Keeps MSU records seeded from Excel with full yearFees data.
 */
import 'dotenv/config'
import dns from 'node:dns'
import mongoose from 'mongoose'

dns.setServers(['8.8.8.8', '1.1.1.1'])
await mongoose.connect(process.env.MONGODB_URI)
const col = mongoose.connection.db.collection('students')

const legacyFilter = {
  $and: [
    { $or: [{ universityCode: { $exists: false } }, { universityCode: null }] },
    { $or: [{ yearFees: { $exists: false } }, { yearFees: { $size: 0 } }] },
  ],
}

const legacyCount = await col.countDocuments(legacyFilter)
console.log('Legacy duplicate records to remove:', legacyCount)

if (legacyCount > 0) {
  const result = await col.deleteMany(legacyFilter)
  console.log('Removed:', result.deletedCount)
}

const remaining = await col.countDocuments()
const msuCount = await col.countDocuments({ universityCode: 'MSU' })
console.log('Remaining total:', remaining)
console.log('MSU records:', msuCount)

await mongoose.disconnect()
