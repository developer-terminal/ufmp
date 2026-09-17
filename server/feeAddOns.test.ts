import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { calculateExcess } from './feeCalc.js'
import {
  DEFAULT_MESS_USD,
  DEFAULT_OTAC_USD,
  composeFromSheetComponents,
  resolveComponentReceived,
  resolveImportedComponentFees,
  resolveTuitionReceived,
} from './feeAddOns.js'

describe('Mess + OTAC import totals', () => {
  it('Pskov current year: $4500 tuition + $1500 mess + $1500 OTAC, paid $7500 is not excess', () => {
    const row = resolveImportedComponentFees({
      fixed: 4500,
      received: 7500,
      sheetPending: 0,
      academicFee: 4500,
      messCharges: 1500,
      otac: 1500,
      yearOfStudy: 1,
      session: '2026-2032',
    })
    assert.equal(row.fixed, 7500)
    assert.equal(row.received, 7500)
    assert.equal(row.pending, 0)
    assert.equal(calculateExcess(row.pending), 0)
    assert.equal(row.academicFee, 4500)
    assert.equal(row.messCharges, DEFAULT_MESS_USD)
    assert.equal(row.otac, DEFAULT_OTAC_USD)
    assert.equal(row.foldedAddOns, true)
  })

  it('infers year-1 2026 add-ons when columns are empty but Received is tuition+$3000', () => {
    const row = resolveImportedComponentFees({
      fixed: 4500,
      received: 7500,
      sheetPending: -3000,
      yearOfStudy: 1,
      session: '2026-2027',
    })
    assert.equal(row.fixed, 7500)
    assert.equal(row.pending, 0)
    assert.equal(calculateExcess(row.pending), 0)
    assert.equal(row.messOptedIn, true)
    assert.equal(row.otacOptedIn, true)
  })

  it('does not change older tuition-only rows with matching pending', () => {
    const row = resolveImportedComponentFees({
      fixed: 4000,
      received: 4000,
      sheetPending: 0,
      yearOfStudy: 2,
      session: '2025-2031',
    })
    assert.equal(row.fixed, 4000)
    assert.equal(row.pending, 0)
    assert.equal(row.messOptedIn, false)
    assert.equal(row.foldedAddOns, false)
  })

  it('keeps signed excess on old imported credits', () => {
    const row = resolveImportedComponentFees({
      fixed: -232,
      received: 0,
      sheetPending: -232,
      yearOfStudy: 3,
      session: '2023-2029',
    })
    assert.equal(row.fixed, -232)
    assert.equal(row.pending, -232)
    assert.equal(calculateExcess(row.pending), 232)
    assert.equal(row.foldedAddOns, false)
  })

  it('does not double-count when Fixed already includes mess + OTAC', () => {
    const row = resolveImportedComponentFees({
      fixed: 7500,
      received: 7500,
      sheetPending: 0,
      academicFee: 4500,
      messCharges: 1500,
      otac: 1500,
    })
    assert.equal(row.fixed, 7500)
    assert.equal(row.pending, 0)
    assert.equal(row.foldedAddOns, false)
  })

  it('waterfalls untagged $7500 onto mess, OTAC, then tuition', () => {
    const split = resolveComponentReceived({
      totalReceived: 7500,
      messDue: 1500,
      otacDue: 1500,
      installments: [{ amountUsd: 7500, status: 'success' }],
    })
    assert.deepEqual(split, { mess: 1500, otac: 1500, tuition: 4500 })
  })

  it('Pskov sheet columns: DADI mess paid $750 leaves mess pending $750', () => {
    const row = composeFromSheetComponents({
      tuitionDue: 4500,
      hostelDue: 0,
      messDue: 1500,
      otacDue: 1500,
      tuitionPaid: 4500,
      hostelPaid: 0,
      messPaid: 750,
      otacPaid: 1500,
      totalReceived: 6750,
      sheetPending: 750,
    })
    assert.equal(row.fixed, 7500)
    assert.equal(row.received, 6750)
    assert.equal(row.pending, 750)
    assert.equal(row.academicFee, 4500)
    assert.equal(row.messReceived, 750)
    assert.equal(row.messPending, 750)
    assert.equal(row.otacReceived, 1500)
    assert.equal(row.otacPending, 0)
    assert.equal(row.sheetPaidSplit, true)
  })

  it('Pskov package: SWARAJ $20,000 tuition due, $10,000 tuition paid', () => {
    const row = composeFromSheetComponents({
      tuitionDue: 20000,
      messDue: 1500,
      otacDue: 1500,
      tuitionPaid: 10000,
      messPaid: 1500,
      otacPaid: 1500,
      totalReceived: 13000,
      sheetPending: 10000,
    })
    assert.equal(row.fixed, 23000)
    assert.equal(row.received, 13000)
    assert.equal(row.pending, 10000)
    assert.equal(row.academicFee, 20000)
    assert.equal(row.tuitionReceived, 10000)
  })

  it('Pskov excess: PRAPHUL tuition paid $4,515', () => {
    const row = composeFromSheetComponents({
      tuitionDue: 4500,
      messDue: 1500,
      otacDue: 1500,
      tuitionPaid: 4515,
      messPaid: 1500,
      otacPaid: 1500,
      totalReceived: 7515,
      sheetPending: -15,
    })
    assert.equal(row.fixed, 7500)
    assert.equal(row.received, 7515)
    assert.equal(row.pending, -15)
    assert.equal(row.tuitionReceived, 4515)
    assert.equal(calculateExcess(row.pending), 15)
  })

  it('lifts Total Received when Tuition+Mess+Admin received is higher (template undersum)', () => {
    const row = composeFromSheetComponents({
      tuitionDue: 4500,
      messDue: 1500,
      otacDue: 1500,
      tuitionPaid: 4500,
      messPaid: 1500,
      otacPaid: 1500,
      totalReceived: 4500,
      sheetPending: 0,
    })
    assert.equal(row.fixed, 7500)
    assert.equal(row.received, 7500)
    assert.equal(row.pending, 0)
    assert.equal(row.tuitionReceived, 4500)
    assert.equal(row.messReceived, 1500)
    assert.equal(row.otacReceived, 1500)
  })

  it('uses stored tuition received instead of Total Received minus Mess/Admin', () => {
    assert.equal(resolveTuitionReceived({
      tuitionReceived: 4500,
      paidFee: 4500,
      messReceived: 1500,
      otacReceived: 1500,
    }), 4500)
  })

  it('falls back to year-fee tuition received when the top-level field is missing', () => {
    assert.equal(resolveTuitionReceived({
      paidFee: 4500,
      messReceived: 1500,
      otacReceived: 1500,
      yearFees: [{ tuitionReceived: 4500 }],
    }), 4500)
  })
})
