export type AuthRole = 'student' | 'admin' | 'super-admin' | 'university'

export type AuthUser = {
  id: string
  role: AuthRole
  email?: string
  name?: string
  status: string
  tokenVersion: number
  mustChangePassword?: boolean
  studentId?: string
  universityId?: string
  universityCode?: string
  universityName?: string
  managedUniversityCodes?: string[]
  permissions: Record<string, boolean>
}

export type AdminPermission =
  | 'canEditStudents'
  | 'canUpdateFees'
  | 'canDeleteStudents'
  | 'canManageUniversities'
  | 'canViewReports'
  | 'canProcessClearance'

/** Super-admin always allowed. Legacy admins with unspecified flags keep access except delete. */
export function hasAdminPermission(user: AuthUser | undefined, flag: AdminPermission): boolean {
  if (!user) return false
  if (user.role === 'super-admin') return true
  if (user.role !== 'admin') return false
  const value = user.permissions?.[flag]
  if (value === true) return true
  if (value === false) return false
  return flag !== 'canDeleteStudents'
}
