/** Universities kept in a separate admin navbar section and excluded from main aggregates. */

export const ISOLATED_UNIVERSITY = {
  code: 'TSMU',
  /** Alias used on some older sheets */
  aliases: ['TVSMU', 'TVER'] as const,
  name: 'Tver State Medical University',
  shortName: 'Tver',
  id: 'tver-state-medical-university',
} as const

export type UniversityPartition = 'main' | 'tsmu'

export function isIsolatedUniversityCode(codeOrName: string | undefined | null): boolean {
  const raw = String(codeOrName || '').trim()
  if (!raw) return false
  const upper = raw.toUpperCase()
  if (upper === ISOLATED_UNIVERSITY.code) return true
  if ((ISOLATED_UNIVERSITY.aliases as readonly string[]).includes(upper)) return true
  const lower = raw.toLowerCase()
  return (
    lower.includes('tver state medical')
    || lower === ISOLATED_UNIVERSITY.id
    || (lower.includes('tver') && lower.includes('medical'))
  )
}

export function partitionFromPathname(pathname: string): UniversityPartition {
  if (/\/(admin|super-admin|audit)\/tsmu(\/|$)/.test(pathname)) return 'tsmu'
  return 'main'
}

export function partitionBasePath(role: string | null | undefined, partition: UniversityPartition): string {
  const root =
    role === 'super-admin' ? '/super-admin'
      : role === 'audit' ? '/audit'
        : '/admin'
  return partition === 'tsmu' ? `${root}/tsmu` : root
}

export function studentsPathForPartition(role: string | null | undefined, partition: UniversityPartition): string {
  const base = partitionBasePath(role, partition)
  return partition === 'tsmu' ? `${base}/students` : `${base === '/admin' ? '/admin/students' : `${base}/students`}`
}
