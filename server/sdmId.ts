const SDM_PREFIX = 'rus-sdm-'
export const DEFAULT_IMPORT_BRANCH = 'Other Branch'
export const DEFAULT_IMPORT_AGENT = 'Other Agent'

export function sdmBare(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^rus-sdm-/i, '')
    .trim()
}

/**
 * Canonical stored SDM ID.
 * Real IDs: `rus-sdm-123`
 * Import-generated IDs: `rus-marsu-100001` (RUS-{university code}-{number})
 */
export function canonicalSdmId(raw: string): string {
  const trimmed = String(raw || '').trim()
  if (!trimmed) return ''
  const generated = trimmed.match(/^rus[-_]?([a-z0-9]{2,12})[-_](\d+)$/i)
  if (generated && generated[1].toLowerCase() !== 'sdm') {
    return `rus-${generated[1].toLowerCase()}-${generated[2]}`
  }
  const bare = sdmBare(trimmed).toLowerCase()
  return bare ? `${SDM_PREFIX}${bare}` : ''
}

export function formatGeneratedSdmId(universityCode: string, sequence: number): string {
  const code = String(universityCode || 'UNI').replace(/[^A-Za-z0-9]/g, '').toLowerCase() || 'uni'
  return `rus-${code}-${sequence}`
}

export function defaultImportBranch(raw?: string | null): string {
  const value = String(raw || '').trim()
  if (!value || /^(not available|n\/?a)$/i.test(value)) return DEFAULT_IMPORT_BRANCH
  return value
}

export function defaultImportAgent(raw?: string | null): string {
  const value = String(raw || '').trim()
  if (!value || /^(not available|n\/?a)$/i.test(value)) return DEFAULT_IMPORT_AGENT
  return value
}

export function isEmailIdentifier(raw: string): boolean {
  return String(raw || '').includes('@')
}

export function isSdmIdentifier(raw: string): boolean {
  const value = String(raw || '').trim()
  if (!value || isEmailIdentifier(value)) return false
  return Boolean(sdmBare(value))
}

export function normalizePhone(raw: string): string {
  return String(raw || '').replace(/[\s\-()]/g, '')
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Mongo filter that matches canonical and legacy prefix/case variants. */
export function sdmLookupFilter(raw: string): Record<string, unknown> | null {
  const canonical = canonicalSdmId(raw)
  if (!canonical) return null
  const bare = sdmBare(canonical)
  return {
    $or: [
      { sdmId: canonical },
      { sdmId: new RegExp(`^${escapeRegex(canonical)}$`, 'i') },
      { sdmId: new RegExp(`^${escapeRegex(bare)}$`, 'i') },
      { sdmId: new RegExp(`^rus-sdm-${escapeRegex(bare)}$`, 'i') },
    ],
  }
}

export function sdmIdsMatch(left: string, right: string): boolean {
  const a = canonicalSdmId(left)
  const b = canonicalSdmId(right)
  return Boolean(a) && a === b
}

export function requestMatchesStudentDoc(requested: string, doc: Record<string, unknown> | null | undefined): boolean {
  if (!doc) return false
  if (!requested || requested === 'me') return true
  if (String(doc._id || '') === requested) return true
  return sdmIdsMatch(requested, String(doc.sdmId || ''))
}

/** Fill blank SDM IDs as rus-{universityCode}-{n}, unique against DB and this batch. */
export async function assignMissingSdmIds<T extends { sdmId: string; university: { code: string } }>(
  rows: T[],
): Promise<Array<{ index: number; sdmId: string }>> {
  const assigned: Array<{ index: number; sdmId: string }> = []
  if (rows.every((row) => row.sdmId)) return assigned

  const { Student } = await import('./models.js')
  const counters = new Map<string, number>()
  const used = new Set(rows.map((row) => row.sdmId).filter(Boolean).map((id) => id.toLowerCase()))

  async function nextId(universityCode: string): Promise<string> {
    const code = String(universityCode || 'UNI').replace(/[^A-Za-z0-9]/g, '').toLowerCase() || 'uni'
    if (!counters.has(code)) {
      const prefix = `rus-${code}-`
      const docs = await Student.find({
        sdmId: new RegExp(`^${escapeRegex(prefix)}\\d+$`, 'i'),
      }).select('sdmId').lean()
      let max = 100000
      for (const doc of docs) {
        const match = String(doc.sdmId || '').match(/(\d+)$/)
        if (match) max = Math.max(max, Number(match[1]))
      }
      counters.set(code, max)
    }
    let n = counters.get(code) || 100000
    let id = ''
    do {
      n += 1
      id = formatGeneratedSdmId(code, n)
    } while (used.has(id))
    counters.set(code, n)
    used.add(id)
    return id
  }

  for (let i = 0; i < rows.length; i++) {
    if (rows[i].sdmId) continue
    const sdmId = await nextId(rows[i].university.code)
    rows[i].sdmId = sdmId
    assigned.push({ index: i, sdmId })
  }
  return assigned
}
