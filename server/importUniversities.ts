export type UniversityCatalogEntry = {
  code: string
  name: string
  id: string
  /** Older codes that still resolve to this university (students / admin scopes). */
  aliases?: string[]
}

/** Server-side catalog. Keep codes/names aligned with src/data/universities.ts. */
export const IMPORT_UNIVERSITIES: UniversityCatalogEntry[] = [
  { code: 'KSU', name: 'Kalmyk State University', id: 'kalmyk-state-university' },
  { code: 'MARSU', name: 'Mari State University', id: 'mari-state-university', aliases: ['MSU'] },
  { code: 'ORSMU', name: 'Orenburg State Medical University', id: 'orenburg-state-medical-university', aliases: ['OSMU'] },
  { code: 'PSMU', name: 'Perm State Medical University', id: 'perm-state-medical-university' },
  { code: 'PSU', name: 'Pskov State University', id: 'pskov-state-university' },
  { code: 'TSU', name: 'Tambov State University', id: 'tambov-state-university' },
  { code: 'TULASU', name: 'Tula State University', id: 'tula-state-university' },
  { code: 'TSMU', name: 'Tver State Medical University', id: 'tver-state-medical-university', aliases: ['TVSMU'] },
  { code: 'LAU', name: 'Lincoln American University', id: 'lincoln-american-university' },
]

function normalizeKey(value: string): string {
  return String(value || '').trim().toLowerCase().replace(/[._]/g, ' ').replace(/\s+/g, ' ')
}

const byCode = new Map<string, UniversityCatalogEntry>()
for (const row of IMPORT_UNIVERSITIES) {
  byCode.set(row.code.toUpperCase(), row)
  for (const alias of row.aliases || []) {
    byCode.set(alias.toUpperCase(), row)
  }
}
const byName = new Map(IMPORT_UNIVERSITIES.map((row) => [normalizeKey(row.name), row]))
const byId = new Map(IMPORT_UNIVERSITIES.map((row) => [normalizeKey(row.id), row]))

export function getUniversityByCode(code: string): UniversityCatalogEntry | null {
  const key = String(code || '').trim().toUpperCase()
  return byCode.get(key) || null
}

/** Expand a managed/filter code list so aliases (e.g. MSU ↔ MARSU) match the same students. */
export function expandUniversityCodes(codes: string[]): string[] {
  const out = new Set<string>()
  for (const raw of codes) {
    const key = String(raw || '').trim().toUpperCase()
    if (!key) continue
    out.add(key)
    const entry = byCode.get(key)
    if (entry) {
      out.add(entry.code.toUpperCase())
      for (const alias of entry.aliases || []) out.add(alias.toUpperCase())
    }
  }
  return [...out]
}

export type UniversityResolveResult =
  | { ok: true; university: UniversityCatalogEntry }
  | { ok: false; error: string }

/**
 * Resolve a university from Excel/CLI input.
 * Exact code, slug, or official name only — never guess MARSU/MSU.
 */
export function resolveUniversity(raw: string, fallbackCode?: string): UniversityResolveResult {
  const value = String(raw || '').trim()
  if (!value) {
    if (!fallbackCode) return { ok: false, error: 'University is required' }
    const fallback = getUniversityByCode(fallbackCode)
    if (!fallback) return { ok: false, error: `Unknown university code "${fallbackCode}"` }
    return { ok: true, university: fallback }
  }

  const codeHit = byCode.get(value.toUpperCase())
  if (codeHit) return { ok: true, university: codeHit }

  const nameHit = byName.get(normalizeKey(value))
  if (nameHit) return { ok: true, university: nameHit }

  const idHit = byId.get(normalizeKey(value))
  if (idHit) return { ok: true, university: idHit }

  const matches = IMPORT_UNIVERSITIES.filter((row) => {
    const name = normalizeKey(row.name)
    const key = normalizeKey(value)
    return name.includes(key) || key.includes(name)
  })
  if (matches.length === 1 && normalizeKey(value).length >= 8) {
    return { ok: true, university: matches[0] }
  }
  if (matches.length > 1) {
    return {
      ok: false,
      error: `Ambiguous university "${value}" (matches ${matches.map((m) => m.code).join(', ')})`,
    }
  }

  return { ok: false, error: `Unknown university "${value}"` }
}
