process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = 'test-jwt-secret-value-32chars-min!!'
process.env.JWT_EXPIRES_IN = '8h'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/unused-master-import-test'
process.env.CORS_ORIGIN = 'http://localhost:5173'

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { parseMasterRows } from './masterDataImport.js'
import { resolveImportedComponentFees } from './feeAddOns.js'

const HEADER = [
  'SDM ID',
  'Student Name',
  'University Code',
  'Session',
  'Year',
  'Course',
  'Fixed',
  'Received',
  'Pending',
  'Academic Fee',
  'Mess Opted In',
  'Mess Charges',
  'Mess Received',
  'Mess Pending',
  'Admin Opted In',
  'Admin Due',
  'Admin Received',
  'Admin Pending',
  'Y1 Academic Year',
  'Y1 Tuition Fixed',
  'Y1 Tuition Received',
  'Y1 Mess Fixed',
  'Y1 Mess Received',
  'Y1 Admin Fixed',
  'Y1 Admin Received',
  'Installment 1 Amount',
  'Installment 1 Applied To',
]

function row(values: Record<string, string | number>): unknown[] {
  return HEADER.map((header) => (values[header] ?? ''))
}

describe('Master data Mess / Admin import', () => {
  it('reads opted-in, due, received, pending, year split, and installment applied-to', () => {
    const parsed = parseMasterRows([
      HEADER,
      row({
        'SDM ID': '14726',
        'Student Name': 'Ada Sharma',
        'University Code': 'MARSU',
        Session: '2024-2030',
        Year: '1',
        Course: 'MBBS',
        Fixed: 7500,
        Received: 3000,
        Pending: 4500,
        'Academic Fee': 4500,
        'Mess Opted In': 'Yes',
        'Mess Charges': 1500,
        'Mess Received': 1500,
        'Mess Pending': 0,
        'Admin Opted In': 'Yes',
        'Admin Due': 1500,
        'Admin Received': 0,
        'Admin Pending': 1500,
        'Y1 Academic Year': '2024-25',
        'Y1 Tuition Fixed': 4500,
        'Y1 Tuition Received': 1500,
        'Y1 Mess Fixed': 1500,
        'Y1 Mess Received': 1500,
        'Y1 Admin Fixed': 1500,
        'Y1 Admin Received': 0,
        'Installment 1 Amount': 1500,
        'Installment 1 Applied To': 'Mess',
      }),
    ], {})

    assert.equal(parsed.invalidRows.length, 0, parsed.invalidRows[0]?.reason)
    assert.equal(parsed.valid.length, 1)
    const student = parsed.valid[0]
    assert.equal(student.messOptedIn, true)
    assert.equal(student.messCharges, 1500)
    assert.equal(student.messReceived, 1500)
    assert.equal(student.messPending, 0)
    assert.equal(student.otacOptedIn, true)
    assert.equal(student.otac, 1500)
    assert.equal(student.otacReceived, 0)
    assert.equal(student.otacPending, 1500)
    assert.equal(student.fees.fixed, 7500)
    assert.equal(student.fees.received, 3000)
    assert.equal(student.addonUpdate, true)
    assert.equal(student.yearFees[0]?.messFixed, 1500)
    assert.equal(student.yearFees[0]?.otacFixed, 1500)
    assert.equal(String(student.installments[0]?.appliedTo || '').toLowerCase(), 'mess')
  })

  it('turns Mess/Admin off when opted in is No', () => {
    const parsed = parseMasterRows([
      HEADER,
      row({
        'SDM ID': '14727',
        'Student Name': 'No Addons',
        'University Code': 'MARSU',
        Session: '2024-2030',
        Year: '2',
        Course: 'MBBS',
        Fixed: 5500,
        Received: 0,
        Pending: 5500,
        'Mess Opted In': 'No',
        'Mess Charges': 1500,
        'Admin Opted In': 'No',
        'Admin Due': 1500,
      }),
    ], {})

    assert.equal(parsed.valid.length, 1)
    const student = parsed.valid[0]
    assert.equal(student.messOptedIn, false)
    assert.equal(student.messCharges, 0)
    assert.equal(student.otacOptedIn, false)
    assert.equal(student.otac, 0)
    assert.equal(student.addonUpdate, true)
  })

  it('does not double-count when Fixed already includes Mess + OTAC and Academic Fee is omitted', () => {
    const rowFees = resolveImportedComponentFees({
      fixed: 7500,
      received: 3000,
      messCharges: 1500,
      otac: 1500,
    })
    assert.equal(rowFees.fixed, 7500)
    assert.equal(rowFees.foldedAddOns, false)
    assert.equal(rowFees.messCharges, 1500)
    assert.equal(rowFees.otac, 1500)
  })

  it('reads grouped Fixed / Pending / Received tuition-mess-admin columns', () => {
    const header = [
      'SDM ID',
      'Student Name',
      'University Code',
      'Session',
      'Year',
      'Course',
      'Hostel Room',
      'Fixed Tuition Fee',
      'Fixed Mess Fee',
      'Fixed Admin Fee',
      'Total Fixed Fees',
      'Pending Tuition Fee',
      'Pending Mess Fee',
      'Pending Admin Fee',
      'Total Pending Fees',
      'Received Tuition Fee',
      'Received Mess Fee',
      'Received Admin Fee',
      'Total Received Fees',
      'Mess Opted In',
      'Admin Opted In',
    ]
    const parsed = parseMasterRows([
      header,
      [
        '14728',
        'Grouped Fees',
        'MARSU',
        '2024-2030',
        '1',
        'MBBS',
        '101',
        4500,
        1500,
        1500,
        7500,
        3000,
        0,
        1500,
        4500,
        1500,
        1500,
        0,
        3000,
        'Yes',
        'Yes',
      ],
    ], {})

    assert.equal(parsed.invalidRows.length, 0, parsed.invalidRows[0]?.reason)
    const student = parsed.valid[0]
    assert.equal(student.hostelRoom, '101')
    assert.equal(student.messCharges, 1500)
    assert.equal(student.otac, 1500)
    assert.equal(student.messReceived, 1500)
    assert.equal(student.otacReceived, 0)
    assert.equal(student.fees.fixed, 7500)
    assert.equal(student.fees.received, 3000)
    assert.equal(student.fees.pending, 4500)
  })
})
