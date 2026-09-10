import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildAcademicStatusUpdate,
  RUSTICATED_STATUS,
  STUDYING_STATUS,
} from './studentStatus.js'

describe('Academic status marking', () => {
  it('marks a studying student as rusticated', () => {
    const built = buildAcademicStatusUpdate({ status: STUDYING_STATUS }, RUSTICATED_STATUS)
    assert.equal(built.ok, true)
    if (built.ok) assert.equal(built.patch.status, RUSTICATED_STATUS)
  })

  it('restores rusticated student to studying', () => {
    const built = buildAcademicStatusUpdate({ status: RUSTICATED_STATUS }, STUDYING_STATUS)
    assert.equal(built.ok, true)
    if (built.ok) assert.equal(built.patch.status, STUDYING_STATUS)
  })

  it('rejects the same status', () => {
    const built = buildAcademicStatusUpdate({ status: RUSTICATED_STATUS }, RUSTICATED_STATUS)
    assert.equal(built.ok, false)
  })

  it('rejects passed out students', () => {
    const built = buildAcademicStatusUpdate({ status: 'Passed Out' }, RUSTICATED_STATUS)
    assert.equal(built.ok, false)
  })

  it('rejects withdrawn and passout as mark targets', () => {
    assert.equal(buildAcademicStatusUpdate({ status: STUDYING_STATUS }, 'Withdrawn').ok, false)
    assert.equal(buildAcademicStatusUpdate({ status: STUDYING_STATUS }, 'Passed Out').ok, false)
  })
})
