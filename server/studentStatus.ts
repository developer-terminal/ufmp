export const STUDYING_STATUS = 'Studying'
export const RUSTICATED_STATUS = 'Rusticated'
export const PASSOUT_STATUS = 'Passed Out'

export const ACADEMIC_MARK_STATUSES = [STUDYING_STATUS, RUSTICATED_STATUS] as const
export type AcademicMarkStatus = (typeof ACADEMIC_MARK_STATUSES)[number]

export function normalizeAcademicStatus(status?: string | null): string {
  const value = String(status || STUDYING_STATUS).trim()
  return value || STUDYING_STATUS
}

export function isAcademicMarkStatus(status: string): status is AcademicMarkStatus {
  return (ACADEMIC_MARK_STATUSES as readonly string[]).includes(status)
}

export function buildAcademicStatusUpdate(
  doc: Record<string, unknown>,
  nextStatusRaw: string,
): { ok: true; patch: { status: AcademicMarkStatus } } | { ok: false; error: string } {
  const nextStatus = String(nextStatusRaw || '').trim()
  if (!isAcademicMarkStatus(nextStatus)) {
    return { ok: false, error: 'Status must be Studying or Rusticated.' }
  }

  const current = normalizeAcademicStatus(String(doc.status || ''))
  if (current === PASSOUT_STATUS) {
    return { ok: false, error: 'Passed Out students cannot be re-marked from this page.' }
  }
  if (current === nextStatus) {
    return { ok: false, error: `Student is already marked as ${nextStatus}.` }
  }

  return { ok: true, patch: { status: nextStatus } }
}
