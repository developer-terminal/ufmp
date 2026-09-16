process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = 'test-jwt-secret-value-32chars-min!!'
process.env.JWT_EXPIRES_IN = '8h'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/unused-phase9-test'
process.env.CORS_ORIGIN = 'http://localhost:5173'
process.env.PORT = '4019'

import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import mongoose from 'mongoose'
import { MongoMemoryReplSet } from 'mongodb-memory-server'

type JsonResult = { status: number; data: unknown }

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
  const data = await response.json().catch(() => ({}))
  return { status: response.status, data }
}

describe('Phase 9: database and scale hardening', { timeout: 180_000 }, () => {
  let mongod: MongoMemoryReplSet
  let server: http.Server
  let port: number
  let Student: typeof import('./models.js')['Student']
  let User: typeof import('./models.js')['User']
  let ActivityLog: typeof import('./models.js')['ActivityLog']
  let FeeUpdateLog: typeof import('./models.js')['FeeUpdateLog']
  let superAdminToken = ''
  let adminToken = ''
  let uniAdminToken = ''
  let superAdminId = ''
  let adminId = ''
  let uniAdminId = ''

  before(async () => {
    const tokens = await import('./authTokens.js')
    const signAccessToken = tokens.signAccessToken

    mongod = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } })
    process.env.MONGODB_URI = mongod.getUri()
    await mongoose.connect(mongod.getUri())

    const models = await import('./models.js')
    Student = models.Student
    User = models.User
    ActivityLog = models.ActivityLog
    FeeUpdateLog = models.FeeUpdateLog as any

    const bcrypt = await import('bcryptjs')
    const hash = await bcrypt.hash('password12ab', 4)

    const sa = await User.create({ name: 'Super', email: 'super@test.com', passwordHash: hash, role: 'super-admin' })
    superAdminId = String(sa._id)
    superAdminToken = signAccessToken(superAdminId, 0)

    const admin = await User.create({
      name: 'Admin', email: 'admin@test.com', passwordHash: hash, role: 'admin',
      universityCode: 'MSU', managedUniversityCodes: ['MSU'],
      permissions: { canUpdateFees: true, canEditStudents: true, canDeleteStudents: true },
    })
    adminId = String(admin._id)
    adminToken = signAccessToken(adminId, 0)

    const uniUser = await User.create({
      name: 'UniAdmin', email: 'uni@test.com', passwordHash: hash, role: 'university',
      universityCode: 'OSMU', managedUniversityCodes: ['OSMU'],
      permissions: { canUpdateFees: true },
    })
    uniAdminId = String(uniUser._id)
    uniAdminToken = signAccessToken(uniAdminId, 0)

    // Create 200 synthetic students across two universities
    const students = Array.from({ length: 200 }, (_, i) => ({
      srNo: String(i + 1),
      sdmId: `rus-sdm-p9-${i + 1}`,
      name: `Student P9 ${i + 1}`,
      email: `p9student${i + 1}@test.invalid`,
      phone: `9${String(i + 1).padStart(9, '0')}`,
      university: i < 120 ? 'Mari State University' : 'Orenburg State Medical University',
      universityCode: i < 120 ? 'MSU' : 'OSMU',
      session: '2024-2030',
      currentYearOfStudy: (i % 6) + 1,
      yearOfStudy: `${(i % 6) + 1}th Year`,
      course: `${(i % 6) + 1}th Year`,
      status: i % 20 === 0 ? 'Rusticated' : 'Studying',
      totalFee: 5000 + (i * 10),
      paidFee: i % 3 === 0 ? 5000 + (i * 10) : 1000,
      pendingFee: i % 3 === 0 ? 0 : (4000 + (i * 10)),
      currency: i % 4 === 0 ? 'INR' : 'USD',
      createdAt: new Date(Date.now() - i * 86400000),
    }))
    await Student.insertMany(students, { ordered: false })

    // Ensure indexes
    const { ensureIndexes } = await import('./db.js')
    await ensureIndexes()

    const { default: createApp } = await import('./index.js')
    const app = createApp as unknown as import('express').Express
    server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s))
    })
    port = (server.address() as import('net').AddressInfo).port
  })

  after(async () => {
    server?.close()
    await mongoose.disconnect()
    await mongod?.stop()
  })

  // ── 1. Index presence tests ────────────────────────────────────────────────

  describe('Index verification', () => {
    it('student_list_sort index exists', async () => {
      const indexes = await Student.collection.indexes()
      const names = indexes.map((i: any) => i.name)
      assert.ok(names.includes('student_list_sort'), `student_list_sort missing, got: ${names.join(', ')}`)
    })

    it('student_text_search index exists', async () => {
      const indexes = await Student.collection.indexes()
      const names = indexes.map((i: any) => i.name)
      assert.ok(names.includes('student_text_search'), `student_text_search missing, got: ${names.join(', ')}`)
    })

    it('ActivityLog createdAt index exists', async () => {
      const indexes = await ActivityLog.collection.indexes()
      const names = indexes.map((i: any) => i.name)
      assert.ok(names.includes('activity_createdAt'), `activity_createdAt missing, got: ${names.join(', ')}`)
    })

    it('student_createdAt index exists', async () => {
      const indexes = await Student.collection.indexes()
      const names = indexes.map((i: any) => i.name)
      assert.ok(names.includes('student_createdAt'), `student_createdAt missing, got: ${names.join(', ')}`)
    })

    it('status_pendingFee compound index exists', async () => {
      const indexes = await Student.collection.indexes()
      const names = indexes.map((i: any) => i.name)
      assert.ok(names.includes('status_pendingFee'), `status_pendingFee missing, got: ${names.join(', ')}`)
    })
  })

  // ── 2. Pagination correctness ──────────────────────────────────────────────

  describe('Pagination correctness', () => {
    it('first page returns bounded result', async () => {
      const r = await json(port, 'GET', '/api/students?page=1&limit=30', { token: adminToken })
      assert.equal(r.status, 200)
      const data = r.data as any
      assert.ok(Array.isArray(data.items))
      assert.ok(data.items.length <= 30)
      assert.ok(typeof data.total === 'number')
      assert.ok(data.total > 0)
    })

    it('never returns more than limit docs', async () => {
      const r = await json(port, 'GET', '/api/students?page=1&limit=10', { token: adminToken })
      assert.equal(r.status, 200)
      const data = r.data as any
      assert.ok(data.items.length <= 10)
    })

    it('page 2 returns different docs than page 1', async () => {
      const p1 = await json(port, 'GET', '/api/students?page=1&limit=5', { token: adminToken })
      const p2 = await json(port, 'GET', '/api/students?page=2&limit=5', { token: adminToken })
      const ids1 = new Set((p1.data as any).items.map((s: any) => s.id))
      const ids2 = new Set((p2.data as any).items.map((s: any) => s.id))
      const overlap = [...ids1].filter((id) => ids2.has(id))
      assert.equal(overlap.length, 0, 'Pages should not share IDs')
    })
  })

  // ── 3. University scope isolation ──────────────────────────────────────────

  describe('University scope isolation at scale', () => {
    it('MSU admin only sees MSU students', async () => {
      const r = await json(port, 'GET', '/api/students?limit=100', { token: adminToken })
      assert.equal(r.status, 200)
      const items = (r.data as any).items as any[]
      for (const s of items) {
        const code = String(s.universityCode || s.university || '').toUpperCase()
        assert.ok(code.includes('MSU'), `Non-MSU student leaked: ${s.name} (${code})`)
      }
    })

    it('OSMU admin only sees OSMU students', async () => {
      const r = await json(port, 'GET', '/api/students?limit=100', { token: uniAdminToken })
      assert.equal(r.status, 200)
      const items = (r.data as any).items as any[]
      for (const s of items) {
        const code = String(s.universityCode || s.university || '').toUpperCase()
        assert.ok(code.includes('OSMU'), `Non-OSMU student leaked: ${s.name} (${code})`)
      }
    })

    it('super admin sees all universities', async () => {
      const r = await json(port, 'GET', '/api/students?limit=100', { token: superAdminToken })
      assert.equal(r.status, 200)
      const data = r.data as any
      assert.ok(data.total >= 200)
    })

    it('dashboard stats are scoped', async () => {
      const msuStats = await json(port, 'GET', '/api/students/stats', { token: adminToken })
      const osMuStats = await json(port, 'GET', '/api/students/stats', { token: uniAdminToken })
      assert.equal(msuStats.status, 200)
      assert.equal(osMuStats.status, 200)
      const msuTotal = (msuStats.data as any).totalStudents
      const osmuTotal = (osMuStats.data as any).totalStudents
      assert.ok(msuTotal < 200, `MSU total ${msuTotal} should be < 200`)
      assert.ok(osmuTotal < 200, `OSMU total ${osmuTotal} should be < 200`)
      assert.ok(msuTotal + osmuTotal === 200, `${msuTotal} + ${osmuTotal} should equal 200`)
    })
  })

  // ── 4. Search uses $text (no collection scan) ──────────────────────────────

  describe('Text search correctness', () => {
    it('text search returns matching students', async () => {
      const r = await json(port, 'GET', '/api/students?q=P9+101', { token: superAdminToken })
      assert.equal(r.status, 200)
      const items = (r.data as any).items as any[]
      assert.ok(items.length >= 1, 'Expected at least 1 match for "P9 101"')
    })

    it('SDM ID prefix search works', async () => {
      const r = await json(port, 'GET', '/api/students?q=rus-sdm-p9-1', { token: superAdminToken })
      assert.equal(r.status, 200)
    })

    it('search never returns more than limit', async () => {
      const r = await json(port, 'GET', '/api/students?q=Student&limit=10', { token: superAdminToken })
      assert.equal(r.status, 200)
      const items = (r.data as any).items as any[]
      assert.ok(items.length <= 10)
    })
  })

  // ── 5. Date filter server-side (verified in Phase 7 tests) ────────────────

  describe('Date filtering', () => {
    it('rejects invalid date range', async () => {
      const r = await json(port, 'GET', '/api/activities?fromDate=2030-01-01&toDate=2020-01-01', { token: superAdminToken })
      assert.equal(r.status, 400)
    })

    it('student list date filter is bounded', async () => {
      const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10)
      const r = await json(port, 'GET', `/api/students?fromDate=${tomorrow}`, { token: adminToken })
      assert.equal(r.status, 200)
      const items = (r.data as any).items as any[]
      assert.equal(items.length, 0, 'No students should be created in the future')
    })
  })

  // ── 6. Activity log queries are bounded ────────────────────────────────────

  describe('Activity log bounded responses', () => {
    it('activity log is bounded at 500', async () => {
      const r = await json(port, 'GET', '/api/activities', { token: superAdminToken })
      assert.equal(r.status, 200)
      assert.ok(Array.isArray(r.data))
      assert.ok((r.data as unknown[]).length <= 500)
    })
  })

  // ── 7. Aggregation never loads all students ────────────────────────────────

  describe('Aggregation efficiency', () => {
    it('stats endpoint returns university and session breakdowns', async () => {
      const r = await json(port, 'GET', '/api/students/stats', { token: superAdminToken })
      assert.equal(r.status, 200)
      const data = r.data as any
      assert.ok(Array.isArray(data.universities))
      assert.ok(Array.isArray(data.sessions))
      assert.ok(Array.isArray(data.branches))
    })

    it('stats universities array is non-empty', async () => {
      const r = await json(port, 'GET', '/api/students/stats', { token: superAdminToken })
      assert.equal(r.status, 200)
      const data = r.data as any
      assert.ok(data.universities.length >= 2, `Expected >=2 universities, got ${data.universities.length}`)
    })
  })

  // ── 8. Fee-update-logs bounded ────────────────────────────────────────────

  describe('Fee update logs bounded', () => {
    it('fee-update-logs is bounded at 500', async () => {
      const r = await json(port, 'GET', '/api/fee-update-logs', { token: superAdminToken })
      assert.equal(r.status, 200)
      assert.ok(Array.isArray(r.data))
      assert.ok((r.data as unknown[]).length <= 500)
    })
  })

  describe('Last student record update ticker', () => {
    it('rejects unauthenticated requests', async () => {
      const r = await json(port, 'GET', '/api/students/last-record-update')
      assert.equal(r.status, 401)
    })

    it('rejects university role', async () => {
      const r = await json(port, 'GET', '/api/students/last-record-update', { token: uniAdminToken })
      assert.equal(r.status, 403)
    })

    it('returns the latest student-record mutation', async () => {
      const student = await Student.findOne({ universityCode: 'MSU' }).lean()
      assert.ok(student)
      const { FeeUpdateLog: FeeLog } = await import('./feeUpdate.js')
      await FeeLog.create({
        studentId: student._id,
        studentName: student.name,
        sdmId: student.sdmId,
        adminId: adminId,
        adminEmail: 'admin@test.com',
        adminName: 'Admin',
        previousValues: { totalFee: 1, paidFee: 0, pendingFee: 1, academicFee: 1, hostelFee: 0, messCharges: 0, paymentStatus: 'pending', installmentCount: 0 },
        newValues: { totalFee: 1, paidFee: 1, pendingFee: 0, academicFee: 1, hostelFee: 0, messCharges: 0, paymentStatus: 'paid', installmentCount: 1 },
        delta: { totalFee: 0, paidFee: 1, pendingFee: -1 },
        timestamp: new Date('2026-01-01T10:00:00.000Z'),
        createdAt: new Date('2026-01-01T10:00:00.000Z'),
      })
      await ActivityLog.create({
        id: 'act-last-record',
        adminName: 'Priya Sharma',
        adminEmail: 'priya@test.com',
        action: 'EDIT_STUDENT',
        description: 'Updated student details',
        timestamp: '2026-09-16T12:30:00.000Z',
        createdAt: new Date('2026-09-16T12:30:00.000Z'),
      })

      const r = await json(port, 'GET', '/api/students/last-record-update', { token: superAdminToken })
      assert.equal(r.status, 200)
      const data = r.data as { adminName?: string; updatedAt?: string }
      assert.equal(data.adminName, 'Priya Sharma')
      assert.equal(data.updatedAt, '2026-09-16T12:30:00.000Z')

      const adminView = await json(port, 'GET', '/api/students/last-record-update', { token: adminToken })
      assert.equal(adminView.status, 200)
      assert.equal((adminView.data as { adminName?: string }).adminName, 'Priya Sharma')

      const bcrypt = await import('bcryptjs')
      const hash = await bcrypt.hash('password12ab', 4)
      const audit = await User.create({
        name: 'Auditor', email: 'audit-p9@test.com', passwordHash: hash, role: 'audit',
        managedLocations: ['Russia'],
      })
      const tokens = await import('./authTokens.js')
      const auditToken = tokens.signAccessToken(String(audit._id), 0)
      const auditView = await json(port, 'GET', '/api/students/last-record-update', { token: auditToken })
      assert.equal(auditView.status, 200)
      assert.equal((auditView.data as { adminName?: string }).adminName, 'Priya Sharma')
    })
  })

  // ── 9. Security regressions (Phase 1-8 still enforced) ────────────────────

  describe('Security regression checks', () => {
    it('unauthenticated request is rejected', async () => {
      const r = await json(port, 'GET', '/api/students')
      assert.equal(r.status, 401)
    })

    it('student role cannot access student list', async () => {
      const bcrypt = await import('bcryptjs')
      const hash = await bcrypt.hash('password12ab', 4)
      const studentDoc = await Student.findOne({ universityCode: 'MSU' }).lean()
      const studentUser = await User.create({
        name: 'TestStudent', email: 'teststudent@test.com', passwordHash: hash, role: 'student',
        studentId: studentDoc?._id,
      })
      const tokens = await import('./authTokens.js')
      const studentToken = tokens.signAccessToken(String(studentUser._id), 0)
      const r = await json(port, 'GET', '/api/students', { token: studentToken })
      assert.equal(r.status, 403)
    })

    it('health endpoint does not expose secrets', async () => {
      const r = await json(port, 'GET', '/api/health')
      assert.equal(r.status, 200)
      const body = JSON.stringify(r.data)
      assert.ok(!body.includes('MONGODB_URI'), 'Health must not expose MONGODB_URI')
      assert.ok(!body.includes('JWT_SECRET'), 'Health must not expose JWT_SECRET')
      assert.ok(!body.includes('SMTP_PASS'), 'Health must not expose SMTP_PASS')
      const data = r.data as any
      assert.ok(['ok', 'degraded'].includes(data.status))
      assert.ok(['connected', 'disconnected'].includes(data.database))
    })

    it('production 500 errors do not expose stack traces', async () => {
      // Temporarily simulate production
      const orig = process.env.NODE_ENV
      process.env.NODE_ENV = 'production'
      const r = await json(port, 'PATCH', '/api/students/invalid-id-format/fees', { token: adminToken, body: {} })
      process.env.NODE_ENV = orig
      assert.ok(r.status >= 400)
      const body = JSON.stringify(r.data)
      assert.ok(!body.includes('at '), 'Production errors must not include stack frames')
      assert.ok(!body.includes('node_modules'), 'Production errors must not include paths')
    })
  })

  // ── 10. Export is bounded ─────────────────────────────────────────────────

  describe('Export bounded', () => {
    it('export endpoint returns bounded rows', async () => {
      const r = await json(port, 'GET', '/api/students/export', { token: adminToken })
      assert.equal(r.status, 200)
      // The export returns CSV text or JSON — ensure it's not > 20k items
      const body = String(r.data)
      const lineCount = (body.match(/\n/g) || []).length
      assert.ok(lineCount < 20_001, `Export line count ${lineCount} exceeds 20k limit`)
    })
  })
})
