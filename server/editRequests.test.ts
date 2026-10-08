process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = 'test-jwt-secret-value-32chars-min!!'
process.env.JWT_EXPIRES_IN = '8h'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/unused-edit-request-test'
process.env.CORS_ORIGIN = 'http://localhost:5173'
process.env.PORT = '4023'

import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import type { Express } from 'express'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'
import {
  FEE_TOTALS_REQUEST,
  STUDENT_EDIT_REQUEST,
  approvedOwnedRequestQuery,
  pendingRequestQuery,
} from './editRequests.js'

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

describe('edit request query helpers', () => {
  it('scopes pending requests to the requester', () => {
    const query = pendingRequestQuery('stu-1', STUDENT_EDIT_REQUEST, 'admin-a', 'sdm-1') as Record<string, unknown>
    assert.equal(query.status, 'pending')
    assert.equal(query.requestedById, 'admin-a')
  })

  it('scopes approved overrides to the requester', () => {
    const query = approvedOwnedRequestQuery({
      requestedById: 'admin-a',
      requestType: FEE_TOTALS_REQUEST,
      studentIds: ['stu-1', 'sdm-1'],
    }) as Record<string, unknown>
    assert.equal(query.status, 'approved')
    assert.equal(query.requestedById, 'admin-a')
  })

  it('does not match when requester is missing', () => {
    const query = approvedOwnedRequestQuery({
      requestedById: '',
      requestType: STUDENT_EDIT_REQUEST,
      studentIds: ['stu-1'],
    }) as Record<string, unknown>
    assert.deepEqual(query._id, { $exists: false })
  })
})

describe('edit request ownership and inbox', { timeout: 120_000 }, () => {
  let mongod: MongoMemoryServer
  let server: http.Server
  let port: number
  let app: Express
  let signAccessToken: TokenSigner
  let Student: typeof import('./models.js')['Student']
  let studentId = ''
  let adminAToken = ''
  let adminBToken = ''
  let superToken = ''

  before(async () => {
    const tokens = await import('./authTokens.js')
    signAccessToken = tokens.signAccessToken
    ;({ default: app } = await import('./index.js'))
    ;({ Student } = await import('./models.js'))
    const User = (await import('./models.js')).User

    mongod = await MongoMemoryServer.create()
    await mongoose.connect(mongod.getUri())
    server = http.createServer(app)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Failed to bind test server')
    port = address.port

    const passwordHash = await bcrypt.hash(PASSWORD, 4)
    const student = await Student.create({
      name: 'Edit Student',
      sdmId: 'rus-sdm-88001',
      universityCode: 'MSU',
      university: 'Mari State University',
      email: 'edit.student@test.local',
      phone: '9880000001',
      totalFee: 5000,
      paidFee: 1000,
      pendingFee: 4000,
      academicFee: 5000,
    })
    studentId = String(student._id)

    const adminA = await User.create({
      name: 'Admin A',
      email: 'admin.a@test.local',
      passwordHash,
      role: 'admin',
      status: 'active',
      tokenVersion: 0,
      permissions: { canEditStudents: true, canUpdateFees: true },
    })
    const adminB = await User.create({
      name: 'Admin B',
      email: 'admin.b@test.local',
      passwordHash,
      role: 'admin',
      status: 'active',
      tokenVersion: 0,
      permissions: { canEditStudents: true, canUpdateFees: true },
    })
    const superAdmin = await User.create({
      name: 'Super',
      email: 'super.edit@test.local',
      passwordHash,
      role: 'super-admin',
      status: 'active',
      tokenVersion: 0,
    })

    adminAToken = signAccessToken(adminA.id, 0)
    adminBToken = signAccessToken(adminB.id, 0)
    superToken = signAccessToken(superAdmin.id, 0)
  })

  after(async () => {
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())))
    await mongoose.disconnect()
    await mongod.stop()
  })

  it('lets admin A and admin B raise separate pending requests', async () => {
    const fromA = await json(port, 'POST', '/api/edit-requests', {
      token: adminAToken,
      body: { studentId, studentName: 'Edit Student', sdmId: 'rus-sdm-88001' },
    })
    assert.equal(fromA.status, 201)

    const fromB = await json(port, 'POST', '/api/edit-requests', {
      token: adminBToken,
      body: { studentId, studentName: 'Edit Student', sdmId: 'rus-sdm-88001' },
    })
    assert.equal(fromB.status, 201)
  })

  it('shows A the request in the navbar inbox and hides it from B', async () => {
    const inboxA = await json(port, 'GET', '/api/edit-requests?inbox=1', { token: adminAToken })
    const inboxB = await json(port, 'GET', '/api/edit-requests?inbox=1', { token: adminBToken })
    const inboxSuper = await json(port, 'GET', '/api/edit-requests?inbox=1', { token: superToken })

    const listA = Array.isArray(inboxA.data) ? inboxA.data as unknown as Array<Record<string, unknown>> : []
    const listB = Array.isArray(inboxB.data) ? inboxB.data as unknown as Array<Record<string, unknown>> : []
    const listSuper = Array.isArray(inboxSuper.data) ? inboxSuper.data as unknown as Array<Record<string, unknown>> : []

    assert.equal(inboxA.status, 200)
    assert.ok(listA.length >= 1)
    assert.equal(listA.every((row) => String(row.requestedByEmail || '').includes('admin.a') || String(row.requestedByName) === 'Admin A'), true)
    assert.equal(listB.every((row) => String(row.requestedByName) === 'Admin B'), true)
    assert.ok(listSuper.length >= 2)
    assert.equal(listSuper.every((row) => row.status === 'pending'), true)
  })

  it('after Super Admin approves A, only A can edit student details', async () => {
    const listA = await json(port, 'GET', '/api/edit-requests', { token: adminAToken })
    const rows = Array.isArray(listA.data) ? listA.data as unknown as Array<Record<string, unknown>> : []
    const pendingA = rows.find((row) => row.status === 'pending' && String(row.requestType || 'student-edit') !== 'fee-totals')
    assert.ok(pendingA?._id)

    const approved = await json(port, 'PATCH', `/api/edit-requests/${pendingA!._id}`, {
      token: superToken,
      body: { status: 'approved' },
    })
    assert.equal(approved.status, 200)

    const asB = await json(port, 'PATCH', `/api/students/${studentId}`, {
      token: adminBToken,
      body: { name: 'Hacked by B' },
    })
    assert.equal(asB.status, 403)

    const asA = await json(port, 'PATCH', `/api/students/${studentId}`, {
      token: adminAToken,
      body: { name: 'Edited by A' },
    })
    assert.equal(asA.status, 200)
    assert.equal(asA.data.name, 'Edited by A')
  })

  it('allows admin to update fee totals directly without approval', async () => {
    const asB = await json(port, 'PATCH', `/api/students/${studentId}/fees`, {
      token: adminBToken,
      body: { totalFee: 99999, paidFee: 1, academicFee: 99999, remark: 'b override' },
    })
    assert.equal(asB.status, 200)
    assert.equal(Number(asB.data.totalFee), 99999)

    const asA = await json(port, 'PATCH', `/api/students/${studentId}/fees`, {
      token: adminAToken,
      body: { totalFee: 7777, paidFee: 1000, academicFee: 7777, remark: 'a override' },
    })
    assert.equal(asA.status, 200)
    assert.equal(Number(asA.data.totalFee), 7777)
  })
})
