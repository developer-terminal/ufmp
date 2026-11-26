process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = 'test-jwt-secret-value-32chars-min!!'
process.env.JWT_EXPIRES_IN = '8h'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/unused-student-auth-test'
process.env.CORS_ORIGIN = 'http://localhost:5173'
process.env.PORT = '4011'
process.env.LOGIN_MAX_ATTEMPTS_PER_ID = '3'
process.env.LOGIN_MAX_ATTEMPTS_PER_IP = '50'
process.env.LOGIN_RATE_WINDOW_MS = '60000'

import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import type { Express } from 'express'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'

type JsonResult = { status: number; data: Record<string, unknown> }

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

describe('Phase 2 student authentication and identity', { timeout: 120_000 }, () => {
  let mongod: MongoMemoryServer
  let server: http.Server
  let port: number
  let app: Express
  let Student: typeof import('./models.js')['Student']
  let User: typeof import('./models.js')['User']
  let Payment: typeof import('./models.js')['Payment']
  let resetLoginRateLimit: () => Promise<void>
  let auditStudentSdmIds: typeof import('./sdmDuplicates.js')['auditStudentSdmIds']
  let studentAId = ''
  let studentBId = ''
  let tokenA = ''
  let tokenB = ''

  before(async () => {
    ;({ default: app } = await import('./index.js'))
    ;({ Student, User, Payment } = await import('./models.js'))
    ;({ resetLoginRateLimit } = await import('./loginRateLimit.js'))
    ;({ auditStudentSdmIds } = await import('./sdmDuplicates.js'))

    mongod = await MongoMemoryServer.create()
    await mongoose.connect(mongod.getUri())
    server = http.createServer(app)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Failed to bind test server')
    port = address.port

    const studentA = await Student.create({
      name: 'Student A',
      sdmId: 'rus-sdm-14726',
      universityCode: 'MSU',
      university: 'Mari State University',
      email: 'a@test.local',
      phone: '9000000001',
      academicFee: 1000,
      totalFee: 1000,
      paidFee: 100,
      pendingFee: 900,
    })
    const studentB = await Student.create({
      name: 'Student B',
      sdmId: 'rus-sdm-14727',
      universityCode: 'MSU',
      university: 'Mari State University',
      email: 'b@test.local',
      phone: '9000000002',
      academicFee: 2000,
      totalFee: 2000,
      paidFee: 0,
      pendingFee: 2000,
    })
    studentAId = String(studentA._id)
    studentBId = String(studentB._id)

    const collectedBy = new mongoose.Types.ObjectId()
    await Payment.create({
      studentId: studentB._id,
      receiptNo: 'RCP-B-1',
      amountInr: 100,
      status: 'success',
      collectedBy,
      proof: { fileName: 'b-receipt.pdf', filePath: '/uploads/b-receipt.pdf', mimeType: 'application/pdf' },
    })

    const first = await json(port, 'POST', '/api/auth/login', {
      body: { identifier: '14726', password: '9000000001' },
    })
    assert.equal(first.status, 200)
    assert.equal(first.data.mustChangePassword, true)
    tokenA = String(first.data.token)

    const changed = await json(port, 'POST', '/api/auth/change-password', {
      token: tokenA,
      body: { currentPassword: '9000000001', newPassword: 'student-pass-a1' },
    })
    assert.equal(changed.status, 200)
    tokenA = String(changed.data.token)

    const second = await json(port, 'POST', '/api/auth/login', {
      body: { identifier: 'RUS-SDM-14727', password: '9000000002' },
    })
    assert.equal(second.status, 200)
    const changedB = await json(port, 'POST', '/api/auth/change-password', {
      token: String(second.data.token),
      body: { currentPassword: '9000000002', newPassword: 'student-pass-b1' },
    })
    tokenB = String(changedB.data.token)
    await resetLoginRateLimit()
  })

  after(async () => {
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())))
    await mongoose.disconnect()
    await mongod.stop()
  })

  it('student A cannot access student B', async () => {
    const byMongo = await json(port, 'GET', `/api/students/${studentBId}`, { token: tokenA })
    assert.equal(byMongo.status, 404)
    const bySdm = await json(port, 'GET', '/api/students/14727', { token: tokenA })
    assert.equal(bySdm.status, 404)
  })

  it('student A cannot modify student B', async () => {
    const patched = await json(port, 'PATCH', `/api/students/${studentBId}`, {
      token: tokenA,
      body: { name: 'Hacked' },
    })
    assert.equal(patched.status, 403)
  })

  it('student A cannot access student B fees', async () => {
    const record = await json(port, 'GET', `/api/students/${studentBId}`, { token: tokenA })
    assert.equal(record.status, 404)
    const fees = await json(port, 'PATCH', `/api/students/${studentBId}/fees`, {
      token: tokenA,
      body: { academicFee: 1 },
    })
    assert.equal(fees.status, 403)
  })

  it('student A cannot access student B receipts', async () => {
    const payments = await json(port, 'GET', `/api/students/${studentBId}/payments`, { token: tokenA })
    assert.equal(payments.status, 404)
  })

  it('student A cannot access student B documents', async () => {
    const docs = await json(port, 'GET', `/api/students/${studentBId}/documents`, { token: tokenA })
    assert.equal(docs.status, 404)
    const own = await json(port, 'GET', '/api/students/me/documents', { token: tokenA })
    assert.equal(own.status, 200)
    const ownB = await json(port, 'GET', '/api/students/me', { token: tokenB })
    assert.equal(ownB.status, 200)
    assert.equal(String(ownB.data.name), 'Student B')
  })

  it('student A cannot access student B dashboard data', async () => {
    const stats = await json(port, 'GET', '/api/students/stats', { token: tokenA })
    assert.equal(stats.status, 403)
    const list = await json(port, 'GET', '/api/students', { token: tokenA })
    assert.equal(list.status, 403)
    const me = await json(port, 'GET', '/api/students/me', { token: tokenA })
    assert.equal(me.status, 200)
    assert.equal(String(me.data.name), 'Student A')
  })

  it('inactive student cannot log in', async () => {
    const student = await Student.create({
      name: 'Inactive',
      sdmId: 'rus-sdm-15000',
      universityCode: 'MSU',
      phone: '9111111111',
    })
    await User.create({
      name: 'Inactive',
      email: 'inactive-student@test.local',
      passwordHash: await bcrypt.hash('student-pass-xx', 4),
      role: 'student',
      studentId: student._id,
      status: 'inactive',
      tokenVersion: 0,
    })
    const result = await json(port, 'POST', '/api/auth/login', {
      body: { identifier: '15000', password: 'student-pass-xx' },
    })
    assert.equal(result.status, 403)
    assert.equal(result.data.code, 'AUTH_INACTIVE')
  })

  it('wrong credentials fail with a generic error', async () => {
    const missing = await json(port, 'POST', '/api/auth/login', {
      body: { identifier: '99999', password: 'nope-nope-nope' },
    })
    assert.equal(missing.status, 401)
    assert.equal(missing.data.error, 'Invalid SDM ID or password')

    const wrong = await json(port, 'POST', '/api/auth/login', {
      body: { identifier: '14726', password: 'wrong-password' },
    })
    assert.equal(wrong.status, 401)
    assert.equal(wrong.data.error, 'Invalid SDM ID or password')
  })

  it('login rate limit works', async () => {
    await resetLoginRateLimit()
    const student = await Student.create({
      name: 'Rate Limit',
      sdmId: 'rus-sdm-16000',
      universityCode: 'MSU',
      phone: '9222222222',
    })
    await User.create({
      name: 'Rate Limit',
      email: 'rate@test.local',
      passwordHash: await bcrypt.hash('student-pass-rl', 4),
      role: 'student',
      studentId: student._id,
      status: 'active',
      tokenVersion: 0,
    })
    const first = await json(port, 'POST', '/api/auth/login', { body: { identifier: '16000', password: 'bad-password-1' } })
    const second = await json(port, 'POST', '/api/auth/login', { body: { identifier: '16000', password: 'bad-password-2' } })
    const third = await json(port, 'POST', '/api/auth/login', { body: { identifier: '16000', password: 'bad-password-3' } })
    const blocked = await json(port, 'POST', '/api/auth/login', { body: { identifier: '16000', password: 'student-pass-rl' } })
    assert.equal(first.status, 401)
    assert.equal(second.status, 401)
    assert.equal(third.status, 401)
    assert.equal(blocked.status, 429)
    assert.equal(blocked.data.code, 'RATE_LIMITED')
    await resetLoginRateLimit()
  })

  it('normalized SDM IDs work consistently', async () => {
    await resetLoginRateLimit()
    for (const identifier of ['14726', 'rus-sdm-14726', 'RUS-SDM-14726']) {
      const result = await json(port, 'POST', '/api/auth/login', {
        body: { identifier, password: 'student-pass-a1' },
      })
      assert.equal(result.status, 200, identifier)
      const user = result.data.user as { studentId?: string }
      assert.equal(String(user.studentId), studentAId)
    }
  })

  it('duplicate SDM IDs are detected', async () => {
    await Student.create({
      name: 'Twin 1',
      sdmId: 'RUS-SDM-77777',
      universityCode: 'MSU',
    })
    await Student.create({
      name: 'Twin 2',
      sdmId: '77777',
      universityCode: 'OSMU',
    })
    const audit = await auditStudentSdmIds(Student)
    const group = audit.duplicateGroups.find((row) => row.canonicalSdmId === 'rus-sdm-77777')
    assert.ok(group)
    assert.equal(group?.count, 2)
  })

  it('students with missing phone cannot bootstrap a login', async () => {
    await resetLoginRateLimit()
    await Student.create({
      name: 'No Phone',
      sdmId: 'rus-sdm-17000',
      universityCode: 'MSU',
      phone: '',
      contact: '',
    })
    const result = await json(port, 'POST', '/api/auth/login', {
      body: { identifier: '17000', password: 'anything-at-all' },
    })
    assert.equal(result.status, 401)
    assert.equal(result.data.error, 'Invalid SDM ID or password')
  })

  it('forgot-password does not claim success when SMTP is missing', async () => {
    const result = await json(port, 'POST', '/api/auth/forgot-password', {
      body: { identifier: '14726' },
    })
    assert.equal(result.status, 200)
    assert.equal(result.data.emailConfigured, false)
  })
})
