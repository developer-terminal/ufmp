import type { Model } from 'mongoose'
import { canonicalSdmId } from './sdmId.js'

export type DuplicateSdmGroup = {
  canonicalSdmId: string
  count: number
  records: Array<{
    id: string
    sdmId: string
    name: string
    universityCode: string
    university: string
    email: string
    phone: string
  }>
}

export type SdmAuditResult = {
  totalStudents: number
  missingSdmId: number
  uniqueCanonical: number
  duplicateGroups: DuplicateSdmGroup[]
  uniqueRewrites: Array<{ id: string; from: string; to: string }>
}

function studentLabel(doc: Record<string, unknown>) {
  return {
    id: String(doc._id || ''),
    sdmId: String(doc.sdmId || ''),
    name: String(doc.name || doc.studentName || ''),
    universityCode: String(doc.universityCode || ''),
    university: String(doc.university || ''),
    email: String(doc.email || ''),
    phone: String(doc.phone || doc.contact || ''),
  }
}

export async function auditStudentSdmIds(Student: Model<any>): Promise<SdmAuditResult> {
  const docs = await Student.find({}).select('_id sdmId name studentName universityCode university email phone contact').lean()
  const groups = new Map<string, Array<Record<string, unknown>>>()
  let missingSdmId = 0
  const uniqueRewrites: SdmAuditResult['uniqueRewrites'] = []

  for (const doc of docs) {
    const canonical = canonicalSdmId(String(doc.sdmId || ''))
    if (!canonical) {
      missingSdmId += 1
      continue
    }
    const list = groups.get(canonical) || []
    list.push(doc as Record<string, unknown>)
    groups.set(canonical, list)
    if (String(doc.sdmId || '') !== canonical) {
      uniqueRewrites.push({ id: String(doc._id), from: String(doc.sdmId || ''), to: canonical })
    }
  }

  const duplicateGroups: DuplicateSdmGroup[] = []
  for (const [canonical, records] of groups) {
    if (records.length < 2) continue
    duplicateGroups.push({
      canonicalSdmId: canonical,
      count: records.length,
      records: records.map(studentLabel),
    })
  }

  duplicateGroups.sort((a, b) => b.count - a.count || a.canonicalSdmId.localeCompare(b.canonicalSdmId))

  const duplicateIds = new Set(duplicateGroups.flatMap((group) => group.records.map((row) => row.id)))

  return {
    totalStudents: docs.length,
    missingSdmId,
    uniqueCanonical: groups.size,
    duplicateGroups,
    uniqueRewrites: uniqueRewrites.filter((row) => !duplicateIds.has(row.id)),
  }
}

/** Rewrite unique (non-duplicate) SDM values to canonical form. Never deletes records. */
export async function applyCanonicalSdmIds(Student: Model<any>, audit = auditStudentSdmIds) {
  const result = await audit(Student)
  let updated = 0
  for (const row of result.uniqueRewrites) {
    await Student.updateOne({ _id: row.id }, { $set: { sdmId: row.to } })
    updated += 1
  }
  return { ...result, updated }
}
