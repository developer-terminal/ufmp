import { User } from './models.js'
import { studentBelongsToScope, studentBelongsToUniversity, type UniversityAuthUser } from './universityScope.js'
import type { AuthUser } from './authPermissions.js'

export function toUniversityAuthUser(user: AuthUser): UniversityAuthUser {
  return {
    id: user.id,
    role: user.role,
    universityId: user.universityId,
    universityCode: user.universityCode,
    universityName: user.universityName,
    managedUniversityCodes: user.managedUniversityCodes,
    managedLocations: user.managedLocations,
  }
}

export async function bumpTokenVersion(userId: string) {
  await User.findByIdAndUpdate(userId, { $inc: { tokenVersion: 1 } })
}

export function requireStudentOwnership(user: AuthUser, studentMongoId: string): boolean {
  if (user.role !== 'student') return true
  const ownId = String(user.studentId || '')
  return Boolean(ownId) && ownId === String(studentMongoId)
}

/**
 * Student accessing another record: 404 (do not confirm the other student exists).
 * University out of tenant: 403 (existing convention).
 */
export function authorizeStudentRecord(
  user: AuthUser,
  doc: Record<string, unknown> | null | undefined,
): { ok: true } | { ok: false; status: 403 | 404; error: string; code: string } {
  if (!doc) {
    return { ok: false, status: 404, error: 'Student not found', code: 'STUDENT_NOT_FOUND' }
  }

  if (user.role === 'super-admin') {
    return { ok: true }
  }

  if (user.role === 'admin' || user.role === 'audit') {
    if (!studentBelongsToScope(doc, toUniversityAuthUser(user))) {
      return {
        ok: false,
        status: 403,
        error: 'Forbidden — student is outside your university scope',
        code: 'FORBIDDEN',
      }
    }
    return { ok: true }
  }

  if (user.role === 'university') {
    if (!studentBelongsToUniversity(doc, toUniversityAuthUser(user))) {
      return {
        ok: false,
        status: 403,
        error: 'Forbidden — student is outside your university',
        code: 'FORBIDDEN',
      }
    }
    return { ok: true }
  }

  if (user.role === 'student') {
    if (!requireStudentOwnership(user, String(doc._id || ''))) {
      return { ok: false, status: 404, error: 'Student not found', code: 'STUDENT_NOT_FOUND' }
    }
    const userCode = String(user.universityCode || '').trim().toUpperCase()
    const docCode = String(doc.universityCode || '').trim().toUpperCase()
    if (userCode && docCode && userCode !== docCode) {
      return { ok: false, status: 404, error: 'Student not found', code: 'STUDENT_NOT_FOUND' }
    }
    return { ok: true }
  }

  return { ok: false, status: 403, error: 'Forbidden', code: 'FORBIDDEN' }
}
