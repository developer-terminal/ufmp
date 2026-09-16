import { ActivityLog } from './models.js'
import { FeeUpdateLog } from './feeUpdate.js'

export const STUDENT_RECORD_UPDATE_ACTIONS = [
  'ADD_STUDENT',
  'EDIT_STUDENT',
  'DELETE_STUDENT',
  'UPDATE_FEE',
  'STUDENT_IMPORT',
  'MASTER_DATA_IMPORT',
  'MARK_PASSOUT',
  'MARK_STUDENT_STATUS',
  'CLEARANCE_UPDATE',
] as const

export type LastStudentRecordUpdate = {
  adminName: string | null
  updatedAt: string | null
}

function eventTime(doc: { createdAt?: Date; timestamp?: Date | string } | null | undefined): number {
  if (!doc) return 0
  const raw = doc.createdAt || doc.timestamp
  const time = new Date(raw as string | Date).getTime()
  return Number.isFinite(time) ? time : 0
}

function eventIso(doc: { createdAt?: Date; timestamp?: Date | string } | null | undefined): string | null {
  const time = eventTime(doc)
  return time ? new Date(time).toISOString() : null
}

export async function latestStudentRecordUpdate(): Promise<LastStudentRecordUpdate> {
  const [feeLog, activity] = await Promise.all([
    FeeUpdateLog.findOne()
      .sort({ timestamp: -1, createdAt: -1 })
      .select('adminName createdAt timestamp')
      .lean(),
    ActivityLog.findOne({ action: { $in: [...STUDENT_RECORD_UPDATE_ACTIONS] } })
      .sort({ createdAt: -1 })
      .select('adminName createdAt timestamp')
      .lean(),
  ])

  const feeTime = eventTime(feeLog)
  const activityTime = eventTime(activity)
  const latest = feeTime >= activityTime ? feeLog : activity
  if (!latest || (!feeTime && !activityTime)) {
    return { adminName: null, updatedAt: null }
  }

  const adminName = String(latest.adminName || '').trim() || 'Administrator'
  return {
    adminName,
    updatedAt: eventIso(latest),
  }
}
