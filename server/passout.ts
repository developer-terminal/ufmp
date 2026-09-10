/**
 * Passout (graduated) student lifecycle — auto on 6th-year fee completion or manual admin mark.
 */
import type { FilterQuery } from 'mongoose'
import { getEffectiveYearOfStudy } from './academicYear.js'
import { calculateStudentFee, isOneTimePackage } from './feeCalculationService.js'

export const PASSOUT_STATUS = 'Passed Out'

const BLOCKED_STATUSES = new Set(['Rusticated', 'Withdrawn'])

export function isAlreadyPassout(doc: Record<string, unknown>): boolean {
  return String(doc.status || '').trim() === PASSOUT_STATUS
}

export function isPassoutBlockedStatus(status?: string | null): boolean {
  return BLOCKED_STATUSES.has(String(status || '').trim())
}

function yearFeeRowPending(row: Record<string, unknown>): number {
  const raw = row.combinedPending
  if (raw != null && raw !== '') return Math.max(0, Number(raw) || 0)
  const fixed = Number(row.combinedFixed || row.tuitionFixed || 0) || 0
  const received = Number(row.combinedReceived || row.tuitionReceived || 0) || 0
  return Math.max(0, fixed - received)
}

/** True when study year is 6+ and all fees (including overdue) are fully settled. */
export function isPassoutEligible(doc: Record<string, unknown>): boolean {
  if (isAlreadyPassout(doc)) return false
  if (isPassoutBlockedStatus(String(doc.status || ''))) return false

  const studyYear = getEffectiveYearOfStudy(doc)
  if (studyYear < 6) return false

  const snapshot = calculateStudentFee(doc)
  if (snapshot.totalDue <= 0 || snapshot.paid <= 0) return false
  if (snapshot.pending > 0 || snapshot.overdue > 0) return false

  const yearFees = Array.isArray(doc.yearFees) ? doc.yearFees as Array<Record<string, unknown>> : []
  if (!isOneTimePackage(doc) && yearFees.length > 0) {
    const hasOutstandingYear = yearFees.some((row) => yearFeeRowPending(row) > 0)
    if (hasOutstandingYear) return false
  }

  return true
}

export type PassoutReason = 'auto' | 'manual'

export function buildPassoutPatch(
  reason: PassoutReason,
  admin?: { id?: string; name?: string },
): Record<string, unknown> {
  return {
    status: PASSOUT_STATUS,
    passedOutAt: new Date(),
    passoutReason: reason,
    passoutByAdminId: admin?.id || null,
    passoutByAdminName: admin?.name || (reason === 'auto' ? 'System' : null),
  }
}

/** Apply passout status patch (manual may force even if not fee-eligible). */
export function buildPassoutUpdate(
  doc: Record<string, unknown>,
  reason: PassoutReason,
  admin?: { id?: string; name?: string },
  options?: { force?: boolean },
): { ok: true; patch: Record<string, unknown> } | { ok: false; error: string } {
  if (isAlreadyPassout(doc)) {
    return { ok: false, error: 'Student is already marked as Passed Out.' }
  }
  if (isPassoutBlockedStatus(String(doc.status || ''))) {
    return { ok: false, error: 'Rusticated or Withdrawn students cannot be marked passout.' }
  }
  if (reason === 'auto' && !isPassoutEligible(doc)) {
    return { ok: false, error: 'Student is not eligible for automatic passout.' }
  }
  if (reason === 'manual' && !options?.force && !isPassoutEligible(doc)) {
    // Manual passout always allowed per admin request — force implied for manual API.
  }
  return { ok: true, patch: buildPassoutPatch(reason, admin) }
}

export async function maybeApplyAutoPassout(
  Student: { findByIdAndUpdate: (...args: unknown[]) => Promise<Record<string, unknown> | null> },
  doc: Record<string, unknown>,
): Promise<Record<string, unknown> | null> {
  const built = buildPassoutUpdate(doc, 'auto')
  if (!built.ok) return null
  const id = doc._id || doc.id
  if (!id) return null
  return Student.findByIdAndUpdate(
    id,
    { $set: built.patch },
    { new: true },
  )
}

/** Exclude alumni from active student lists unless passout report/filter is selected. */
export function applyPassoutListFilter(
  and: FilterQuery<any>[],
  params: { filter: string; status: string },
  isAll: (value: string) => boolean,
): void {
  if (params.filter === 'passed-out') {
    and.push({ status: PASSOUT_STATUS })
    return
  }
  if (!isAll(params.status)) return
  and.push({ status: { $ne: PASSOUT_STATUS } })
}
