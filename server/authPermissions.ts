export type AuthRole = 'student' | 'admin' | 'super-admin' | 'university' | 'audit'

export const STAFF_READ_ROLES: AuthRole[] = ['admin', 'super-admin', 'university', 'audit']
export const REPORT_READ_ROLES: AuthRole[] = ['admin', 'super-admin', 'audit']

export const AUDIT_PERMISSIONS: Record<string, boolean> = {
  canEditStudents: false,
  canUpdateFees: false,
  canDeleteStudents: false,
  canManageUniversities: false,
  canViewReports: true,
  canProcessClearance: false,
  readOnly: true,
}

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
  managedLocations?: string[]
  permissions: Record<string, boolean>
}

export type AdminPermission =
  | 'canEditStudents'
  | 'canUpdateFees'
  | 'canDeleteStudents'
  | 'canManageUniversities'
  | 'canViewReports'
  | 'canProcessClearance'

/** Super-admin always allowed. Admins keep access when a flag is unspecified, including delete. Audit is view/export only. */
export function hasAdminPermission(user: AuthUser | undefined, flag: AdminPermission): boolean {
  if (!user) return false
  if (user.role === 'super-admin') return true
  if (user.role === 'audit') return flag === 'canViewReports'
  if (user.role !== 'admin') return false
  const value = user.permissions?.[flag]
  if (value === true) return true
  if (value === false) return false
  return true
}
