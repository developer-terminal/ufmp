import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { calculateOverdue, calculateStudentFee } from './feeCalculationService.js'

const UNI = {
  years: [
    { year: 1, tuitionFee: 5000, totalFee: { usd: 5000 } },
    { year: 2, tuitionFee: 5500, totalFee: { usd: 5500 } },
  ],
}

describe('Overdue — pending + upcoming year fee', () => {
  it('one-time overdue after 10 August is pending only', () => {
    const overdue = calculateOverdue(
      { packageType: 'one-time', totalFee: 29000, paidFee: 20000, pendingFee: 9000, enrollmentYearOfStudy: 1, session: '2024-2030' },
      { asOf: new Date('2026-09-01'), university: UNI },
    )
    assert.equal(overdue, 9000)
  })

  it('year-wise overdue after rollover is pending plus upcoming year fee', () => {
    const snap = calculateStudentFee(
      {
        packageType: 'yearly',
        totalFee: 5000,
        paidFee: 3000,
        yearManualOverride: 2,
        session: '2024-2030',
        yearFees: [{ academicYear: '2024-25', combinedFixed: 5000 }],
      },
      { asOf: new Date('2026-09-01'), university: UNI },
    )
    assert.equal(snap.upcomingFee, 5500)
    assert.equal(snap.pending, 2000)
    assert.equal(snap.overdue, 7500)
    assert.equal(snap.totalDue, 5000)
  })

  it('returns 0 upcoming when billing year row already exists in yearFees', () => {
    const billingYear = '2026-27'
    const overdue = calculateOverdue(
      {
        packageType: 'yearly',
        pendingFee: 0,
        yearManualOverride: 2,
        session: '2024-2030',
        yearFees: [{ academicYear: billingYear, combinedFixed: 5500 }],
      },
      { asOf: new Date('2026-09-01'), university: UNI },
    )
    assert.equal(overdue, 0)
  })

  it('ORSMU year-wise: $500 pending + $6000 upcoming = $6500 overdue', () => {
    const orsmu = {
      feeCatalogs: [{
        session: '2025-2031',
        years: Array.from({ length: 6 }, (_, i) => ({ year: i + 1, tuitionFee: 6000, totalFee: { usd: 6000 } })),
      }],
    }
    const snap = calculateStudentFee(
      {
        packageType: 'yearly',
        universityCode: 'ORSMU',
        session: '2025-2031',
        totalFee: 6000,
        paidFee: 5500,
        pendingFee: 500,
        yearManualOverride: 2,
        yearFees: [{ academicYear: '2025-26', combinedFixed: 6000, combinedReceived: 5500, combinedPending: 500 }],
      },
      { asOf: new Date('2026-09-01'), university: orsmu },
    )
    assert.equal(snap.pendingOutstanding, 500)
    assert.equal(snap.upcomingFee, 6000)
    assert.equal(snap.overdue, 6500)
  })

  it('ORSMU one-time: overdue stays at pending $9000 after 10 August', () => {
    const orsmu = {
      feeCatalogs: [{
        session: '2026-2032',
        years: Array.from({ length: 6 }, (_, i) => ({ year: i + 1, tuitionFee: 6500, totalFee: { usd: 6500 } })),
      }],
    }
    const snap = calculateStudentFee(
      {
        packageType: 'one-time',
        universityCode: 'ORSMU',
        session: '2026-2032',
        totalFee: 29000,
        paidFee: 20000,
        pendingFee: 9000,
        yearManualOverride: 2,
      },
      { asOf: new Date('2026-09-01'), university: orsmu },
    )
    assert.equal(snap.upcomingFee, 0)
    assert.equal(snap.overdue, 9000)
  })
})
