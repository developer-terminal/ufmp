process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = 'test-jwt-secret-value-32chars-min!!'
process.env.JWT_EXPIRES_IN = '8h'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/unused-review-fixes-test'
process.env.CORS_ORIGIN = 'http://localhost:5173,https://app.example.test'
process.env.PORT = '4031'
// SMS counts as configured here so the request reaches the "not implemented" branch (the unconfigured branch is covered in phase7).
process.env.SMS_PROVIDER = 'test-provider'
process.env.SMS_API_KEY = 'test-key'
process.env.UPLOAD_DIR = 'storage/test-review-fixes-uploads'
process.env.UPLOAD_LEGACY_DIR = 'storage/test-review-fixes-legacy'

import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import type { Express } from 'express'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'

const PASSWORD = 'Strong-Passw0rd!'

describe('review fixes: authorization, integrity, and audit regressions', { timeout: 180_000 }, () => {
  let mongod: MongoMemoryServer
  let server: http.Server
  let base = ''
  let app: Express
  let models: typeof import('./models.js')
  let signAccessToken: (id: string, tv: number) => string

  let superA = { id: '', token: '' }
  let superB = { id: '', token: '' }
  let adminMsu = { id: '', token: '' }
  let studentMsu = ''
  let studentPsu = ''
  let clearancePsu = ''
  let paymentPsu = ''

  async function call(method: string, path: string, token?: string, body?: unknown, form?: FormData) {
    const headers: Record<string, string> = {}
    if (token) headers.Authorization = `Bearer ${token}`
    let payload: BodyInit | undefined
    if (form) payload = form
    else if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
      payload = JSON.stringify(body)
    }
    const res = await fetch(base + path, { method, headers, body: payload })
    const text = await res.text()
    let json: any = null
    try { json = text ? JSON.parse(text) : null } catch { json = text }
    return { status: res.status, json }
  }

  before(async () => {
    ;({ default: app } = await import('./index.js'))
    models = await import('./models.js')
    signAccessToken = (await import('./authTokens.js')).signAccessToken

    mongod = await MongoMemoryServer.create()
    await mongoose.connect(mongod.getUri())
    server = http.createServer(app)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`

    const passwordHash = await bcrypt.hash(PASSWORD, 4)
    const perms = { canEditStudents: true, canUpdateFees: true, canProcessClearance: true, canViewReports: true, canDeleteStudents: true }
    const sA = await models.User.create({ name: 'Super A', email: 'sa@review.test', passwordHash, role: 'super-admin', status: 'active', tokenVersion: 0 })
    const sB = await models.User.create({ name: 'Super B', email: 'sb@review.test', passwordHash, role: 'super-admin', status: 'active', tokenVersion: 0 })
    const aM = await models.User.create({ name: 'Admin MSU', email: 'msu@review.test', passwordHash, role: 'admin', status: 'active', tokenVersion: 0, managedUniversityCodes: ['MSU'], permissions: perms })
    superA = { id: String(sA._id), token: signAccessToken(String(sA._id), 0) }
    superB = { id: String(sB._id), token: signAccessToken(String(sB._id), 0) }
    adminMsu = { id: String(aM._id), token: signAccessToken(String(aM._id), 0) }

    const msu = await models.Student.create({ name: 'MSU Student', sdmId: 'rus-sdm-91001', universityCode: 'MSU', university: 'Mari State University', phone: '9100000001', totalFee: 1000, paidFee: 0, pendingFee: 1000, academicFee: 1000 })
    const psu = await models.Student.create({ name: 'PSU Student', sdmId: 'rus-sdm-91002', universityCode: 'PSU', university: 'Pskov State University', phone: '9100000002', email: 'psu.student@review.test', totalFee: 1000, paidFee: 0, pendingFee: 1000, academicFee: 1000 })
    studentMsu = String(msu._id)
    studentPsu = String(psu._id)

    const clr = await models.Clearance.create({ studentId: psu._id, studentName: 'PSU Student', sdmId: 'rus-sdm-91002', feeType: 'tuition', amount: 100, status: 'pending' })
    clearancePsu = String(clr._id)

    const pay = await models.Payment.create({ studentId: psu._id, receiptNo: 'RCP-REVIEW-1', amountInr: 100, collectedBy: aM._id })
    paymentPsu = String(pay._id)
  })

  after(async () => {
    server?.close()
    await mongoose.disconnect()
    await mongod?.stop()
  })

  describe('cross-university isolation', () => {
    it('admin cannot approve a clearance belonging to another university', async () => {
      const r = await call('PATCH', `/api/clearances/${clearancePsu}`, adminMsu.token, { status: 'approved' })
      assert.equal(r.status, 403)
      const row = await models.Clearance.findById(clearancePsu).lean() as any
      assert.equal(row.status, 'pending')
    })

    it('admin cannot create a clearance without linking a student', async () => {
      const r = await call('POST', '/api/clearances', adminMsu.token, { studentName: 'Nobody', feeType: 'tuition' })
      assert.equal(r.status, 400)
      assert.equal(r.json.code, 'CLEARANCE_STUDENT_REQUIRED')
    })

    it('admin cannot upload a receipt tagged to another university student', async () => {
      const pdf = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(64, 0x20)])
      const form = new FormData()
      form.append('receipt', new Blob([pdf], { type: 'application/pdf' }), 'r.pdf')
      form.append('studentId', studentPsu)
      const r = await call('POST', '/api/uploads/receipt', adminMsu.token, undefined, form)
      assert.equal(r.status, 403)
    })

    it('admin cannot send a payment link for another university student', async () => {
      const r = await call('POST', `/api/payments/${paymentPsu}/send-link`, adminMsu.token)
      assert.equal(r.status, 403)
    })
  })

  describe('edit-request approval gate', () => {
    it('admin without an approved request cannot change status, passout, or year', async () => {
      const status = await call('PATCH', `/api/students/${studentMsu}/status`, adminMsu.token, { status: 'Rusticated' })
      const passout = await call('PATCH', `/api/students/${studentMsu}/passout`, adminMsu.token, {})
      const year = await call('PATCH', `/api/students/${studentMsu}/year`, adminMsu.token, { year: 2 })
      assert.equal(status.status, 403)
      assert.equal(status.json.code, 'EDIT_NOT_APPROVED')
      assert.equal(passout.status, 403)
      assert.equal(year.status, 403)
    })

    it('admin with an approved request may change status', async () => {
      await models.EditRequest.create({
        studentId: studentMsu,
        studentName: 'MSU Student',
        sdmId: 'rus-sdm-91001',
        requestType: 'student-edit',
        requestedById: adminMsu.id,
        requestedByName: 'Admin MSU',
        status: 'approved',
      })
      const r = await call('PATCH', `/api/students/${studentMsu}/status`, adminMsu.token, { status: 'Rusticated' })
      assert.equal(r.status, 200)
    })
  })

  describe('student record integrity', () => {
    it('rejects changing a student SDM ID to one already in use', async () => {
      const r = await call('PATCH', `/api/students/${studentMsu}`, superA.token, { sdmId: 'rus-sdm-91002' })
      assert.equal(r.status, 409)
      assert.equal(r.json.code, 'DUPLICATE_SDM_ID')
    })
  })

  describe('staff account safeguards', () => {
    it('rejects a short password on admin creation', async () => {
      const r = await call('POST', '/api/admin-users', superA.token, { name: 'Weak', email: 'weak@review.test', password: 'short', role: 'admin' })
      assert.equal(r.status, 400)
    })

    it('rejects a short password on university user creation', async () => {
      const r = await call('POST', '/api/university-users', superA.token, { name: 'Uni', email: 'uni@review.test', password: 'short', universityCode: 'MSU' })
      assert.equal(r.status, 400)
    })

    it('rejects a super-admin deleting their own account', async () => {
      const r = await call('DELETE', `/api/admin-users/${superA.id}`, superA.token)
      assert.equal(r.status, 409)
    })

    it('allows a super-admin to delete another super-admin while one remains', async () => {
      const r = await call('DELETE', `/api/admin-users/${superB.id}`, superA.token)
      assert.equal(r.status, 200)
    })

    it('rejects demoting the last remaining super-admin', async () => {
      const r = await call('PATCH', `/api/admin-users/${superA.id}`, superA.token, { role: 'admin' })
      assert.equal(r.status, 409)
    })

    it('rejects a new password with leading or trailing spaces', async () => {
      const r = await call('POST', '/api/auth/change-password', adminMsu.token, { currentPassword: PASSWORD, newPassword: 'Spaced-Pass12 ' })
      assert.equal(r.status, 422)
    })
  })

  describe('university records and notifications', () => {
    it('returns 404 when updating a university that does not exist', async () => {
      const r = await call('PATCH', `/api/universities/${new mongoose.Types.ObjectId()}`, superA.token, { name: 'Ghost' })
      assert.equal(r.status, 404)
    })

    it('refuses SMS reminders instead of reporting a silent success', async () => {
      const r = await call('POST', '/api/students/notify', superA.token, { studentIds: [studentPsu], channels: ['sms'] })
      assert.equal(r.status, 501)
      assert.equal(r.json.code, 'SMS_NOT_IMPLEMENTED')
      const fresh = await models.Student.findById(studentPsu).lean() as any
      assert.equal(fresh.lastFeeReminderAt, undefined)
    })
  })

  describe('audit log data', () => {
    it('does not stamp a fabricated IP or location on audit rows', async () => {
      const row = new models.ActivityLog({
        id: 'act-test', adminName: 'x', adminEmail: 'x@x', action: 'TEST', description: 'd', timestamp: new Date().toISOString(),
      })
      assert.equal(row.ipAddress, 'unknown')
      assert.equal(row.location, 'unknown')
    })
  })

  describe('approval consumption (server-side, one accepted edit per approval)', () => {
    it('an approval covers one accepted edit and is then spent', async () => {
      const approval = await models.EditRequest.create({
        studentId: studentMsu, studentName: 'MSU Student', sdmId: 'rus-sdm-91001', requestType: 'student-edit',
        requestedById: adminMsu.id, requestedByName: 'Admin MSU', status: 'approved',
      })
      const first = await call('PATCH', `/api/students/${studentMsu}/status`, adminMsu.token, { status: 'Studying' })
      assert.equal(first.status, 200)
      const spent = await models.EditRequest.findById(approval._id).lean() as any
      assert.equal(spent.status, 'used')
      const second = await call('PATCH', `/api/students/${studentMsu}/status`, adminMsu.token, { status: 'Rusticated' })
      assert.equal(second.status, 403)
      assert.equal(second.json.code, 'EDIT_NOT_APPROVED')
    })

    it('a failed edit releases the approval so the admin can retry', async () => {
      const approval = await models.EditRequest.create({
        studentId: studentMsu, studentName: 'MSU Student', sdmId: 'rus-sdm-91001', requestType: 'student-edit',
        requestedById: adminMsu.id, requestedByName: 'Admin MSU', status: 'approved',
      })
      const failed = await call('PATCH', `/api/students/${studentMsu}/status`, adminMsu.token, { status: 'Not a real status' })
      assert.equal(failed.status, 400)
      const restored = await models.EditRequest.findById(approval._id).lean() as any
      assert.equal(restored.status, 'approved')
    })

    it('marking an already-consumed approval used is a harmless no-op for its owner', async () => {
      const approval = await models.EditRequest.create({
        studentId: studentMsu, studentName: 'MSU Student', sdmId: 'rus-sdm-91001', requestType: 'student-edit',
        requestedById: adminMsu.id, requestedByName: 'Admin MSU', status: 'used',
      })
      const r = await call('PATCH', `/api/edit-requests/${approval._id}`, adminMsu.token, { status: 'used' })
      assert.equal(r.status, 200)
    })
  })

  describe('browser session cookie', () => {
    async function loginCookie(identifier: string, password: string) {
      const res = await fetch(base + '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      })
      return { status: res.status, setCookie: res.headers.get('set-cookie') || '', cookie: (res.headers.get('set-cookie') || '').split(';')[0] }
    }

    it('login sets an HttpOnly, SameSite session cookie that alone authenticates', async () => {
      const login = await loginCookie('msu@review.test', PASSWORD)
      assert.equal(login.status, 200)
      assert.match(login.setCookie, /^ufm_session=/)
      assert.match(login.setCookie, /HttpOnly/i)
      assert.match(login.setCookie, /SameSite=Lax/i)
      const me = await fetch(base + '/api/auth/me', { headers: { Cookie: login.cookie } })
      assert.equal(me.status, 200)
    })

    it('rejects a cookie-authenticated write sent from a foreign origin', async () => {
      const login = await loginCookie('msu@review.test', PASSWORD)
      const r = await fetch(base + '/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: login.cookie, Origin: 'https://evil.example' },
        body: JSON.stringify({ currentPassword: PASSWORD, newPassword: 'Another-Passw0rd!' }),
      })
      assert.equal(r.status, 403)
    })

    it('logout clears the session cookie', async () => {
      const login = await loginCookie('msu@review.test', PASSWORD)
      const r = await fetch(base + '/api/auth/logout', { method: 'POST', headers: { Cookie: login.cookie } })
      assert.equal(r.status, 200)
      assert.match(r.headers.get('set-cookie') || '', /ufm_session=;.*Max-Age=0/)
    })
  })

  describe('shared login rate limit', () => {
    it('counts attempts in MongoDB so every instance shares one window', async () => {
      const { consumeLoginAttempt, resetLoginRateLimit } = await import('./loginRateLimit.js')
      await resetLoginRateLimit()
      let last: { ok: boolean } = { ok: true }
      for (let i = 0; i < 6; i++) last = await consumeLoginAttempt('10.0.0.9', 'victim@review.test')
      assert.equal(last.ok, false)
      assert.ok((await models.LoginAttempt.countDocuments({})) >= 1)
      await resetLoginRateLimit()
    })
  })

  describe('public links', () => {
    it('builds emailed links from a single origin, never the comma-joined CORS list', async () => {
      const { appPublicOrigin } = await import('./env.js')
      const origin = appPublicOrigin()
      assert.equal(origin.includes(','), false)
      assert.equal(origin.endsWith('/'), false)
      assert.equal(origin, 'http://localhost:5173')
    })
  })
})
