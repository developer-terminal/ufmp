import { Student, ActivityLog } from './models.js'
import {
  calculateAutoYearOfStudy,
  formatStudyYearLabel,
  getAcademicReferenceYear,
  getBillingAcademicYearLabel,
} from './academicYear.js'
import { calculateStudentFee, isOneTimePackage } from './feeCalculationService.js'

/**
 * Persist auto year progression for students without a manual override.
 * When study year increases after 10 August, append university fee for that year
 * into yearFees and add it to Fixed / Pending.
 */
export async function ensureAcademicYearProgression(): Promise<{
  scanned: number
  updated: number
  feesApplied: number
}> {
  const students = await Student.find({
    $or: [
      { yearManualOverride: null },
      { yearManualOverride: { $exists: false } },
      { yearManualOverride: 0 },
    ],
  })

  let updated = 0
  let feesApplied = 0
  const stamp = String(getAcademicReferenceYear())
  const billingYear = getBillingAcademicYearLabel()

  for (const doc of students) {
    const plain = doc.toObject() as Record<string, unknown>
    const enrollment = Number(plain.enrollmentYearOfStudy) || 1
    const nextYear = calculateAutoYearOfStudy({
      session: String(plain.session || ''),
      enrollmentYearOfStudy: enrollment,
    })
    const label = formatStudyYearLabel(nextYear)
    const current = Number(plain.currentYearOfStudy) || 0
    const yearIncreased = nextYear > current && current > 0

    if (current === nextYear && plain.course === label && plain.yearOfStudy === label) {
      if (!plain.enrollmentYearOfStudy) {
        await Student.updateOne(
          { _id: doc._id },
          { $set: { enrollmentYearOfStudy: 1, yearLastAutoAdvancedOn: stamp } },
        )
        updated++
      }
      continue
    }

    const $set: Record<string, unknown> = {
      enrollmentYearOfStudy: enrollment,
      currentYearOfStudy: nextYear,
      yearOfStudy: label,
      course: label,
      yearLastAutoAdvancedOn: stamp,
    }

    if (yearIncreased || (current === 0 && nextYear >= 1)) {
      const shouldAddFee = yearIncreased
      if (shouldAddFee) {
        if (isOneTimePackage(plain)) {
          // One-time/package: no automatic next-year fee on rollover.
        } else {
          // Year-wise: keep Total Due unchanged; surface upcoming fee as Overdue only.
          const draft = { ...plain, ...$set }
          const snapshot = calculateStudentFee(draft)
          $set.overdueFee = snapshot.upcomingFee
          $set.paymentStatus = snapshot.paymentStatus
          feesApplied++
          await ActivityLog.create({
            id: `act-${Date.now()}-${String(doc._id).slice(-4)}`,
            adminName: 'System',
            adminEmail: 'system@feeflow.local',
            action: 'OVERDUE_FEE_SYNC',
            description: `Auto year advance → ${label}: upcoming fee $${snapshot.upcomingFee} (overdue $${snapshot.overdue}, Total Due unchanged at $${snapshot.totalDue}) for ${plain.name || plain.studentName || doc._id}`,
            timestamp: new Date().toISOString(),
          }).catch(() => undefined)
        }
      }
    }

    await Student.updateOne({ _id: doc._id }, { $set })
    updated++
  }

  return { scanned: students.length, updated, feesApplied }
}
