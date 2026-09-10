import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { canonicalSdmId, isSdmIdentifier, isEmailIdentifier, sdmIdsMatch, normalizePhone } from './sdmId.js'

describe('SDM ID normalization', () => {
  it('normalizes prefix, case, and bare numeric ids the same way', () => {
    assert.equal(canonicalSdmId('rus-sdm-123'), 'rus-sdm-123')
    assert.equal(canonicalSdmId('RUS-SDM-123'), 'rus-sdm-123')
    assert.equal(canonicalSdmId('123'), 'rus-sdm-123')
    assert.equal(canonicalSdmId(' 14726 '), 'rus-sdm-14726')
    assert.equal(canonicalSdmId(''), '')
    assert.equal(canonicalSdmId('RUS-MARSU-100001'), 'rus-marsu-100001')
    assert.equal(canonicalSdmId('rus-lau-42'), 'rus-lau-42')
  })

  it('treats equivalent SDM forms as the same identity', () => {
    assert.equal(sdmIdsMatch('123', 'RUS-SDM-123'), true)
    assert.equal(sdmIdsMatch('rus-sdm-123', '124'), false)
  })

  it('distinguishes SDM identifiers from emails', () => {
    assert.equal(isSdmIdentifier('14726'), true)
    assert.equal(isSdmIdentifier('rus-sdm-14726'), true)
    assert.equal(isSdmIdentifier('admin@ruseducation.in'), false)
    assert.equal(isEmailIdentifier('admin@ruseducation.in'), true)
  })

  it('normalizes phone numbers for comparison', () => {
    assert.equal(normalizePhone('+91 98765 10023'), '+919876510023')
    assert.equal(normalizePhone('98765-10023'), '9876510023')
    assert.equal(normalizePhone(''), '')
  })
})
