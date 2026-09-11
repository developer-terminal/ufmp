/**
 * Delete all students for one university, plus their linked records.
 * Keeps every other university's students, the university catalog,
 * sessions, settings, and admin/university portal logins.
 *
 * Examples:
 *   npx tsx scripts/clear-university-students.ts --university PSU
 *   npx tsx scripts/clear-university-students.ts --university MARSU
 *   npx tsx scripts/clear-university-students.ts --university MARSU --confirm
 *
 * Without --confirm this is a dry run (counts only, no deletes).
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

type UniTarget = {
  code: string
  name: string
  id: string
  aliases?: string[]
}

const KNOWN: Record<string, UniTarget> = {
  PSU: {
    code: 'PSU',
    name: 'Pskov State University',
    id: 'pskov-state-university',
  },
  MARSU: {
    code: 'MARSU',
    name: 'Mari State University',
    id: 'mari-state-university',
    aliases: ['MSU'],
  },
  MSU: {
    code: 'MARSU',
    name: 'Mari State University',
    id: 'mari-state-university',
    aliases: ['MSU'],
  },
  ORSMU: {
    code: 'ORSMU',
    name: 'Orenburg State Medical University',
    id: 'orenburg-state-medical-university',
    aliases: ['OSMU'],
  },
  OSMU: {
    code: 'ORSMU',
    name: 'Orenburg State Medical University',
    id: 'orenburg-state-medical-university',
    aliases: ['OSMU'],
  },
}

function argValue(flag: string): string {
  const idx = process.argv.indexOf(flag)
  if (idx < 0) return ''
  return String(process.argv[idx + 1] || '').trim()
}

function studentFilter(uni: UniTarget) {
  const escapedName = uni.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const codes = [uni.code, ...(uni.aliases || [])]
  return {
    $or: [
      { universityCode: { $in: codes } },
      { universityId: uni.id },
      { university: { $regex: escapedName, $options: 'i' } },
    ],
  }
}

async function main() {
  const rawCode = argValue('--university').toUpperCase()
  const confirm = process.argv.includes('--confirm')

  if (!rawCode) {
    console.error('Usage:')
    console.error('  npx tsx scripts/clear-university-students.ts --university MARSU')
    console.error('  npx tsx scripts/clear-university-students.ts --university MARSU --confirm')
    process.exit(1)
  }

  const uni = KNOWN[rawCode] || {
    code: rawCode,
    name: rawCode,
    id: rawCode.toLowerCase(),
  }

  await connectDatabase()
  const dbName = mongoose.connection.name
  const filter = studentFilter(uni)

  const students = await Student.find(filter).select('_id sdmId name university universityCode').lean()
  const ids = students.map((row) => row._id)
  const idStrs = ids.map((id) => String(id))

  const before = {
    database: dbName,
    university: `${uni.name} (${uni.code})`,
    matchedStudents: students.length,
    payments: ids.length ? await Payment.countDocuments({ studentId: { $in: ids } }) : 0,
    clearances: ids.length ? await Clearance.countDocuments({ studentId: { $in: ids } }) : 0,
    editRequests: idStrs.length ? await EditRequest.countDocuments({ studentId: { $in: idStrs } }) : 0,
    notifications: idStrs.length ? await StudentNotification.countDocuments({ studentId: { $in: idStrs } }) : 0,
    feeLogs: ids.length ? await FeeUpdateLog.countDocuments({ studentId: { $in: ids } }) : 0,
    storedFiles: ids.length ? await StoredFile.countDocuments({ studentId: { $in: ids } }) : 0,
    studentUsers: ids.length
      ? await User.countDocuments({ role: 'student', studentId: { $in: ids } })
      : 0,
    otherStudentsKept: await Student.countDocuments({ _id: { $nin: ids } }),
  }

  console.log('[clear-university] preview', before)
  if (students.length) {
    console.log('[clear-university] sample', students.slice(0, 5).map((row) => ({
      sdmId: row.sdmId,
      name: row.name,
      universityCode: row.universityCode,
      university: row.university,
    })))
  }

  if (!confirm) {
    console.log('[clear-university] dry run only. Re-run with --confirm to delete.')
    await mongoose.disconnect()
    return
  }

  if (!ids.length) {
    console.log('[clear-university] nothing to delete.')
    await mongoose.disconnect()
    return
  }

  const deleted = {
    payments: (await Payment.deleteMany({ studentId: { $in: ids } })).deletedCount,
    clearances: (await Clearance.deleteMany({ studentId: { $in: ids } })).deletedCount,
    storedFiles: (await StoredFile.deleteMany({ studentId: { $in: ids } })).deletedCount,
    feeLogs: (await FeeUpdateLog.deleteMany({ studentId: { $in: ids } })).deletedCount,
    editRequests: (await EditRequest.deleteMany({ studentId: { $in: idStrs } })).deletedCount,
    notifications: (await StudentNotification.deleteMany({ studentId: { $in: idStrs } })).deletedCount,
    studentUsers: (await User.deleteMany({ role: 'student', studentId: { $in: ids } })).deletedCount,
    students: (await Student.deleteMany({ _id: { $in: ids } })).deletedCount,
    importRuns: (await ImportRun.deleteMany({
      universityCode: { $in: [uni.code, ...(uni.aliases || [])] },
    })).deletedCount,
  }

  const after = {
    targetStudentsLeft: await Student.countDocuments(filter),
    remainingStudents: await Student.countDocuments(),
    adminUsers: await User.countDocuments({ role: { $ne: 'student' } }),
  }

  console.log('[clear-university] deleted', deleted)
  console.log('[clear-university] after', after)
  console.log('[clear-university] University catalog, other students, sessions, settings, and admin/university logins were kept.')

  await mongoose.disconnect()
}

main().catch((err) => {
  console.error('[clear-university] failed:', err instanceof Error ? err.message : err)
  process.exit(1)
})
