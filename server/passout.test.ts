import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  isPassoutEligible,
  buildPassoutUpdate,
  PASSOUT_STATUS,
} from './passout.js'

describe('Passout eligibility', () => {
  it('eligible when year 6, fees fully paid, no overdue', () => {
    const doc = {
      status: 'Studying',
      session: '2020-2026',
      enrollmentYearOfStudy: 1,
      currentYearOfStudy: 6,
      packageType: 'yearly',
      totalFee: 60000,
      paidFee: 60000,
      pendingFee: 0,
      overdueFee: 0,
      yearFees: [
        { academicYear: '2025-26', combinedFixed: 10000, combinedReceived: 10000, combinedPending: 0 },
      ],
    }
    assert.equal(isPassoutEligible(doc), true)
  })

  it('not eligible when pending remains', () => {
    const doc = {
      status: 'Studying',
      currentYearOfStudy: 6,
      totalFee: 60000,
      paidFee: 50000,
      pendingFee: 10000,
      overdueFee: 0,
    }
    assert.equal(isPassoutEligible(doc), false)
  })

  it('not eligible before year 6', () => {
    const doc = {
      status: 'Studying',
      currentYearOfStudy: 5,
      totalFee: 50000,
      paidFee: 50000,
      pendingFee: 0,
    }
    assert.equal(isPassoutEligible(doc), false)
  })

  it('manual passout allowed even with pending when forced', () => {
    const doc = {
      status: 'Studying',
      currentYearOfStudy: 4,
      totalFee: 40000,
      paidFee: 30000,
      pendingFee: 10000,
    }
    const built = buildPassoutUpdate(doc, 'manual', { id: 'a1', name: 'Admin' }, { force: true })
    assert.equal(built.ok, true)
    if (built.ok) {
      assert.equal(built.patch.status, PASSOUT_STATUS)
      assert.equal(built.patch.passoutReason, 'manual')
    }
  })

  it('blocks rusticated students', () => {
    const doc = {
      status: 'Rusticated',
      currentYearOfStudy: 6,
      totalFee: 60000,
      paidFee: 60000,
      pendingFee: 0,
    }
    const built = buildPassoutUpdate(doc, 'manual', undefined, { force: true })
    assert.equal(built.ok, false)
  })
})
