import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildStoredFeePatch,
  calcPaidFromInstallments,
  computeStudentFeeTotals,
  feesAreConsistent,
  normalizeInstallments,
  reconcileStudentFees,
  storedFeeTotals,
  validateInstallmentRows,
  validateFeeAmounts,
} from './feeModel.js'

describe('Phase 5 fee model', () => {
  it('calculates pending as fixed minus received', () => {
    const totals = computeStudentFeeTotals({
      totalFee: 1000,
      paidFee: 400,
      currency: 'USD',
    })
    assert.equal(totals.fixed, 1000)
    assert.equal(totals.received, 400)
    assert.equal(totals.pending, 600)
    assert.equal(totals.paymentStatus, 'partial')
  })

  it('sums multiple successful installments', () => {
    const installments = normalizeInstallments([
      { installmentNo: 1, amountUsd: 300, status: 'success' },
      { installmentNo: 2, amountUsd: 200, status: 'success' },
      { installmentNo: 3, amountUsd: 50, status: 'failed' },
    ], 'USD')
    assert.equal(calcPaidFromInstallments(installments, 'USD'), 500)
    const totals = computeStudentFeeTotals(
      { totalFee: 1000, currency: 'USD' },
      { paymentHistory: installments as unknown as Array<Record<string, unknown>> },
    )
    assert.equal(totals.received, 500)
    assert.equal(totals.pending, 500)
  })

  it('handles partial payment and overpayment', () => {
    const partial = computeStudentFeeTotals({ totalFee: 1000, paidFee: 250, currency: 'USD' })
    assert.equal(partial.pending, 750)

    const over = computeStudentFeeTotals({ totalFee: 1000, paidFee: 1200, currency: 'USD' })
    assert.equal(over.pending, -200)
    assert.equal(over.paymentStatus, 'paid')
  })

  it('uses stored scalars for API totals so list and detail agree', () => {
    const doc = {
      totalFee: 1000,
      paidFee: 300,
      pendingFee: 700,
      currency: 'USD',
      installments: [{ installmentNo: 1, amountUsd: 500, status: 'success' }],
    }
    const stored = storedFeeTotals(doc)
    assert.equal(stored.received, 300)
    assert.equal(stored.pending, 700)

    const calculated = computeStudentFeeTotals(doc)
    assert.equal(calculated.received, 500)
    assert.notEqual(stored.received, calculated.received)
  })

  it('detects inconsistent stored values', () => {
    const doc = {
      _id: 'abc',
      sdmId: 'rus-sdm-1',
      name: 'Test',
      totalFee: 1000,
      paidFee: 100,
      pendingFee: 900,
      currency: 'USD',
      installments: [{ installmentNo: 1, amountUsd: 400, status: 'success' }],
    }
    assert.equal(feesAreConsistent(doc), false)
    const row = reconcileStudentFees(doc)
    assert.equal(row.calculatedPaidFee, 400)
    assert.equal(row.paidDiff, 300)
  })

  it('rejects negative installment amounts', () => {
    const validation = validateInstallmentRows([
      { installmentNo: 1, amountUsd: -100, status: 'success' },
    ])
    assert.equal(validation.ok, false)
    if (!validation.ok) assert.equal(validation.code, 'INVALID_INSTALLMENT_AMOUNT')
  })

  it('buildStoredFeePatch mirrors compute totals', () => {
    const totals = computeStudentFeeTotals({
      totalFee: 800,
      paidFee: 200,
      currency: 'INR',
      installments: [{ installmentNo: 1, amount: 200, inrAmount: 200, status: 'success' }],
    })
    const patch = buildStoredFeePatch(totals)
    assert.equal(patch.totalFee, 800)
    assert.equal(patch.paidFee, 200)
    assert.equal(patch.pendingFee, 600)
  })
})
