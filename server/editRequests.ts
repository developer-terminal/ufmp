export const STUDENT_EDIT_REQUEST = 'student-edit'
export const FEE_TOTALS_REQUEST = 'fee-totals'

export type EditRequestType = typeof STUDENT_EDIT_REQUEST | typeof FEE_TOTALS_REQUEST

export function normalizeEditRequestType(raw: unknown): EditRequestType {
  return String(raw || '').trim() === FEE_TOTALS_REQUEST ? FEE_TOTALS_REQUEST : STUDENT_EDIT_REQUEST
}

export function pendingRequestQuery(studentId: string, requestType: EditRequestType) {
  if (requestType === FEE_TOTALS_REQUEST) {
    return { studentId, status: 'pending', requestType: FEE_TOTALS_REQUEST }
  }
  return {
    studentId,
    status: 'pending',
    $or: [
      { requestType: STUDENT_EDIT_REQUEST },
      { requestType: { $exists: false } },
      { requestType: null },
      { requestType: '' },
    ],
  }
}

export function studentIdsForRequest(doc: Record<string, unknown>) {
  return [String(doc._id || ''), String(doc.id || ''), String(doc.sdmId || '')].filter(Boolean)
}
