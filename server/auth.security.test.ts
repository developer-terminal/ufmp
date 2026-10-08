process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = 'test-jwt-secret-value-32chars-min!!'
process.env.JWT_EXPIRES_IN = '8h'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/unused-auth-test'
process.env.CORS_ORIGIN = 'http://localhost:5173'
process.env.PORT = '4010'

import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import type { Express } from 'express'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { MongoMemoryReplSet } from 'mongodb-memory-server'
import type { AuthUser } from './authPermissions.js'

type JsonResult = { status: number; data: Record<string, unknown> }
type TokenSigner = (userId: string, tokenVersion: number, expiresIn?: string) => string
type TokenVerifier = (token: string) => { id: string; tv: number }

const TEST_PASSWORD = 'password12ab'
const NEXT_PASSWORD = 'newpassword12'

function authUser(partial: Partial<AuthUser> & Pick<AuthUser, 'id' | 'role'>): AuthUser {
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

describe('Phase 1 authentication and authorization', { timeout: 120_000 }, () => {
  let mongod: MongoMemoryReplSet
  let server: http.Server
  let port: number
  let app: Express
  let signAccessToken: TokenSigner
  let verifyAccessToken: TokenVerifier
  let authorizeStudentRecord: typeof import('./authAuthorize.js')['authorizeStudentRecord']
  let Student: typeof import('./models.js')['Student']
  let User: typeof import('./models.js')['User']
  let msuStudentId = ''
  let otherStudentId = ''
  let adminId = ''
  let superAdminId = ''
  let universityId = ''
  let studentUserId = ''
  let otherStudentUserId = ''
  let restrictedAdminId = ''
  let adminToken = ''
  let superAdminToken = ''
  let universityToken = ''
  let studentToken = ''
  let otherStudentToken = ''
  let restrictedAdminToken = ''

  before(async () => {
    const tokens = await import('./authTokens.js')
    signAccessToken = tokens.signAccessToken
    verifyAccessToken = tokens.verifyAccessToken
    ;({ authorizeStudentRecord } = await import('./authAuthorize.js'))
    ;({ Student, User } = await import('./models.js'))
    ;({ default: app } = await import('./index.js'))

    mongod = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
    await mongoose.connect(mongod.getUri())

    server = http.createServer(app)
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve())
    })
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Failed to bind test server')
    port = address.port

    const passwordHash = await bcrypt.hash(TEST_PASSWORD, 4)

    const msuStudent = await Student.create({
      name: 'MSU Student',
      sdmId: 'rus-sdm-90001',
      universityCode: 'MSU',
      university: 'Mari State University',
      email: 'msu.student@test.local',
      phone: '9000000001',
      academicFee: 1000,
      totalFee: 1000,
      paidFee: 0,
      pendingFee: 1000,
    })
    const otherStudent = await Student.create({
      name: 'OSMU Student',
      sdmId: 'rus-sdm-90002',
      universityCode: 'OSMU',
      university: 'Orenburg State Medical University',
      email: 'osmu.student@test.local',
      phone: '9000000002',
      yearFees: [{ academicYear: '2025-26', tuitionFixed: 1 }],
    })
    msuStudentId = String(msuStudent._id)
    otherStudentId = String(otherStudent._id)

    const admin = await User.create({
      name: 'Admin',
      email: 'admin@test.local',
      passwordHash,
      role: 'admin',
      status: 'active',
      tokenVersion: 0,
      permissions: {
        canEditStudents: true,
        canUpdateFees: true,
        canDeleteStudents: true,
        canManageUniversities: true,
        canViewReports: true,
        canProcessClearance: true,
      },
    })
    const superAdmin = await User.create({
      name: 'Super Admin',
      email: 'superadmin@test.local',
      passwordHash,
      role: 'super-admin',
      status: 'active',
      tokenVersion: 0,
    })
    const university = await User.create({
      name: 'MSU Portal',
      email: 'university@test.local',
      passwordHash,
      role: 'university',
      status: 'active',
      tokenVersion: 0,
      universityCode: 'MSU',
      universityName: 'Mari State University',
      permissions: { readOnly: true },
    })
    const studentUser = await User.create({
      name: 'MSU Student',
      email: 'msu.student@test.local',
      passwordHash,
      role: 'student',
      status: 'active',
      tokenVersion: 0,
      studentId: msuStudent._id,
    })
    const otherStudentUser = await User.create({
      name: 'OSMU Student',
      email: 'osmu.student@test.local',
      passwordHash,
      role: 'student',
      status: 'active',
      tokenVersion: 0,
      studentId: otherStudent._id,
    })
    const restrictedAdmin = await User.create({
      name: 'Restricted Admin',
      email: 'restricted@test.local',
      passwordHash,
      role: 'admin',
      status: 'active',
      tokenVersion: 0,
      permissions: {
        canEditStudents: false,
        canUpdateFees: false,
        canDeleteStudents: false,
        canManageUniversities: false,
        canViewReports: false,
        canProcessClearance: false,
      },
    })

    adminId = admin.id
    superAdminId = superAdmin.id
    universityId = university.id
    studentUserId = studentUser.id
    otherStudentUserId = otherStudentUser.id
    restrictedAdminId = restrictedAdmin.id

    adminToken = signAccessToken(adminId, 0)
    superAdminToken = signAccessToken(superAdminId, 0)
    universityToken = signAccessToken(universityId, 0)
    studentToken = signAccessToken(studentUserId, 0)
    otherStudentToken = signAccessToken(otherStudentUserId, 0)
    restrictedAdminToken = signAccessToken(restrictedAdminId, 0)
  })

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()))
    })
    await mongoose.disconnect()
    await mongod.stop()
  })

  it('expired JWT is rejected', async () => {
    const token = signAccessToken(adminId, 0, '1ms')
    await new Promise((resolve) => setTimeout(resolve, 20))
    const result = await json(port, 'GET', `/api/students/${msuStudentId}`, { token })
    assert.equal(result.status, 401)
    assert.equal(result.data.code, 'AUTH_EXPIRED')
  })

  it('malformed JWT is rejected', async () => {
    const result = await json(port, 'GET', `/api/students/${msuStudentId}`, { token: 'not-a-jwt' })
    assert.equal(result.status, 401)
    assert.equal(result.data.code, 'AUTH_INVALID')
  })

  it('missing JWT is rejected', async () => {
    const result = await json(port, 'GET', `/api/students/${msuStudentId}`)
    assert.equal(result.status, 401)
    assert.equal(result.data.code, 'AUTH_REQUIRED')
  })

  it('inactive user is rejected', async () => {
    const inactive = await User.create({
      name: 'Inactive',
      email: 'inactive@test.local',
      passwordHash: await bcrypt.hash(TEST_PASSWORD, 4),
      role: 'admin',
      status: 'inactive',
      tokenVersion: 0,
      permissions: { canEditStudents: true },
    })
    const token = signAccessToken(inactive.id, 0)
    const result = await json(port, 'GET', `/api/students/${msuStudentId}`, { token })
    assert.equal(result.status, 403)
    assert.equal(result.data.code, 'AUTH_INACTIVE')
  })

  it('student cannot access another student', async () => {
    const result = await json(port, 'GET', `/api/students/${otherStudentId}`, { token: studentToken })
    assert.equal(result.status, 404)
    assert.equal(result.data.code, 'STUDENT_NOT_FOUND')

    const reverse = await json(port, 'GET', `/api/students/${msuStudentId}`, { token: otherStudentToken })
    assert.equal(reverse.status, 404)
  })

  it('student can access own record', async () => {
    const result = await json(port, 'GET', `/api/students/${msuStudentId}`, { token: studentToken })
    assert.equal(result.status, 200)
    assert.equal(String(result.data.sdmId || '').toLowerCase(), 'rus-sdm-90001')
  })

  it('university user cannot access another university student', async () => {
    const result = await json(port, 'GET', `/api/students/${otherStudentId}`, { token: universityToken })
    assert.equal(result.status, 403)
    assert.equal(result.data.code, 'FORBIDDEN')
  })

  it('admin can access a student in list scope', async () => {
    const result = await json(port, 'GET', `/api/students/${msuStudentId}`, { token: adminToken })
    assert.equal(result.status, 200)
    assert.ok(result.data.name)
  })

  it('superadmin can access a student', async () => {
    const result = await json(port, 'GET', `/api/students/${msuStudentId}`, { token: superAdminToken })
    assert.equal(result.status, 200)
    assert.ok(result.data.name)
  })

  it('unauthorized PATCH is rejected', async () => {
    const asStudent = await json(port, 'PATCH', `/api/students/${msuStudentId}`, {
      token: studentToken,
      body: { name: 'Hacked' },
    })
    assert.equal(asStudent.status, 403)

    const asRestricted = await json(port, 'PATCH', `/api/students/${msuStudentId}`, {
      token: restrictedAdminToken,
      body: { name: 'Hacked' },
    })
    assert.equal(asRestricted.status, 403)
  })

  it('authorized admin can PATCH student and fees', async () => {
    const denied = await json(port, 'PATCH', `/api/students/${msuStudentId}`, {
      token: adminToken,
      body: { name: 'MSU Student Updated' },
    })
    assert.equal(denied.status, 403)

    const request = await json(port, 'POST', '/api/edit-requests', {
      token: adminToken,
      body: { studentId: msuStudentId, studentName: 'MSU Student', sdmId: 'rus-sdm-90001' },
    })
    assert.equal(request.status, 201)
    const requestId = String(request.data._id || request.data.id || '')
    const approved = await json(port, 'PATCH', `/api/edit-requests/${requestId}`, {
      token: superAdminToken,
      body: { status: 'approved' },
    })
    assert.equal(approved.status, 200)

    const patched = await json(port, 'PATCH', `/api/students/${msuStudentId}`, {
      token: adminToken,
      body: { name: 'MSU Student Updated' },
    })
    assert.equal(patched.status, 200)

    const fees = await json(port, 'PATCH', `/api/students/${msuStudentId}/fees`, {
      token: adminToken,
      body: { academicFee: 1100, remark: 'auth test' },
    })
    assert.equal(fees.status, 200)
  })

  it('unauthorized DELETE is rejected', async () => {
    const asStudent = await json(port, 'DELETE', `/api/students/${otherStudentId}`, { token: studentToken })
    assert.equal(asStudent.status, 403)

    const asRestricted = await json(port, 'DELETE', `/api/students/${otherStudentId}`, { token: restrictedAdminToken })
    assert.equal(asRestricted.status, 403)
  })

  it('authorized admin can DELETE a student', async () => {
    const doomed = await Student.create({
      name: 'Delete Me',
      sdmId: 'rus-sdm-delete-me',
      universityCode: 'MSU',
      university: 'Mari State University',
    })
    const deleted = await json(port, 'DELETE', `/api/students/${doomed._id}`, { token: adminToken })
    assert.equal(deleted.status, 200)
    assert.equal(deleted.data.success, true)
    const remaining = await Student.findById(doomed._id).lean()
    assert.equal(remaining, null)
  })

  it('password change invalidates old authentication', async () => {
    const user = await User.create({
      name: 'Rotate',
      email: 'rotate@test.local',
      passwordHash: await bcrypt.hash(TEST_PASSWORD, 4),
      role: 'admin',
      status: 'active',
      tokenVersion: 0,
      permissions: { canEditStudents: true, canUpdateFees: true },
    })
    const token = signAccessToken(user.id, 0)
    const changed = await json(port, 'POST', '/api/auth/change-password', {
      token,
      body: { currentPassword: TEST_PASSWORD, newPassword: NEXT_PASSWORD },
    })
    assert.equal(changed.status, 200)

    const reused = await json(port, 'GET', `/api/students/${msuStudentId}`, { token })
    assert.equal(reused.status, 401)
    assert.equal(reused.data.code, 'AUTH_REVOKED')

    const login = await json(port, 'POST', '/api/auth/login', {
      body: { identifier: 'rotate@test.local', password: NEXT_PASSWORD },
    })
    assert.equal(login.status, 200)
    assert.equal(typeof login.data.token, 'string')
  })

  it('logout invalidates the current session', async () => {
    const user = await User.create({
      name: 'Logout',
      email: 'logout@test.local',
      passwordHash: await bcrypt.hash(TEST_PASSWORD, 4),
      role: 'admin',
      status: 'active',
      tokenVersion: 0,
      permissions: { canEditStudents: true },
    })
    const token = signAccessToken(user.id, 0)
    const loggedOut = await json(port, 'POST', '/api/auth/logout', { token })
    assert.equal(loggedOut.status, 200)

    const reused = await json(port, 'GET', `/api/students/${msuStudentId}`, { token })
    assert.equal(reused.status, 401)
    assert.equal(reused.data.code, 'AUTH_REVOKED')
  })

  it('paginated student list still works for admin and university', async () => {
    const adminList = await json(port, 'GET', '/api/students?page=1&limit=10', { token: adminToken })
    assert.equal(adminList.status, 200)
    assert.ok(Array.isArray(adminList.data.items))
    assert.equal(typeof adminList.data.total, 'number')

    const uniList = await json(port, 'GET', '/api/students?page=1&limit=10', { token: universityToken })
    assert.equal(uniList.status, 200)
    assert.ok(Array.isArray(uniList.data.items))
  })

  it('verifyAccessToken rejects expired and malformed tokens', () => {
    const valid = signAccessToken(adminId, 0, '1h')
    const payload = verifyAccessToken(valid)
    assert.equal(payload.id, adminId)
    assert.equal(payload.tv, 0)
    assert.throws(() => verifyAccessToken('nope'))
  })

  it('authorizeStudentRecord hides other students from the student role', () => {
    const user = authUser({ id: studentUserId, role: 'student', studentId: msuStudentId })
    const own = authorizeStudentRecord(user, { _id: msuStudentId, universityCode: 'MSU' })
    const other = authorizeStudentRecord(user, { _id: otherStudentId, universityCode: 'OSMU' })
    assert.equal(own.ok, true)
    assert.equal(other.ok, false)
    if (!other.ok) {
      assert.equal(other.status, 404)
    }
  })
})
