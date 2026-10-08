import type { Student, StudentEditRequest, UserRole } from '@/types'
import { studentRouteId } from '@/utils/studentId'

export const EDIT_REQUESTS_CHANGED_EVENT = 'feeflow-edit-requests-changed'

export function notifyEditRequestsChanged() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(EDIT_REQUESTS_CHANGED_EVENT))
}

export function mapEditRequest(doc: Record<string, unknown>): StudentEditRequest {
  const requestType = String(doc.requestType || '') === 'fee-totals' ? 'fee-totals' : 'student-edit'
  return {
    id: String(doc._id || doc.id || ''),
    studentId: String(doc.studentId || ''),
    studentName: String(doc.studentName || ''),
    sdmId: String(doc.sdmId || ''),
    requestType,
    requestedByName: String(doc.requestedByName || 'Administrator'),
    requestedByEmail: String(doc.requestedByEmail || ''),
    requestedById: doc.requestedById ? String(doc.requestedById) : undefined,
    status: (doc.status as StudentEditRequest['status']) || 'pending',
    requestDate: String(doc.requestDate || doc.createdAt || new Date().toISOString()),
    processedAt: doc.processedAt ? String(doc.processedAt) : undefined,
    processedBy: doc.processedBy ? String(doc.processedBy) : undefined,
    notes: doc.notes ? String(doc.notes) : undefined,
    seen: Boolean(doc.seen),
  }
}

export function studentRequestIds(student: Pick<Student, 'id' | 'sdmId'>) {
  return new Set(
    [student.id, student.sdmId, studentRouteId(student)].filter(Boolean).map(String),
  )
}

export function matchesStudentRequest(
  request: Pick<StudentEditRequest, 'studentId' | 'sdmId'>,
  student: Pick<Student, 'id' | 'sdmId'>,
) {
  const ids = studentRequestIds(student)
  return ids.has(request.studentId) || Boolean(request.sdmId && ids.has(request.sdmId))
}

export function ownEditRequests(
  requests: StudentEditRequest[],
  userId: string | undefined,
  role: UserRole | null,
) {
  if (role === 'super-admin') return requests
  if (!userId) return []
  return requests.filter((request) => request.requestedById === userId)
}

export function getRecordEditState(
  requests: StudentEditRequest[],
  student: Pick<Student, 'id' | 'sdmId'>,
  userId: string | undefined,
  role: UserRole | null,
) {
  if (role === 'super-admin') return 'approved' as const
  const forStudent = ownEditRequests(requests, userId, role)
    .filter((request) => matchesStudentRequest(request, student) && request.requestType !== 'fee-totals')
  if (forStudent.some((request) => request.status === 'approved')) return 'approved' as const
  if (forStudent.some((request) => request.status === 'pending')) return 'pending' as const
  return 'locked' as const
}

export function getFeeTotalsEditState(
  requests: StudentEditRequest[],
  student: Pick<Student, 'id' | 'sdmId'>,
  userId: string | undefined,
  role: UserRole | null,
) {
  if (role === 'super-admin') return { state: 'approved' as const, requestId: null as string | null }
  const forStudent = ownEditRequests(requests, userId, role)
    .filter((request) => matchesStudentRequest(request, student) && request.requestType === 'fee-totals')
  const approved = forStudent.find((request) => request.status === 'approved')
  if (approved) return { state: 'approved' as const, requestId: approved.id }
  if (forStudent.some((request) => request.status === 'pending')) {
    return { state: 'pending' as const, requestId: null as string | null }
  }
  return { state: 'locked' as const, requestId: null as string | null }
}

export function requestNotificationHref(request: StudentEditRequest, role: UserRole | null) {
  if (role === 'super-admin') return '/super-admin/edit-requests'
  const id = request.sdmId || request.studentId
  if (request.requestType === 'fee-totals') return `/admin/students/${encodeURIComponent(id)}/fees`
  if (request.status === 'approved') return `/admin/students/${encodeURIComponent(id)}/edit`
  return `/admin/students/${encodeURIComponent(id)}`
}

export function requestNotificationTitle(request: StudentEditRequest, role: UserRole | null) {
  const kind = request.requestType === 'fee-totals' ? 'fee totals' : 'student details'
  if (role === 'super-admin') {
    return `${request.requestedByName} requested ${kind}`
  }
  if (request.status === 'approved') return `${kind === 'fee totals' ? 'Fee change' : 'Edit'} approved`
  return `${kind === 'fee totals' ? 'Fee change' : 'Edit'} request pending`
}

export function requestInboxHref(role: UserRole | null) {
  return role === 'super-admin' ? '/super-admin/edit-requests' : '/admin/notifications'
}
