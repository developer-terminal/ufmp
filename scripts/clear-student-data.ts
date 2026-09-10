/**
 * Delete all student records and linked data so a full import can be re-run.
 * Keeps universities, sessions, app settings, and admin/university users.
 *
 * Usage: npx tsx scripts/clear-student-data.ts --confirm
 */
import 'dotenv/config'
import mongoose from 'mongoose'
import { connectDatabase } from '../server/db.js'
import { FeeUpdateLog } from '../server/feeUpdate.js'
import {
  Clearance,
  EditRequest,
  ImportRun,
  Payment,
  StoredFile,
  Student,
  StudentNotification,
  User,
} from '../server/models.js'

async function main() {
  if (!process.argv.includes('--confirm')) {
    console.error('Refusing to run without --confirm.')
    console.error('Usage: npx tsx scripts/clear-student-data.ts --confirm')
    process.exit(1)
  }

  await connectDatabase()
  const dbName = mongoose.connection.name

  const before = {
    students: await Student.countDocuments(),
    payments: await Payment.countDocuments(),
    clearances: await Clearance.countDocuments(),
    editRequests: await EditRequest.countDocuments(),
    notifications: await StudentNotification.countDocuments(),
    feeLogs: await FeeUpdateLog.countDocuments(),
    storedFiles: await StoredFile.countDocuments(),
    importRuns: await ImportRun.countDocuments(),
    studentUsers: await User.countDocuments({ role: 'student' }),
  }

  const deleted = {
    payments: (await Payment.deleteMany({})).deletedCount,
    clearances: (await Clearance.deleteMany({})).deletedCount,
    editRequests: (await EditRequest.deleteMany({})).deletedCount,
    notifications: (await StudentNotification.deleteMany({})).deletedCount,
    feeLogs: (await FeeUpdateLog.deleteMany({})).deletedCount,
    storedFiles: (await StoredFile.deleteMany({})).deletedCount,
    importRuns: (await ImportRun.deleteMany({})).deletedCount,
    studentUsers: (await User.deleteMany({ role: 'student' })).deletedCount,
    students: (await Student.deleteMany({})).deletedCount,
  }

  const after = {
    students: await Student.countDocuments(),
    payments: await Payment.countDocuments(),
    studentUsers: await User.countDocuments({ role: 'student' }),
    adminUsers: await User.countDocuments({ role: { $ne: 'student' } }),
  }

  console.log(`[clear] database: ${dbName}`)
  console.log('[clear] before', before)
  console.log('[clear] deleted', deleted)
  console.log('[clear] after', after)
  console.log('[clear] Universities, sessions, settings, and admin/university logins were kept.')

  await mongoose.disconnect()
}

main().catch((err) => {
  console.error('[clear] failed:', err instanceof Error ? err.message : err)
  process.exit(1)
})
