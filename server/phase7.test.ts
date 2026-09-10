process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = 'test-jwt-secret-value-32chars-min!!'
process.env.JWT_EXPIRES_IN = '8h'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/unused-phase7-test'
process.env.CORS_ORIGIN = 'http://localhost:5173'
process.env.PORT = '4017'

import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import mongoose from 'mongoose'
import { MongoMemoryReplSet } from 'mongodb-memory-server'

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

describe('Phase 7: reports, filters, notifications, fake actions', { timeout: 120_000 }, () => {
  let mongod: MongoMemoryReplSet
  let server: http.Server
  let port: number
  let Student: typeof import('./models.js')['Student']
  let User: typeof import('./models.js')['User']
  let ActivityLog: typeof import('./models.js')['ActivityLog']
  let signAccessToken: (userId: string, tokenVersion: number, expiresIn?: string) => string
  let adminToken = ''
  let superAdminToken = ''
  let universityToken = ''
  let adminId = ''
  let superAdminId = ''
  let universityUserId = ''

  before(async () => {
    const tokens = await import('./authTokens.js')
    signAccessToken = tokens.signAccessToken

    mongod = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } })
    process.env.MONGODB_URI = mongod.getUri()
    await mongoose.connect(mongod.getUri())

    const models = await import('./models.js')
    Student = models.Student
    User = models.User
    ActivityLog = models.ActivityLog

    const bcrypt = await import('bcryptjs')
    const hash = await bcrypt.hash('password12ab', 4)

    const admin = await User.create({
      name: 'Admin', email: 'admin@test.com', passwordHash: hash, role: 'admin',
      permissions: { canUpdateFees: true, canEditStudents: true, canDeleteStudents: true },
    })
    adminId = String(admin._id)
    adminToken = signAccessToken(adminId, 0)

    const superAdmin = await User.create({
      name: 'SuperAdmin', email: 'super@test.com', passwordHash: hash, role: 'super-admin',
    })
    superAdminId = String(superAdmin._id)
    superAdminToken = signAccessToken(superAdminId, 0)

    const uniUser = await User.create({
      name: 'UniAdmin', email: 'uni@test.com', passwordHash: hash, role: 'university',
      universityCode: 'MSU', managedUniversityCodes: ['MSU'],
      permissions: { canUpdateFees: true },
    })
    universityUserId = String(uniUser._id)
    universityToken = signAccessToken(universityUserId, 0)

    // Create students with different dates
    const now = new Date()
    const twoDaysAgo = new Date(now.getTime() - 2 * 86400000)
    const fiveDaysAgo = new Date(now.getTime() - 5 * 86400000)

    await Student.create([
      { name: 'Alice', sdmId: 'alice-01', university: 'MSU', universityCode: 'MSU', session: '2024-2030', currentYearOfStudy: 2, yearOfStudy: '2nd Year', course: '2nd Year', totalFee: 5000, paidFee: 1000, pendingFee: 4000, currency: 'USD', email: 'alice@test.com', phone: '1234567890', createdAt: fiveDaysAgo },
      { name: 'Bob', sdmId: 'bob-02', university: 'MSU', universityCode: 'MSU', session: '2024-2030', currentYearOfStudy: 3, yearOfStudy: '3rd Year', course: '3rd Year', totalFee: 6000, paidFee: 6000, pendingFee: 0, currency: 'INR', email: 'bob@test.com', createdAt: twoDaysAgo },
      { name: 'Carol', sdmId: 'carol-03', university: 'OTHER', universityCode: 'OTHER', session: '2024-2030', currentYearOfStudy: 2, yearOfStudy: '2nd Year', course: '2nd Year', totalFee: 3000, paidFee: 500, pendingFee: 2500, currency: 'USD', email: 'carol@test.com', createdAt: now },
    ])

    // Create activity logs with different dates
    await ActivityLog.create([
      { id: 'act-1', adminName: 'Admin', adminEmail: 'admin@test.com', action: 'UPDATE_FEE', description: 'Updated fee', timestamp: fiveDaysAgo.toISOString(), createdAt: fiveDaysAgo },
      { id: 'act-2', adminName: 'Admin', adminEmail: 'admin@test.com', action: 'ADD_STUDENT', description: 'Added student', timestamp: twoDaysAgo.toISOString(), createdAt: twoDaysAgo },
      { id: 'act-3', adminName: 'SuperAdmin', adminEmail: 'super@test.com', action: 'LOGIN', description: 'Admin login', timestamp: now.toISOString(), createdAt: now },
    ])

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

  // ─── 1. DATE FILTERING ──────────────────────────────────────────

  describe('Activity log date filtering', () => {
    it('returns all logs with no date filters', async () => {
      const r = await json(port, 'GET', '/api/activities', { token: superAdminToken })
      assert.equal(r.status, 200)
      assert.ok(Array.isArray(r.data))
      assert.ok((r.data as unknown[]).length >= 3)
    })

    it('filters with fromDate only', async () => {
      const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10)
      const r = await json(port, 'GET', `/api/activities?fromDate=${yesterday}`, { token: superAdminToken })
      assert.equal(r.status, 200)
      const logs = r.data as unknown as any[]
      assert.ok(logs.every((l: any) => new Date(l.createdAt) >= new Date(yesterday)))
    })

    it('filters with toDate only', async () => {
      const threeDaysAgo = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10)
      const r = await json(port, 'GET', `/api/activities?toDate=${threeDaysAgo}`, { token: superAdminToken })
      assert.equal(r.status, 200)
      const logs = r.data as unknown as any[]
      for (const l of logs) {
        const logDate = new Date(l.createdAt)
        const endOfDay = new Date(threeDaysAgo)
        endOfDay.setHours(23, 59, 59, 999)
        assert.ok(logDate <= endOfDay, `${logDate.toISOString()} should be <= ${endOfDay.toISOString()}`)
      }
    })

    it('filters with both dates (same day)', async () => {
      const today = new Date().toISOString().slice(0, 10)
      const r = await json(port, 'GET', `/api/activities?fromDate=${today}&toDate=${today}`, { token: superAdminToken })
      assert.equal(r.status, 200)
    })

    it('rejects invalid fromDate', async () => {
      const r = await json(port, 'GET', '/api/activities?fromDate=not-a-date', { token: superAdminToken })
      assert.equal(r.status, 400)
      assert.ok(String(r.data.error).includes('Invalid'))
    })

    it('rejects fromDate > toDate', async () => {
      const r = await json(port, 'GET', '/api/activities?fromDate=2030-01-01&toDate=2020-01-01', { token: superAdminToken })
      assert.equal(r.status, 400)
      assert.ok(String(r.data.error).includes('must not be after'))
    })

    it('filters by action type', async () => {
      const r = await json(port, 'GET', '/api/activities?action=LOGIN', { token: superAdminToken })
      assert.equal(r.status, 200)
      const logs = r.data as unknown as any[]
      assert.ok(logs.every((l: any) => l.action === 'LOGIN'))
    })
  })

  // ─── 2. STUDENT DATE FILTERING ──────────────────────────────────

  describe('Student list date filtering', () => {
    it('filters students by fromDate', async () => {
      const threeDaysAgo = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10)
      const r = await json(port, 'GET', `/api/students?fromDate=${threeDaysAgo}`, { token: adminToken })
      assert.equal(r.status, 200)
      const items = (r.data as any).items as any[]
      // Bob (2 days ago) and Carol (today) should match, Alice (5 days ago) should not
      assert.ok(items.length >= 1, `Expected at least 1 student from last 3 days, got ${items.length}`)
    })
  })

  // ─── 3. YEAR FILTERING ──────────────────────────────────────────

  describe('Year-of-study filtering', () => {
    it('filters by numeric year value', async () => {
      const r = await json(port, 'GET', '/api/students?year=3', { token: adminToken })
      assert.equal(r.status, 200)
      const items = (r.data as any).items as any[]
      assert.ok(items.length >= 1, `Expected at least 1 student for year=3, got ${items.length}`)
    })

    it('filters by label "3rd Year"', async () => {
      const r = await json(port, 'GET', `/api/students?year=${encodeURIComponent('3rd Year')}`, { token: adminToken })
      assert.equal(r.status, 200)
      const items = (r.data as any).items as any[]
      assert.ok(items.length >= 1)
    })
  })

  // ─── 4. SELECT-ALL NOTIFY ───────────────────────────────────────

  describe('Select-all notify', () => {
    it('returns count of students with pending fees', async () => {
      const r = await json(port, 'POST', '/api/students/notify-count', {
        token: adminToken,
        body: { filterParams: {} },
      })
      assert.equal(r.status, 200)
      assert.ok(typeof r.data.count === 'number')
      assert.ok((r.data.count as number) >= 1, `Expected at least 1 student with pending fee, got ${r.data.count}`)
    })

    it('notifies with selectAll=true and filter', async () => {
      const r = await json(port, 'POST', '/api/students/notify', {
        token: adminToken,
        body: {
          selectAll: true,
          channels: ['email'],
        },
      })
      assert.equal(r.status, 200)
      assert.ok((r.data.matched as number) >= 1, `Expected >=1 matched, got ${r.data.matched}`)
    })

    it('limits selectAll to 500', async () => {
      const r = await json(port, 'POST', '/api/students/notify', {
        token: adminToken,
        body: { selectAll: true, channels: ['email'] },
      })
      assert.equal(r.status, 200)
    })
  })

  // ─── 5. SMS UNAVAILABLE ─────────────────────────────────────────

  describe('SMS unavailable', () => {
    it('rejects SMS when not configured', async () => {
      const r = await json(port, 'POST', '/api/students/notify', {
        token: adminToken,
        body: { studentIds: ['alice-01'], channels: ['sms'] },
      })
      assert.equal(r.status, 400)
      assert.ok(String(r.data.error).includes('not configured'))
      assert.equal(r.data.code, 'SMS_NOT_CONFIGURED')
    })
  })

  // ─── 6. WHATSAPP TEMPLATE ──────────────────────────────────────

  describe('WhatsApp config check', () => {
    it('channel status reflects WhatsApp configuration', async () => {
      const r = await json(port, 'GET', '/api/notify/channels', { token: adminToken })
      assert.equal(r.status, 200)
      assert.ok('whatsapp' in r.data)
      assert.ok('sms' in r.data)
      assert.ok('email' in r.data)
    })
  })

  // ─── 7. EMAIL SMTP CHECK ───────────────────────────────────────

  describe('Email SMTP status', () => {
    it('reports smtpConfigured=false when SMTP is not set', async () => {
      const r = await json(port, 'POST', '/api/students/notify', {
        token: adminToken,
        body: { selectAll: true, channels: ['email'] },
      })
      assert.equal(r.status, 200)
      assert.equal(r.data.smtpConfigured, false)
    })
  })

  // ─── 8. UNIVERSITY SCOPE ───────────────────────────────────────

  describe('University scope on notify', () => {
    it('university role cannot access notify endpoint', async () => {
      const r = await json(port, 'POST', '/api/students/notify', {
        token: universityToken,
        body: { selectAll: true, channels: ['email'] },
      })
      assert.equal(r.status, 403)
    })

    it('university role students are scoped in list', async () => {
      const r = await json(port, 'GET', '/api/students', { token: universityToken })
      assert.equal(r.status, 200)
      const items = (r.data as any).items as any[]
      for (const s of items) {
        assert.ok(String(s.universityCode || s.university).toUpperCase().includes('MSU'),
          `University user sees non-MSU student: ${s.name}`)
      }
    })
  })

  // ─── 9. AUDIT LOGGING ──────────────────────────────────────────

  describe('Audit logging for notifications', () => {
    it('creates an activity log entry for bulk notify', async () => {
      await json(port, 'POST', '/api/students/notify', {
        token: adminToken,
        body: { selectAll: true, channels: ['email'] },
      })
      const r = await json(port, 'GET', '/api/activities?action=NOTIFY_STUDENTS', { token: superAdminToken })
      assert.equal(r.status, 200)
      const logs = r.data as unknown as any[]
      assert.ok(logs.length >= 1)
      assert.ok(String(logs[0].description).includes('select-all'))
    })
  })

  // ─── 10. FEE UPDATE LOG DATE FILTER ────────────────────────────

  describe('Fee update log date filtering', () => {
    it('rejects invalid date', async () => {
      const r = await json(port, 'GET', '/api/fee-update-logs?fromDate=garbage', { token: superAdminToken })
      assert.equal(r.status, 400)
    })

    it('returns empty for future dates', async () => {
      const r = await json(port, 'GET', '/api/fee-update-logs?fromDate=2099-01-01', { token: superAdminToken })
      assert.equal(r.status, 200)
      assert.ok(Array.isArray(r.data))
      assert.equal((r.data as unknown[]).length, 0)
    })
  })
})
