process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = 'test-jwt-secret-value-32chars-min!!'
process.env.JWT_EXPIRES_IN = '8h'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/unused-university-scope-test'
process.env.CORS_ORIGIN = 'http://localhost:5173'
process.env.PORT = '4012'

import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import type { Express } from 'express'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { managedUniversityCodes, studentScopeFilter } from './universityScope.js'
import type { AuthUser } from './authPermissions.js'

type JsonResult = { status: number; data: Record<string, unknown> }
type TokenSigner = (userId: string, tokenVersion: number, expiresIn?: string) => string

const PASSWORD = 'password12ab'

function auth(partial: Partial<AuthUser> & Pick<AuthUser, 'id' | 'role'>): AuthUser {
  return {
    status: 'active',
    tokenVersion: 0,
    permissions: {},
    ...partial,
  }
}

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

describe('Phase 4 university scope helpers', () => {
  it('empty admin managed list is global; explicit codes stay scoped; super-admin is global; audit empty is none', () => {
    const openAdmin = auth({ id: 'a', role: 'admin' })
    assert.deepEqual(managedUniversityCodes(openAdmin), [])
    assert.deepEqual(studentScopeFilter(openAdmin), {})

    const msuAdmin = auth({ id: 'a2', role: 'admin', managedUniversityCodes: ['MARSU'] })
    assert.deepEqual(managedUniversityCodes(msuAdmin), ['MARSU'])
    const scoped = studentScopeFilter(msuAdmin)
    assert.equal(JSON.stringify(scoped).includes('MARSU'), true)
    assert.equal(JSON.stringify(scoped).includes('MSU'), true)

    assert.deepEqual(studentScopeFilter(auth({ id: 's', role: 'super-admin' })), {})

    const emptyAudit = auth({ id: 'au', role: 'audit' })
    assert.equal(JSON.stringify(studentScopeFilter(emptyAudit)).includes('$exists'), true)

    const russiaAudit = auth({ id: 'au2', role: 'audit', managedUniversityCodes: ['MARSU'] })
    const auditScoped = studentScopeFilter(russiaAudit)
    assert.equal(JSON.stringify(auditScoped).includes('MARSU'), true)
    assert.equal(JSON.stringify(auditScoped).includes('MSU'), true)
  })
})

