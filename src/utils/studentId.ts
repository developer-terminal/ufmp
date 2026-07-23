/** Stable key for API routes — prefer SDM ID over local JSON placeholders. */
export function studentRouteId(student: { id: string; sdmId?: string }): string {
  if (student.sdmId) {
    return student.sdmId.replace(/^rus-sdm-/i, '')
  }
  if (isLocalStudentId(student.id)) {
    return student.id
  }
  return student.id
}

export function isLocalStudentId(id: string): boolean {
  return /^student-mari-/i.test(id) || /^student-/i.test(id)
}

export function isMongoObjectId(id: string): boolean {
  return /^[a-f0-9]{24}$/i.test(id)
}

/** Resolve the identifier to send to /api/students/:id/* endpoints. */
export function resolveStudentApiKey(
  student: { id: string; sdmId?: string },
  urlId?: string,
): string {
  if (student.sdmId) {
    return student.sdmId.replace(/^rus-sdm-/i, '')
  }
  if (urlId && !isLocalStudentId(urlId)) {
    return urlId.replace(/^rus-sdm-/i, '')
  }
  return student.id
}

export function matchesStudentIdentifier(
  student: { id: string; sdmId?: string },
  identifier: string,
): boolean {
  if (!identifier) return false
  const clean = identifier.replace(/^rus-sdm-/i, '')
  const studentSdm = (student.sdmId || '').replace(/^rus-sdm-/i, '')
  return (
    student.id === identifier ||
    student.sdmId === identifier ||
    studentSdm === clean ||
    student.id === identifier
  )
}
