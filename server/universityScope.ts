import {
  expandUniversityCodes,
  getUniversityByCode,
  resolveUniversity,
  type UniversityCatalogEntry,
} from './importUniversities.js'
import type { AuthUser } from './authPermissions.js'

/** Legacy default — kept for docs/tests; empty managed list now means all universities. */
export const DEFAULT_ADMIN_UNIVERSITY_CODES = ['MARSU'] as const
export const MSU_UNIVERSITY_NAME = 'Mari State University'

export type UniversityAuthUser = {
  id?: string
  role?: string
  universityId?: string
  universityCode?: string
  universityName?: string
  managedUniversityCodes?: string[]
  managedLocations?: string[]
}

export function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function normalizeUniversityCode(raw: unknown): string {
  return String(raw || '').trim().toUpperCase()
}

export function normalizeManagedUniversityCodes(raw: unknown): string[] {
  const values = Array.isArray(raw) ? raw : String(raw || '').split(',')
  const codes = [...new Set(values.map((item) => normalizeUniversityCode(item)).filter(Boolean))]
  return codes
}

export function normalizeManagedLocations(raw: unknown): string[] {
  const values = Array.isArray(raw) ? raw : String(raw || '').split(',')
  const seen = new Set<string>()
  const locations: string[] = []
  for (const item of values) {
    const value = String(item || '').trim()
    if (!value) continue
    const key = value.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    locations.push(value)
  }
  return locations
}

/**
 * Super-admin → global ([]).
 * University portal → that university only.
 * Admin with explicit managedUniversityCodes → those codes.
 * Admin with empty managed list → global (all universities).
 * Audit → universities in managedLocations, resolved onto managedUniversityCodes at auth time.
 */
export function managedUniversityCodes(user: UniversityAuthUser | AuthUser | undefined): string[] {
  if (!user) return []
  if (user.role === 'super-admin') return []
  if (user.role === 'university') {
    const code = normalizeUniversityCode(user.universityCode)
    return code ? [code] : []
  }
  if (user.role === 'audit') {
    return normalizeManagedUniversityCodes((user as UniversityAuthUser).managedUniversityCodes)
  }
  if (user.role !== 'admin') return []
  return normalizeManagedUniversityCodes((user as UniversityAuthUser).managedUniversityCodes)
}

export async function resolveUniversityCodesForLocations(locations: string[]): Promise<string[]> {
  const locs = normalizeManagedLocations(locations)
  if (locs.length === 0) return []
  const { University } = await import('./models.js')
  const rows = await University.find({
    $or: locs.map((location) => ({ location: new RegExp(`^${escapeRegex(location)}$`, 'i') })),
  }).select('code').lean()
  return expandUniversityCodes(rows.map((row) => String(row.code || '')).filter(Boolean))
}

export function canMoveStudentUniversity(user: UniversityAuthUser | AuthUser | undefined): boolean {
  return user?.role === 'super-admin'
}

export function canAssignUniversityCode(user: UniversityAuthUser | AuthUser | undefined, code: string): boolean {
  if (!user) return false
  if (user.role === 'super-admin') return Boolean(normalizeUniversityCode(code))
  if (user.role === 'audit') {
    const normalized = normalizeUniversityCode(code)
    const allowed = expandUniversityCodes(managedUniversityCodes(user))
    return Boolean(normalized) && allowed.includes(normalized)
  }
  if (user.role === 'admin') {
    const allowed = managedUniversityCodes(user)
    // Empty managed list = global admin
    if (allowed.length === 0) return Boolean(normalizeUniversityCode(code))
    return expandUniversityCodes(allowed).includes(normalizeUniversityCode(code))
  }
  const normalized = normalizeUniversityCode(code)
  const allowed = expandUniversityCodes(managedUniversityCodes(user))
  return allowed.includes(normalized)
}