describe('Phase 4 multi-university data isolation', { timeout: 120_000 }, () => {
  let mongod: MongoMemoryServer
  let server: http.Server
  let port: number
  let app: Express
  let signAccessToken: TokenSigner
  let Student: typeof import('./models.js')['Student']
  let User: typeof import('./models.js')['User']
  let Payment: typeof import('./models.js')['Payment']
  let University: typeof import('./models.js')['University']
  let msuId = ''
  let osmuId = ''
  let adminToken = ''
  let superToken = ''
  let uniAToken = ''
  let uniBToken = ''
  let studentAToken = ''

  before(async () => {
    const tokens = await import('./authTokens.js')
    signAccessToken = tokens.signAccessToken
    ;({ default: app } = await import('./index.js'))
    ;({ Student, User, Payment, University } = await import('./models.js'))

    mongod = await MongoMemoryServer.create()
    await mongoose.connect(mongod.getUri())
    server = http.createServer(app)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Failed to bind test server')
    port = address.port

    const passwordHash = await bcrypt.hash(PASSWORD, 4)
    const msu = await Student.create({
      name: 'MSU Student',
      sdmId: 'rus-sdm-41001',
      universityCode: 'MSU',
      university: 'Mari State University',
      email: 'msu.scope@test.local',
      phone: '9111111111',
      totalFee: 1000,
      paidFee: 0,
      pendingFee: 1000,
    })
    const osmu = await Student.create({
      name: 'OSMU Student',
      sdmId: 'rus-sdm-41002',
      universityCode: 'OSMU',
      university: 'Orenburg State Medical University',
      email: 'osmu.scope@test.local',
      phone: '9222222222',
      totalFee: 2000,
      paidFee: 0,
      pendingFee: 2000,
      yearFees: [{ academicYear: '2025-26', tuitionFixed: 1 }],
    })
    msuId = String(msu._id)
    osmuId = String(osmu._id)

    await Payment.create({
      studentId: osmu._id,
      receiptNo: 'RCP-OSMU-1',
      amountInr: 100,
      collectedBy: new mongoose.Types.ObjectId(),
      proof: { fileName: 'osmu.pdf', filePath: '/uploads/osmu.pdf', mimeType: 'application/pdf' },
    })

    const admin = await User.create({
      name: 'MSU Admin',
      email: 'msu.admin@test.local',
      passwordHash,
      role: 'admin',
      status: 'active',
      tokenVersion: 0,
      managedUniversityCodes: ['MARSU'],
      permissions: {
        canEditStudents: true,
        canUpdateFees: true,
        canDeleteStudents: true,
        canViewReports: true,
      },
    })
    const superAdmin = await User.create({
      name: 'Super',
      email: 'super.scope@test.local',
      passwordHash,
      role: 'super-admin',
      status: 'active',
      tokenVersion: 0,
    })
    const uniA = await User.create({
      name: 'MSU Portal',
      email: 'msu.portal@test.local',
      passwordHash,
      role: 'university',
      status: 'active',
      tokenVersion: 0,
      universityCode: 'MSU',
      universityName: 'Mari State University',
    })
    const uniB = await User.create({
      name: 'OSMU Portal',
      email: 'osmu.portal@test.local',
      passwordHash,
      role: 'university',
      status: 'active',
      tokenVersion: 0,
      universityCode: 'OSMU',
      universityName: 'Orenburg State Medical University',
    })
    const studentA = await User.create({
      name: 'MSU Student User',
      email: 'msu.student.scope@test.local',
      passwordHash,
      role: 'student',
      status: 'active',
      tokenVersion: 0,
      studentId: msu._id,
      universityCode: 'MSU',
    })

    adminToken = signAccessToken(admin.id, 0)
    superToken = signAccessToken(superAdmin.id, 0)
    uniAToken = signAccessToken(uniA.id, 0)
    uniBToken = signAccessToken(uniB.id, 0)
    studentAToken = signAccessToken(studentA.id, 0)
  })

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()))
    })
    await mongoose.disconnect()
    await mongod.stop()
  })

  it('university A cannot see university B', async () => {
    const list = await json(port, 'GET', '/api/students?page=1&limit=50', { token: uniAToken })
    assert.equal(list.status, 200)
    const items = list.data.items as Array<Record<string, unknown>>
    assert.equal(items.some((row) => String(row.id) === osmuId), false)
    assert.equal(items.some((row) => String(row.id) === msuId), true)

    const detail = await json(port, 'GET', `/api/students/${osmuId}`, { token: uniAToken })
    assert.equal(detail.status, 403)
  })

  it('university A cannot edit university B', async () => {
    const patched = await json(port, 'PATCH', `/api/students/${osmuId}`, {
      token: uniAToken,
      body: { name: 'Hacked OSMU' },
    })
    assert.equal(patched.status, 403)
    const doc = await Student.findById(osmuId).lean()
    assert.equal(doc?.name, 'OSMU Student')
  })

  it('university A cannot delete university B', async () => {
    const deleted = await json(port, 'DELETE', `/api/students/${osmuId}`, { token: uniAToken })
    assert.equal(deleted.status, 403)
    assert.equal(await Student.countDocuments({ _id: osmuId }), 1)
  })

  it('university A cannot see university B dashboard statistics', async () => {
    const statsA = await json(port, 'GET', '/api/students/stats', { token: uniAToken })
    const statsB = await json(port, 'GET', '/api/students/stats', { token: uniBToken })
    assert.equal(statsA.status, 200)
    assert.equal(statsB.status, 200)
    assert.equal(statsA.data.totalStudents, 1)
    assert.equal(statsB.data.totalStudents, 1)
    const pendingA = statsA.data.pending as Record<string, number>
    const pendingB = statsB.data.pending as Record<string, number>
    assert.equal(pendingA.USD, 1000)
    assert.equal(pendingB.USD, 2000)
  })

  it('university A cannot access university B receipts/documents', async () => {
    const receipts = await json(port, 'GET', `/api/students/${osmuId}/payments`, { token: uniAToken })
    const docs = await json(port, 'GET', `/api/students/${osmuId}/documents`, { token: uniAToken })
    assert.equal(receipts.status, 403)
    assert.equal(docs.status, 403)
  })

  it('admin scope stays on MSU and does not leak OSMU yearFees records', async () => {
    const list = await json(port, 'GET', '/api/students?page=1&limit=50', { token: adminToken })
    assert.equal(list.status, 200)
    const items = list.data.items as Array<Record<string, unknown>>
    assert.equal(items.some((row) => String(row.id) === osmuId), false)
    assert.equal(list.data.total, 1)

    const search = await json(port, 'GET', '/api/students?q=OSMU&page=1&limit=50', { token: adminToken })
    const found = (search.data.items as Array<Record<string, unknown>>) || []
    assert.equal(found.length, 0)

    const detail = await json(port, 'GET', `/api/students/${osmuId}`, { token: adminToken })
    assert.equal(detail.status, 403)
  })

  it('superadmin global access works', async () => {
    const list = await json(port, 'GET', '/api/students?page=1&limit=50', { token: superToken })
    assert.equal(list.status, 200)
    assert.equal(list.data.total, 2)
    const msu = await json(port, 'GET', `/api/students/${msuId}`, { token: superToken })
    const osmu = await json(port, 'GET', `/api/students/${osmuId}`, { token: superToken })
    assert.equal(msu.status, 200)
    assert.equal(osmu.status, 200)
  })

  it('student scope works', async () => {
    const own = await json(port, 'GET', `/api/students/${msuId}`, { token: studentAToken })
    const other = await json(port, 'GET', `/api/students/${osmuId}`, { token: studentAToken })
    const list = await json(port, 'GET', '/api/students', { token: studentAToken })
    assert.equal(own.status, 200)
    assert.equal(other.status, 404)
    assert.equal(list.status, 403)
  })

  it('frontend universityCode stamps cannot bypass admin scope', async () => {
    const created = await json(port, 'POST', '/api/students', {
      token: adminToken,
      body: {
        name: 'Forced OSMU',
        sdmId: '41099',
        universityCode: 'OSMU',
        university: 'Orenburg State Medical University',
        session: '2024-2030',
      },
    })
    assert.equal(created.status, 403)

    const request = await json(port, 'POST', '/api/edit-requests', {
      token: adminToken,
      body: { studentId: msuId, studentName: 'MSU Student', sdmId: 'rus-sdm-41001' },
    })
    assert.equal(request.status, 201)
    const requestId = String(request.data._id || request.data.id || '')
    const approved = await json(port, 'PATCH', `/api/edit-requests/${requestId}`, {
      token: superToken,
      body: { status: 'approved' },
    })
    assert.equal(approved.status, 200)

    const patched = await json(port, 'PATCH', `/api/students/${msuId}`, {
      token: adminToken,
      body: { name: 'MSU Student', universityCode: 'OSMU' },
    })
    assert.equal(patched.status, 200)
    const doc = await Student.findById(msuId).lean()
    assert.equal(doc?.universityCode, 'MARSU')
  })

  it('audit role is read-only, can export, and is scoped by country', async () => {
    await University.create({
      name: 'Mari State University',
      code: 'MARSU',
      location: 'Russia',
      session: '2026-2032',
      active: true,
    })
    await University.create({
      name: 'Lincoln American University',
      code: 'LAU',
      location: 'Guyana',
      session: '2026-2032',
      active: true,
    })
    const lau = await Student.create({
      name: 'LAU Student',
      sdmId: 'rus-sdm-41003',
      universityCode: 'LAU',
      university: 'Lincoln American University',
      email: 'lau.scope@test.local',
      phone: '9333333333',
      totalFee: 3000,
      paidFee: 0,
      pendingFee: 3000,
    })
    const passwordHash = await bcrypt.hash(PASSWORD, 4)
    const russiaAudit = await User.create({
      name: 'Russia Audit',
      email: 'audit.russia@test.local',
      passwordHash,
      role: 'audit',
      status: 'active',
      tokenVersion: 0,
      managedLocations: ['Russia'],
      permissions: { canViewReports: true, readOnly: true },
    })
    const guyanaAudit = await User.create({
      name: 'Guyana Audit',
      email: 'audit.guyana@test.local',
      passwordHash,
      role: 'audit',
      status: 'active',
      tokenVersion: 0,
      managedLocations: ['Guyana'],
      permissions: { canViewReports: true, readOnly: true },
    })
    const russiaToken = signAccessToken(russiaAudit.id, 0)
    const guyanaToken = signAccessToken(guyanaAudit.id, 0)

    const russiaList = await json(port, 'GET', '/api/students?page=1&limit=50', { token: russiaToken })
    assert.equal(russiaList.status, 200)
    const russiaItems = russiaList.data.items as Array<Record<string, unknown>>
    assert.equal(russiaItems.some((row) => String(row.id) === String(lau._id)), false)
    assert.equal(russiaItems.some((row) => String(row.id) === msuId), true)

    const guyanaList = await json(port, 'GET', '/api/students?page=1&limit=50', { token: guyanaToken })
    assert.equal(guyanaList.status, 200)
    const guyanaItems = guyanaList.data.items as Array<Record<string, unknown>>
    assert.equal(guyanaItems.some((row) => String(row.id) === String(lau._id)), true)
    assert.equal(guyanaItems.some((row) => String(row.id) === msuId), false)

    const forbiddenEdit = await json(port, 'PATCH', `/api/students/${msuId}`, {
      token: russiaToken,
      body: { name: 'Hacked by audit' },
    })
    assert.equal(forbiddenEdit.status, 403)
    const still = await Student.findById(msuId).lean()
    assert.equal(still?.name, 'MSU Student')

    const exportRes = await json(port, 'GET', '/api/students/export', { token: guyanaToken })
    assert.equal(exportRes.status, 200)

    const stats = await json(port, 'GET', '/api/students/stats', { token: guyanaToken })
    assert.equal(stats.status, 200)
    assert.equal(stats.data.totalStudents, 1)

    const adminUsers = await json(port, 'GET', '/api/admin-users', { token: russiaToken })
    assert.equal(adminUsers.status, 403)
  })
})
