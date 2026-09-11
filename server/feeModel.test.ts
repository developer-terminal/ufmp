import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildStoredFeePatch,
  calcPaidFromInstallments,
  computeStudentFeeTotals,
  feesAreConsistent,
  convertSheetInstallmentToUsd,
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

  it('converts INR installment amounts using the row conversion rate', () => {
    const installments = normalizeInstallments([
      {
        installmentNo: 1,
        amount: 191500,
        amountUsd: 191500,
        inrAmount: 18671250,
        rate: 97.5,
        status: 'success',
      },
    ], 'USD')
    assert.equal(installments[0].inrAmount, 191500)
    assert.equal(installments[0].amountUsd, 1964.1)
    assert.equal(calcPaidFromInstallments(installments, 'USD'), 1964.1)

    const totals = computeStudentFeeTotals({
      totalFee: 2020,
      paidFee: 1965,
      currency: 'USD',
      installments: [{
        installmentNo: 1,
        amount: 191500,
        amountUsd: 191500,
        rate: 97.5,
        status: 'success',
      }],
    })
    assert.equal(totals.received, 1964)
    assert.equal(totals.pending, 56)

    const usdNative = normalizeInstallments([
      { installmentNo: 1, amount: 1965, amountUsd: 1965, rate: 97.5, status: 'success' },
    ], 'USD')
    assert.equal(usdNative[0].amountUsd, 1965)

    const smallerInr = normalizeInstallments([
      { installmentNo: 1, amount: 49002.6, amountUsd: 49002.6, rate: 98, status: 'success' },
    ], 'USD', { totalDue: 5000 })
    assert.equal(smallerInr[0].amountUsd, 500.03)

    const packageUsd = normalizeInstallments([
      { installmentNo: 1, amount: 23000, amountUsd: 23000, rate: 98.5, status: 'success' },
    ], 'USD', { totalDue: 23000 })
    assert.equal(packageUsd[0].amountUsd, 23000)
  })

  it('converts every sheet INR installment with a rate, including amounts under 1 lakh', () => {
    const small = convertSheetInstallmentToUsd({ amount: 5000, rate: 98.5 })
    assert.equal(small.inrAmount, 5000)
    assert.equal(small.amountUsd, 50.76)

    const mid = convertSheetInstallmentToUsd({ amount: 20000, amountUsd: 20000, rate: 97.43 })
    assert.equal(mid.inrAmount, 20000)
    assert.equal(mid.amountUsd, 205.28)

    const large = convertSheetInstallmentToUsd({ amount: 191500, amountUsd: 191500, rate: 97.5 })
    assert.equal(large.inrAmount, 191500)
    assert.equal(large.amountUsd, 1964.1)

    const again = convertSheetInstallmentToUsd(large)
    assert.equal(again.amountUsd, 1964.1)

    const fromSheet = normalizeInstallments([
      { installmentNo: 1, amount: 5000, rate: 98.5, status: 'success' },
    ], 'USD', { sheetAmountsAreInr: true })
    assert.equal(fromSheet[0].inrAmount, 5000)
    assert.equal(fromSheet[0].amountUsd, 50.76)
  })
})