function missingCodeClause(codes: string[]): Record<string, unknown> | null {
  const expanded = expandUniversityCodes(codes)
  if (!expanded.includes('MARSU') && !expanded.includes('MSU')) return null
  return {
    $and: [
      {
        $or: [
          { universityCode: { $exists: false } },
          { universityCode: null },
          { universityCode: '' },
        ],
      },
      { university: new RegExp(`^${escapeRegex(MSU_UNIVERSITY_NAME)}$`, 'i') },
    ],
  }
}

/** Mongo filter for a university portal account. Empty identity matches nothing. */
export function universityStudentMongoFilter(user: UniversityAuthUser): Record<string, unknown> {
  const or: Record<string, unknown>[] = []
  const code = normalizeUniversityCode(user.universityCode)
  const name = String(user.universityName || '').trim()
  const id = String(user.universityId || '').trim()

  if (code) {
    or.push({ universityCode: code })
    or.push({ universityCode: new RegExp(`^${escapeRegex(code)}$`, 'i') })
  }
  if (name) {
    or.push({ university: new RegExp(`^${escapeRegex(name)}$`, 'i') })
  }
  if (id) {
    or.push({ universityId: id })
  }

  if (or.length === 0) {
    return { _id: { $exists: false } }
  }
  return { $or: or }
}

export function adminStudentMongoFilter(user: UniversityAuthUser | AuthUser): Record<string, unknown> {
  const codes = expandUniversityCodes(managedUniversityCodes(user))
  // Empty managed list → all universities (global admin)
  if (codes.length === 0) return {}
  const or: Record<string, unknown>[] = [
    { universityCode: { $in: codes } },
  ]
  const legacy = missingCodeClause(codes)
  if (legacy) or.push(legacy)
  return or.length === 1 ? or[0] : { $or: or }
}

export function auditStudentMongoFilter(user: UniversityAuthUser | AuthUser): Record<string, unknown> {
  const codes = expandUniversityCodes(managedUniversityCodes(user))
  if (codes.length === 0) return { _id: { $exists: false } }
  return adminStudentMongoFilter({ ...user, role: 'admin', managedUniversityCodes: codes })
}

/**
 * Canonical student query scope.
 * super-admin → all records
 * admin → managed universities, or all when managed list is empty
 * university → account university
 * audit → universities in assigned countries (empty assignment matches nothing)
 * student → own record only
 */
export function studentScopeFilter(user: UniversityAuthUser | AuthUser): Record<string, unknown> {
  if (user.role === 'super-admin') return {}
  if (user.role === 'admin') return adminStudentMongoFilter(user)
  if (user.role === 'audit') return auditStudentMongoFilter(user)
  if (user.role === 'university') return universityStudentMongoFilter(user)
  if (user.role === 'student') {
    const id = String((user as AuthUser).studentId || '')
    return id ? { _id: id } : { _id: { $exists: false } }
  }
  return { _id: { $exists: false } }
}

export function studentBelongsToUniversity(doc: Record<string, unknown> | null | undefined, user: UniversityAuthUser): boolean {
  if (!doc) return false
  const code = normalizeUniversityCode(user.universityCode)
  const name = String(user.universityName || '').trim().toLowerCase()
  const id = String(user.universityId || '').trim()

  const docCode = normalizeUniversityCode(doc.universityCode)
  const docName = String(doc.university || '').trim().toLowerCase()
  const docId = String(doc.universityId || '').trim()

  if (code && docCode === code) return true
  if (name && docName === name) return true
  if (id && docId === id) return true
  return false
}

