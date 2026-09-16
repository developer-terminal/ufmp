export const LAST_RECORD_UPDATED_EVENT = 'feeflow:student-record-updated'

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

export function isStudentRecordUpdateAction(action: string) {
  return (STUDENT_RECORD_UPDATE_ACTIONS as readonly string[]).includes(action)
}

export function notifyStudentRecordUpdated() {
  window.dispatchEvent(new Event(LAST_RECORD_UPDATED_EVENT))
}

export function formatLastRecordStamp(iso: string) {
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return '—'
  const date = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed)
  const time = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(parsed)
  return `${date} | ${time}`
}

export function lastRecordUpdateLabel(update: LastStudentRecordUpdate | null) {
  if (!update?.adminName || !update.updatedAt) return null
  return `${update.adminName} : Last Record Updated at : ${formatLastRecordStamp(update.updatedAt)}`
}
