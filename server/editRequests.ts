export const STUDENT_EDIT_REQUEST = 'student-edit'
export const FEE_TOTALS_REQUEST = 'fee-totals'

export type EditRequestType = typeof STUDENT_EDIT_REQUEST | typeof FEE_TOTALS_REQUEST

export function normalizeEditRequestType(raw: unknown): EditRequestType {
  return String(raw || '').trim() === FEE_TOTALS_REQUEST ? FEE_TOTALS_REQUEST : STUDENT_EDIT_REQUEST
}

function typeMatch(requestType: EditRequestType): Record<string, unknown> {
  if (requestType === FEE_TOTALS_REQUEST) return { requestType: FEE_TOTALS_REQUEST }
  return {
    $or: [
      { requestType: STUDENT_EDIT_REQUEST },
      { requestType: { $exists: false } },
      { requestType: null },
      { requestType: '' },
    ],
  }
}

export function studentMatchOr(studentIds: Array<string | undefined | null>) {
  const ids = [...new Set(studentIds.map((id) => String(id || '').trim()).filter(Boolean))]
  return ids.flatMap((id) => [{ studentId: id }, { sdmId: id }])
}

function noMatchQuery() {
  return { _id: { $exists: false } }
}

export function pendingRequestQuery(
  studentId: string,
  requestType: EditRequestType,
  requestedById: string,
  sdmId?: string,
) {
  const or = studentMatchOr([studentId, sdmId])
  if (!requestedById || or.length === 0) return noMatchQuery()
  return {
    status: 'pending',
    requestedById,
    $and: [
      typeMatch(requestType),
      { $or: or },
    ],
  }
}

export function approvedOwnedRequestQuery(params: {
  requestedById: string
  requestType: EditRequestType
  studentIds: Array<string | undefined | null>
}) {
  const or = studentMatchOr(params.studentIds)
  if (!params.requestedById || or.length === 0) return noMatchQuery()
  return {
    status: 'approved',
    requestedById: params.requestedById,
    $and: [
      typeMatch(params.requestType),
      { $or: or },
    ],
  }
}

export function studentIdsForRequest(doc: Record<string, unknown>) {
  return [String(doc._id || ''), String(doc.id || ''), String(doc.sdmId || '')].filter(Boolean)
}
