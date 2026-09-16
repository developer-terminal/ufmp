import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  canonicalAdmissionSession,
  isAdmissionBatchSession,
  parseSessionYears,
} from './academicYear.js'

const asOf = new Date(2026, 8, 16) // 16 Sep 2026 — after 10 Aug rollover

describe('canonicalAdmissionSession', () => {
  it('keeps a 6-year admission batch', () => {
    assert.equal(canonicalAdmissionSession('2026-2032', 1, { asOf }), '2026-2032')
    assert.equal(canonicalAdmissionSession('2024-2030', 3, { asOf }), '2024-2030')
  })

  it('maps billing-year session 2026-2027 onto the intake batch from year of study', () => {
    assert.equal(canonicalAdmissionSession('2026-2027', 1, { asOf }), '2026-2032')
    assert.equal(canonicalAdmissionSession('2026-2027', 2, { asOf }), '2025-2031')
    assert.equal(canonicalAdmissionSession('2026-2027', 3, { asOf }), '2024-2030')
    assert.equal(canonicalAdmissionSession('2026-2027', 4, { asOf }), '2023-2029')
    assert.equal(canonicalAdmissionSession('2026-2027', 5, { asOf }), '2022-2028')
    assert.equal(canonicalAdmissionSession('2026-2027', 6, { asOf }), '2021-2027')
  })

  it('treats 2026-27 as a billing year, not a 6-year batch', () => {
    assert.equal(canonicalAdmissionSession('2026-27', 3, { asOf }), '2024-2030')
    assert.equal(isAdmissionBatchSession('2026-27'), false)
    assert.equal(isAdmissionBatchSession('2026-2027'), false)
    assert.equal(isAdmissionBatchSession('2024-2030'), true)
  })

  it('parses 2-digit end years', () => {
    assert.deepEqual(parseSessionYears('2026-27'), { start: 2026, end: 2027 })
    assert.deepEqual(parseSessionYears('2026-32'), { start: 2026, end: 2032 })
  })
})
