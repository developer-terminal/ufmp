import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  resolveStudentCurrentDueUsd,
  resolveStudentProgramFeeUsd,
  sumCatalogYearsThroughUsd,
} from './studentProgramFee.js'

const ORSMU = {
  grandTotal: { usd: 29000 },
  years: Array.from({ length: 6 }, (_, index) => ({
    year: index + 1,
    tuitionFee: 6500,
    totalFee: { usd: 6500 },
  })),
  feeCatalogs: [{
    session: '2026-2032',
    grandTotal: { usd: 29000 },
    years: Array.from({ length: 6 }, (_, index) => ({
      year: index + 1,
      tuitionFee: 6500,
      totalFee: { usd: 6500 },
    })),
  }],
}

describe('Dashboard Total Due Fees', () => {
  it('sums catalog years 1 through B', () => {
    assert.equal(sumCatalogYearsThroughUsd(ORSMU.years, 3), 19500)
    assert.equal(sumCatalogYearsThroughUsd(ORSMU.years, 6), 39000)
  })

  it('year-wise 6-year total is current-year fee × 6', () => {
    const usd = resolveStudentProgramFeeUsd(
      { status: 'Studying', packageType: 'yearly', session: '2026-2032', yearManualOverride: 3 },
      ORSMU,
    )
    assert.equal(usd, 39000)
  })

  it('package 6-year total stays the package amount', () => {
    const usd = resolveStudentProgramFeeUsd(
      { status: 'Studying', packageType: 'one-time', session: '2026-2032' },
      ORSMU,
    )
    assert.equal(usd, 29000)
  })

  it('current year due is this study year only, not accumulated billed', () => {
    const due = resolveStudentCurrentDueUsd(
      { status: 'Studying', packageType: 'yearly', session: '2026-2032', yearManualOverride: 3 },
      ORSMU,
      19500,
    )
    assert.equal(due, 6500)
  })

  it('rusticated in 3rd year keeps years 1–3 on the program total', () => {
    const usd = resolveStudentProgramFeeUsd(
      { status: 'Rusticated', packageType: 'yearly', session: '2026-2032', yearManualOverride: 3 },
      ORSMU,
    )
    assert.equal(usd, 19500)
  })

  it('rusticated package student also keeps only years 1..B', () => {
    const usd = resolveStudentProgramFeeUsd(
      { status: 'Rusticated', packageType: 'one-time', session: '2026-2032', yearManualOverride: 3 },
      ORSMU,
    )
    assert.equal(usd, 19500)
  })
})
