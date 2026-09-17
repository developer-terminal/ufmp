export function portalHome(role: string | null | undefined) {
  if (role === 'super-admin') return '/super-admin'
  if (role === 'audit') return '/audit'
  if (role === 'admin') return '/admin'
  if (role === 'university') return '/university'
  return '/student/profile'
}

export function reportsHome(role: string | null | undefined) {
  if (role === 'audit') return '/audit/reports'
  if (role === 'super-admin') return '/super-admin/reports'
  return '/admin/reports'
}

export function studentsHome(role: string | null | undefined) {
  if (role === 'audit') return '/audit/students'
  if (role === 'super-admin') return '/super-admin/students'
  if (role === 'university') return '/university/students'
  return '/admin/students'
}

export function isAuditRole(role: string | null | undefined) {
  return role === 'audit'
}

export function showsLastRecordUpdate(role: string | null | undefined) {
  return role === 'admin' || role === 'super-admin' || role === 'audit'
}
