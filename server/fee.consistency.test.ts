process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = 'test-jwt-secret-value-32chars-min!!'
process.env.JWT_EXPIRES_IN = '8h'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/unused-fee-consistency-test'
process.env.CORS_ORIGIN = 'http://localhost:5173'
process.env.PORT = '4013'

import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import type { Express } from 'express'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { MongoMemoryReplSet } from 'mongodb-memory-server'

type JsonResult = { status: number; data: Record<string, unknown> }
type TokenSigner = (userId: string, tokenVersion: number, expiresIn?: string) => string

const PASSWORD = 'password12ab'

async function json(
  port: number,
  method: string,
  path: string,
  opts: { token?: string; body?: unknown } = {},
): Promise<JsonResult> {
  const headers: Record<string, string> = {}
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json'
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`
  const response = await fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  })
  const data = await response.json().catch(() => ({})) as Record<string, unknown>
  return { status: response.status, data }
}

function studentFees(data: Record<string, unknown>) {
  return {
    totalFee: Number(data.totalFee || 0),
    paidFee: Number(data.paidFee || 0),
    pendingFee: Number(data.pendingFee || 0),
  }
}

describe('Phase 5 fee calculation consistency', { timeout: 120_000 }, () => {
  let mongod: MongoMemoryReplSet
  let server: http.Server
  let port: number
  let app: Express
  let signAccessToken: TokenSigner
  let Student: typeof import('./models.js')['Student']
  let User: typeof import('./models.js')['User']
  let studentId = ''
  let osmuStudentId = ''
  let adminToken = ''
  let uniBToken = ''
  let studentToken = ''

  before(async () => {
    const tokens = await import('./authTokens.js')
    signAccessToken = tokens.signAccessToken
    ;({ default: app } = await import('./index.js'))
    ;({ Student, User } = await import('./models.js'))

    mongod = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
    await mongoose.connect(mongod.getUri())

    server = http.createServer(app)
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve())
    })
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Failed to bind test server')
    port = address.port

    const passwordHash = await bcrypt.hash(PASSWORD, 4)

    const msu = await Student.create({
      name: 'Fee Test MSU',
      sdmId: 'rus-sdm-fee-msu',
      universityCode: 'MSU',
      university: 'Mari State University',
      totalFee: 1000,
      paidFee: 0,
      pendingFee: 1000,
      currency: 'USD',
      session: '2024-2030',
    })
    studentId = String(msu._id)

    const osmu = await Student.create({
      name: 'Fee Test OSMU',
      sdmId: 'rus-sdm-fee-osmu',
      universityCode: 'OSMU',
      university: 'Orenburg State Medical University',
      totalFee: 2000,
      paidFee: 0,
      pendingFee: 2000,
      currency: 'USD',
    })
    osmuStudentId = String(osmu._id)

    const admin = await User.create({
      name: 'MSU Admin',
      email: 'fee-admin@test.local',
      passwordHash,
      role: 'admin',
      status: 'active',
      managedUniversityCodes: ['MSU'],
    })
    adminToken = signAccessToken(String(admin._id), 0)

    const uniB = await User.create({
      name: 'OSMU Portal',
      email: 'fee-osmu@test.local',
      passwordHash,
      role: 'university',
      status: 'active',
      universityCode: 'OSMU',
      universityName: 'Orenburg State Medical University',
    })
    uniBToken = signAccessToken(String(uniB._id), 0)

    const studentUser = await User.create({
      name: 'Fee Student',
      email: 'fee-student@test.local',
      passwordHash,
      role: 'student',
      status: 'active',
      studentId: msu._id,
      universityCode: 'MSU',
    })
    studentToken = signAccessToken(String(studentUser._id), 0)
  })

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()))
    })
    await mongoose.disconnect()
    await mongod.stop()
  })

  it('detail totals match list and dashboard after partial installment update', async () => {
    const body = {
      totalFee: 1000,
      currency: 'USD',
      paymentHistory: [
        { installmentNo: 1, amountUsd: 400, status: 'success', date: '2026-01-01' },
      ],
      clientRequestId: 'fee-test-partial-001',
    }
    const update = await json(port, 'PATCH', `/api/students/${studentId}/fees`, {
      token: adminToken,
      body,
    })
    assert.equal(update.status, 200)
    assert.equal(Number((update.data as any).paidFee), 400)
    assert.equal(Number((update.data as any).pendingFee), 600)

    const list = await json(port, 'GET', '/api/students?limit=50', { token: adminToken })
    assert.equal(list.status, 200)
    const listItem = ((list.data.items as any[]) || []).find((row) => row.id === studentId)
    assert.ok(listItem)
    assert.deepEqual(studentFees(listItem), studentFees(update.data))

    const detail = await json(port, 'GET', `/api/students/${studentId}`, { token: adminToken })
    assert.equal(detail.status, 200)
    assert.deepEqual(studentFees(detail.data), studentFees(update.data))

    const stats = await json(port, 'GET', '/api/students/stats', { token: adminToken })
    assert.equal(stats.status, 200)
    assert.equal(Number((stats.data.paid as any)?.USD), 400)
    assert.equal(Number((stats.data.pending as any)?.USD), 600)
  })

  it('multiple installments aggregate correctly in reports/export', async () => {
    const body = {
      totalFee: 1000,
      currency: 'USD',
      paymentHistory: [
        { installmentNo: 1, amountUsd: 400, status: 'success', date: '2026-01-01' },
        { installmentNo: 2, amountUsd: 350, status: 'success', date: '2026-02-01' },
      ],
      clientRequestId: 'fee-test-multi-002',
    }
    const update = await json(port, 'PATCH', `/api/students/${studentId}/fees`, {
      token: adminToken,
      body,
    })
    assert.equal(update.status, 200)
    assert.equal(Number((update.data as any).paidFee), 750)
    assert.equal(Number((update.data as any).pendingFee), 250)

    const exportRes = await fetch(`http://127.0.0.1:${port}/api/students/export`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    assert.equal(exportRes.status, 200)
    const csv = await exportRes.text()
    assert.match(csv, /750/)
    assert.match(csv, /250/)
  })

  it('rejects invalid negative payment amounts', async () => {
    const bad = await json(port, 'PATCH', `/api/students/${studentId}/fees`, {
      token: adminToken,
      body: {
        totalFee: 1000,
        paidFee: -50,
        clientRequestId: 'fee-test-invalid-003',
      },
    })
    assert.equal(bad.status, 422)
  })

  it('rejects unauthorized fee update from student role', async () => {
    const denied = await json(port, 'PATCH', `/api/students/${studentId}/fees`, {
      token: studentToken,
      body: { totalFee: 500, clientRequestId: 'fee-test-student-004' },
    })
    assert.equal(denied.status, 403)
  })

  it('rejects cross-university fee update', async () => {
    const denied = await json(port, 'PATCH', `/api/students/${osmuStudentId}/fees`, {
      token: adminToken,
      body: {
        totalFee: 2000,
        paidFee: 100,
        clientRequestId: 'fee-test-cross-uni-005',
      },
    })
    assert.equal(denied.status, 403)

    const uniAllowed = await json(port, 'PATCH', `/api/students/${osmuStudentId}/fees`, {
      token: uniBToken,
      body: {
        totalFee: 2000,
        paidFee: 100,
        clientRequestId: 'fee-test-osmu-006',
      },
    })
    assert.equal(uniAllowed.status, 403)
  })

  it('duplicate request with same clientRequestId does not double-apply payment', async () => {
    const body = {
      totalFee: 1000,
      currency: 'USD',
      paymentHistory: [
        { installmentNo: 1, amountUsd: 100, status: 'success', date: '2026-03-01' },
        { installmentNo: 2, amountUsd: 100, status: 'success', date: '2026-04-01' },
      ],
      clientRequestId: 'fee-test-idempotent-007',
    }
    const first = await json(port, 'PATCH', `/api/students/${studentId}/fees`, {
      token: adminToken,
      body,
    })
    assert.equal(first.status, 200)
    assert.equal(Number((first.data as any).paidFee), 200)

    const second = await json(port, 'PATCH', `/api/students/${studentId}/fees`, {
      token: adminToken,
      body,
    })
    assert.equal(second.status, 200)
    assert.equal(Number((second.data as any).paidFee), 200)

    const { FeeUpdateLog } = await import('./feeUpdate.js')
    const logs = await FeeUpdateLog.countDocuments({
      studentId,
      clientRequestId: body.clientRequestId,
    })
    assert.equal(logs, 1)
  })

  it('converts INR students into USD pending, paid, and excess at 98.5', async () => {
    const { convertCurrency } = await import('./currencyConversion.js')
    const before = await json(port, 'GET', '/api/students/stats', { token: adminToken })
    assert.equal(before.status, 200)

    await Student.create({
      name: 'INR Fold Student',
      sdmId: 'rus-sdm-fee-inr-fold',
      universityCode: 'MSU',
      university: 'Mari State University',
      session: '2024-2030',
      currency: 'INR',
      totalFee: 9850,
      paidFee: 11820,
      pendingFee: -1970,
    })

    const after = await json(port, 'GET', '/api/students/stats', { token: adminToken })
    assert.equal(after.status, 200)

    const paidGrossUsd = convertCurrency(11820, 'INR', 'USD')
    const excessUsd = convertCurrency(1970, 'INR', 'USD')
    const dueUsd = convertCurrency(9850, 'INR', 'USD')

    const paid = after.data.paid as { USD: number; INR: number }
    const pending = after.data.pending as { USD: number; INR: number }
    const excess = after.data.excess as { USD: number; INR: number }
    const fixed = after.data.fixed as { USD: number; INR: number }

    assert.equal(Number(paid.INR || 0), 0)
    assert.equal(Number(pending.INR || 0), 0)
    assert.equal(Number(excess.INR || 0), 0)
    assert.ok(Math.abs(Number(paid.USD) - Number((before.data.paid as any).USD) - paidGrossUsd) < 0.02)
    assert.ok(Math.abs(Number(excess.USD) - Number((before.data.excess as any).USD) - excessUsd) < 0.02)
    assert.ok(Math.abs(Number(fixed.USD) - Number((before.data.fixed as any).USD) - dueUsd) < 0.02)
    assert.equal(Number(pending.USD), Number((before.data.pending as any).USD))

    const mari = ((after.data.byUniversity as any[]) || [])
      .find((row) => String(row.university).toLowerCase().includes('mari'))
    const mariBefore = ((before.data.byUniversity as any[]) || [])
      .find((row) => String(row.university).toLowerCase().includes('mari'))
    assert.ok(mari)
    assert.ok(Math.abs(Number(mari.collectedAmount) - Number(mariBefore?.collectedAmount || 0) - paidGrossUsd) < 0.02)
    assert.ok(Math.abs(Number(mari.excessAmount) - Number(mariBefore?.excessAmount || 0) - excessUsd) < 0.02)
    assert.ok(Math.abs(Number(mari.fixedAmount) - Number(mariBefore?.fixedAmount || 0) - dueUsd) < 0.02)
  })

  it('sheet buckets: paid is Received (abs), excess is |negative pending|, pending is positive due', async () => {
    const before = await json(port, 'GET', '/api/students/stats', { token: adminToken })
    assert.equal(before.status, 200)

    await Student.create({
      name: 'Overpay Split Student',
      sdmId: 'rus-sdm-fee-overpay-split',
      universityCode: 'MSU',
      university: 'Mari State University',
      session: '2024-2030',
      currency: 'USD',
      totalFee: 500,
      paidFee: 600,
      pendingFee: -100,
    })

    const after = await json(port, 'GET', '/api/students/stats', { token: adminToken })
    assert.equal(after.status, 200)

    assert.ok(Math.abs(Number((after.data.paid as any).USD) - Number((before.data.paid as any).USD) - 600) < 0.02)
    assert.ok(Math.abs(Number((after.data.excess as any).USD) - Number((before.data.excess as any).USD) - 100) < 0.02)
    assert.equal(Number(after.data.paidCount) - Number(before.data.paidCount), 1)
    assert.equal(Number(after.data.excessCount) - Number(before.data.excessCount), 1)
    assert.equal(Number(after.data.pendingCount) - Number(before.data.pendingCount), 0)
    assert.equal(Number(after.data.totalStudents) - Number(before.data.totalStudents), 1)
  })

  it('excess uses stored negative pending, not Received − Fixed', async () => {
    const before = await json(port, 'GET', '/api/students/stats', { token: adminToken })
    assert.equal(before.status, 200)

    await Student.create({
      name: 'Pending Credit Student',
      sdmId: 'rus-sdm-fee-pending-credit',
      universityCode: 'MSU',
      university: 'Mari State University',
      session: '2024-2030',
      currency: 'USD',
      totalFee: 10000,
      paidFee: 5000,
      pendingFee: -432,
    })

    const after = await json(port, 'GET', '/api/students/stats', { token: adminToken })
    assert.equal(after.status, 200)

    assert.ok(Math.abs(Number((after.data.paid as any).USD) - Number((before.data.paid as any).USD) - 5000) < 0.02)
    assert.ok(Math.abs(Number((after.data.excess as any).USD) - Number((before.data.excess as any).USD) - 432) < 0.02)
    assert.equal(Number(after.data.excessCount) - Number(before.data.excessCount), 1)
    assert.equal(Number(after.data.pendingCount) - Number(before.data.pendingCount), 0)
  })

  it('excludes negative Fixed from Total amount and billed count; excess still uses pending', async () => {
    const before = await json(port, 'GET', '/api/students/stats', { token: adminToken })
    assert.equal(before.status, 200)

    await Student.create({
      name: 'Negative Fixed Credit',
      sdmId: 'rus-sdm-fee-neg-fixed',
      universityCode: 'MSU',
      university: 'Mari State University',
      session: '2024-2030',
      currency: 'USD',
      totalFee: -232,
      paidFee: 0,
      pendingFee: -232,
    })

    const after = await json(port, 'GET', '/api/students/stats', { token: adminToken })
    assert.equal(after.status, 200)

    assert.equal(Number(after.data.fixed.USD), Number((before.data.fixed as any).USD))
    assert.equal(Number(after.data.billedCount) - Number(before.data.billedCount || 0), 0)
    assert.equal(Number(after.data.totalStudents) - Number(before.data.totalStudents), 1)
    assert.ok(Math.abs(Number((after.data.excess as any).USD) - Number((before.data.excess as any).USD) - 232) < 0.02)
    assert.equal(Number(after.data.excessCount) - Number(before.data.excessCount), 1)
    assert.equal(Number(after.data.paidCount) - Number(before.data.paidCount), 0)
    assert.equal(Number(after.data.pendingCount) - Number(before.data.pendingCount), 0)
  })
})
