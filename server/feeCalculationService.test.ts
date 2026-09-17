import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  calculateExcess,
  calculateOverdue,
  calculatePendingOutstanding,
  calculateStudentFee,
  isOneTimePackage,
  lookupUniversityYearFee,
  resolveFeeMode,
  splitPendingByComponents,
} from './feeCalculationService.js'
import { convertCurrency, toInr, fromInr } from './currencyConversion.js'
import { EXCHANGE_RATES } from './exchangeRates.js'
import { calculatePending } from './feeCalc.js'

const UNI = {
  years: [
    { year: 1, tuitionFee: 5000, totalFee: { usd: 5000 } },
    { year: 2, tuitionFee: 5500, totalFee: { usd: 5500 } },
  ],
}

describe('FeeCalculationService — core formulas', () => {
  it('Test 1 — normal student pending', () => {
    const snap = calculateStudentFee({ totalFee: 10000, paidFee: 6000, currency: 'USD' })
    assert.equal(snap.totalDue, 10000)
    assert.equal(snap.paid, 6000)
    assert.equal(snap.pending, 4000)
    assert.equal(snap.excess, 0)
  })

  it('Test 2 — fully paid', () => {
    const snap = calculateStudentFee({ totalFee: 10000, paidFee: 10000, currency: 'USD' })
    assert.equal(snap.pending, 0)
    assert.equal(snap.excess, 0)
  })

  it('Test 3 — overpaid excess', () => {
    const snap = calculateStudentFee({ totalFee: 10000, paidFee: 12000, currency: 'USD' })
    assert.equal(snap.pending, -2000)
    assert.equal(snap.excess, 2000)
    assert.equal(calculatePendingOutstanding(snap.pending), 0)
  })

  it('overpayment split: applied stays on due, extra is excess', async () => {
    const { splitAppliedPaidAndExcess, calculatePending } = await import('./feeCalc.js')
    const split = splitAppliedPaidAndExcess(500, 600)
    assert.equal(split.appliedPaid, 500)
    assert.equal(split.excess, 100)
    assert.equal(split.paidGross, 600)
    assert.equal(calculatePending(500, 600), -100)
    const snap = calculateStudentFee({ totalFee: 500, paidFee: 600, currency: 'USD' })
    assert.equal(snap.pending, -100)
    assert.equal(snap.excess, 100)
    assert.equal(snap.paid, 600)
  })

  it('Test 4 — zero payment', () => {
    const snap = calculateStudentFee({ totalFee: 10000, paidFee: 0, currency: 'USD' })
    assert.equal(snap.pending, 10000)
    assert.equal(snap.pendingOutstanding, 10000)
  })

  it('pending = totalDue - paid always', () => {
    assert.equal(calculatePending(5000, 5500), -500)
    assert.equal(calculateExcess(-500), 500)
  })

  it('excess is the absolute value of a negative pending fee', () => {
    assert.equal(calculateExcess(-432), 432)
    assert.equal(calculateExcess(-5432), 5432)
    assert.equal(calculateExcess(5000), 0)
    assert.equal(calculateExcess(0), 0)
  })
})

describe('FeeCalculationService — fee mode (overdue disabled)', () => {
  it('Test 6 — overdue is not applied; pending stays pending', () => {
    const doc = {
      packageType: 'one-time',
      totalFee: 20000,
      paidFee: 10000,
      pendingFee: 10000,
      currentYearOfStudy: 2,
      enrollmentYearOfStudy: 1,
      session: '2024-2030',
    }
    assert.equal(isOneTimePackage(doc), true)
    assert.equal(resolveFeeMode(doc), 'one-time')
    const overdue = calculateOverdue(doc, {
      asOf: new Date('2026-09-01'),
      university: UNI,
    })
    assert.equal(overdue, 0)
  })

  it('Test 5 — year-wise rollover keeps pending; overdue stays 0', () => {
    const doc = {
      packageType: 'yearly',
      totalFee: 5000,
      paidFee: 3000,
      pendingFee: 2000,
      yearManualOverride: 2,
      session: '2024-2030',
      yearFees: [{ academicYear: '2024-25', combinedFixed: 5000, combinedReceived: 3000, combinedPending: 2000 }],
    }
    const snap = calculateStudentFee(doc, {
      asOf: new Date('2026-09-01'),
      university: UNI,
    })
    assert.equal(snap.totalDue, 5000)
    assert.equal(snap.paid, 3000)
    assert.equal(snap.pending, 2000)
    assert.equal(snap.upcomingFee, 5500)
    assert.equal(snap.overdue, 0)
  })

  it('year 1 student has zero overdue before advancing', () => {
    const doc = {
      packageType: 'yearly',
      totalFee: 5000,
      paidFee: 0,
      enrollmentYearOfStudy: 1,
      session: '2025-2031',
    }
    const overdue = calculateOverdue(doc, {
      asOf: new Date('2025-06-01'),
      university: UNI,
    })
    assert.equal(overdue, 0)
  })

  it('lookupUniversityYearFee reads configured year amounts', () => {
    assert.equal(lookupUniversityYearFee(UNI, 1), 5000)
    assert.equal(lookupUniversityYearFee(UNI, 2), 5500)
  })
})

describe('FeeCalculationService — pending component split', () => {
  it('split sums to pending outstanding using totalDue base', () => {
    const snap = calculateStudentFee({
      totalFee: 10000,
      paidFee: 6000,
      academicFee: 8000,
      hostelFee: 1500,
      messFee: 500,
      currency: 'USD',
    })
    const parts = splitPendingByComponents(snap)
    assert.equal(parts.tuition + parts.hostel + parts.mess + parts.other, snap.pendingOutstanding)
  })
})

describe('Currency conversion', () => {
  it('Test 7 — USD → INR', () => {
    assert.equal(toInr(100, 'USD'), 9850)
  })

  it('Test 8 — INR → USD', () => {
    assert.equal(fromInr(9850, 'USD'), 100)
  })

  it('Test 9 — RUB → INR', () => {
    assert.equal(toInr(10000, 'RUB'), 17000)
  })

  it('Test 10 — INR → RUB', () => {
    assert.equal(fromInr(17000, 'RUB'), 10000)
  })

  it('Test 11 — USD → RUB', () => {
    const rub = convertCurrency(100, 'USD', 'RUB')
    assert.ok(Math.abs(rub - 5794.1176) < 0.01)
  })

  it('Test 12 — RUB → USD', () => {
    const usd = convertCurrency(5000, 'RUB', 'USD')
    assert.ok(Math.abs(usd - 86.2944) < 0.01)
  })

  it('uses configured default rates', () => {
    assert.equal(EXCHANGE_RATES.USD_TO_INR, 98.5)
    assert.equal(EXCHANGE_RATES.RUB_TO_INR, 1.7)
  })
})