export function studentBelongsToScope(
  doc: Record<string, unknown> | null | undefined,
  user: UniversityAuthUser | AuthUser,
): boolean {
  if (!doc) return false
  if (user.role === 'super-admin') return true
  if (user.role === 'university') return studentBelongsToUniversity(doc, user)
  if (user.role === 'audit') {
    const codes = expandUniversityCodes(managedUniversityCodes(user))
    if (codes.length === 0) return false
    return studentBelongsToScope(doc, { ...user, role: 'admin', managedUniversityCodes: codes })
  }
  if (user.role === 'admin') {
    const codes = expandUniversityCodes(managedUniversityCodes(user))
    if (codes.length === 0) return true
    const docCode = normalizeUniversityCode(doc.universityCode)
    if (docCode && codes.includes(docCode)) return true
    if (
      (codes.includes('MARSU') || codes.includes('MSU'))
      && !docCode
      && String(doc.university || '').trim().toLowerCase() === MSU_UNIVERSITY_NAME.toLowerCase()
    ) {
      return true
    }
    return false
  }
  return false
}

export function catalogFields(entry: UniversityCatalogEntry): {
  university: string
  universityId: string
  universityCode: string
} {
  return {
    university: entry.name,
    universityId: entry.id,
    universityCode: entry.code,
  }
}

export function resolveUniversityFromPayload(data: Record<string, unknown>): UniversityCatalogEntry | null {
  const raw = [
    data.universityCode,
    data.universityId,
    data.university,
  ].map((value) => String(value || '').trim()).find(Boolean)
  if (!raw) return null
  const resolved = resolveUniversity(raw)
  return resolved.ok ? resolved.university : null
}

export type UniversityAssignResult =
  | { ok: true; university: UniversityCatalogEntry }
  | { ok: false; status: 400 | 403; error: string; code: string }

export function assignUniversityForCreate(
  user: UniversityAuthUser | AuthUser,
  data: Record<string, unknown>,
): UniversityAssignResult {
  const resolved = resolveUniversityFromPayload(data)
  if (resolved) {
    if (!canAssignUniversityCode(user, resolved.code)) {
      return {
        ok: false,
        status: 403,
        error: `Not allowed to assign students to ${resolved.code}`,
        code: 'UNIVERSITY_FORBIDDEN',
      }
    }
    return { ok: true, university: resolved }
  }

  if (user.role === 'admin') {
    const codes = managedUniversityCodes(user)
    if (codes.length === 1) {
      const fallback = getUniversityByCode(codes[0])
      if (fallback) return { ok: true, university: fallback }
    }
    return { ok: false, status: 400, error: 'University is required', code: 'UNIVERSITY_REQUIRED' }
  }

  return { ok: false, status: 400, error: 'University is required', code: 'UNIVERSITY_REQUIRED' }
}

export function universityFieldsForUpdate(
  user: UniversityAuthUser | AuthUser,
  data: Record<string, unknown>,
  existing: Record<string, unknown>,
): Record<string, unknown> {
  const existingCode = normalizeUniversityCode(existing.universityCode)
  const existingName = String(existing.university || '')
  const existingId = String(existing.universityId || '')

  if (!canMoveStudentUniversity(user)) {
    const preserved = existingCode ? getUniversityByCode(existingCode) : null
    if (preserved) return catalogFields(preserved)
    return {
      university: existingName,
      universityId: existingId,
      universityCode: existingCode,
    }
  }

  const requested = resolveUniversityFromPayload(data)
  if (!requested) {
    const preserved = existingCode ? getUniversityByCode(existingCode) : null
    if (preserved) return catalogFields(preserved)
    return {
      university: existingName,
      universityId: existingId,
      universityCode: existingCode,
    }
  }
  return catalogFields(requested)
}

export function universityQueryFilter(user: UniversityAuthUser | AuthUser, code: string): Record<string, unknown> {
  const normalized = normalizeUniversityCode(code)
  if (!normalized || normalized === 'ALL') return studentScopeFilter(user)
  if (user.role !== 'super-admin' && !canAssignUniversityCode(user, normalized)) {
    return { _id: { $exists: false } }
  }
  const entry = getUniversityByCode(normalized)
  return {
    $or: [
      { universityCode: normalized },
      ...(entry ? [{ university: new RegExp(`^${escapeRegex(entry.name)}$`, 'i') }, { universityId: entry.id }] : []),
    ],
  }
}
