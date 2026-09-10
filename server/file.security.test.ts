process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = 'test-jwt-secret-value-32chars-min!!'
process.env.JWT_EXPIRES_IN = '8h'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/unused-file-security-test'
process.env.CORS_ORIGIN = 'http://localhost:5173'
process.env.PORT = '4014'
process.env.UPLOAD_DIR = 'storage/test-private-uploads'
process.env.UPLOAD_LEGACY_DIR = 'storage/test-legacy-uploads'
process.env.UPLOAD_MAX_BYTES = '1048576'

import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import type { Express } from 'express'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { uploadConfig } from './uploadConfig.js'

type JsonResult = { status: number; data: Record<string, unknown> }
type TokenSigner = (userId: string, tokenVersion: number) => string

const PASSWORD = 'password12ab'

function pdfBuffer(extra = 'test') {
  return Buffer.from(`%PDF-1.4\n${extra}\n%%EOF`)
}

async function json(
  port: number,
  method: string,
  urlPath: string,
  opts: { token?: string; body?: unknown } = {},
): Promise<JsonResult> {
  const headers: Record<string, string> = {}
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json'
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`
  const response = await fetch(`http://127.0.0.1:${port}${urlPath}`, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  })
  const data = await response.json().catch(() => ({})) as Record<string, unknown>
  return { status: response.status, data }
}

async function uploadReceipt(
  port: number,
  token: string,
  file: { buffer: Buffer; name: string; mime: string },
  studentId?: string,
) {
  const form = new FormData()
  form.append('receipt', new Blob([file.buffer], { type: file.mime }), file.name)
  if (studentId) form.append('studentId', studentId)
  const response = await fetch(`http://127.0.0.1:${port}/api/uploads/receipt`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  })
  const data = await response.json().catch(() => ({})) as Record<string, unknown>
  return { status: response.status, data }
}

describe('Phase 6 upload and document security', { timeout: 120_000 }, () => {
  let mongod: MongoMemoryServer
  let server: http.Server
  let port: number
  let app: Express
  let signAccessToken: TokenSigner
  let Student: typeof import('./models.js')['Student']
  let User: typeof import('./models.js')['User']
  let Payment: typeof import('./models.js')['Payment']
  let StoredFile: typeof import('./models.js')['StoredFile']

  let msuStudentId = ''
  let osmuStudentId = ''
  let msuFileId = ''
  let osmuLegacyName = 'legacy-osmu-proof.pdf'
  let adminToken = ''
  let uniAToken = ''
  let uniBToken = ''
  let studentAToken = ''

  before(async () => {
    fs.mkdirSync(uploadConfig.dir, { recursive: true })
    fs.mkdirSync(uploadConfig.legacyDir, { recursive: true })

    const tokens = await import('./authTokens.js')
    signAccessToken = tokens.signAccessToken
    ;({ default: app } = await import('./index.js'))
    ;({ Student, User, Payment, StoredFile } = await import('./models.js'))

    mongod = await MongoMemoryServer.create()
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
      name: 'File MSU',
      sdmId: 'rus-sdm-file-msu',
      universityCode: 'MSU',
      university: 'Mari State University',
    })
    msuStudentId = String(msu._id)

    const osmu = await Student.create({
      name: 'File OSMU',
      sdmId: 'rus-sdm-file-osmu',
      universityCode: 'OSMU',
      university: 'Orenburg State Medical University',
      paymentHistory: [{ installmentNo: 1, receiptUrl: `/uploads/${osmuLegacyName}`, status: 'success' }],
    })
    osmuStudentId = String(osmu._id)

    fs.writeFileSync(path.join(uploadConfig.legacyDir, osmuLegacyName), pdfBuffer('osmu'))
    await Payment.create({
      studentId: osmu._id,
      receiptNo: 'RCP-OSMU-LEGACY',
      amountInr: 1000,
      collectedBy: new mongoose.Types.ObjectId(),
      proof: { fileName: 'osmu.pdf', filePath: `/uploads/${osmuLegacyName}`, mimeType: 'application/pdf' },
    })

    const admin = await User.create({
      name: 'File Admin',
      email: 'file-admin@test.local',
      passwordHash,
      role: 'admin',
      status: 'active',
      managedUniversityCodes: ['MSU'],
    })
    adminToken = signAccessToken(String(admin._id), 0)

    const uniA = await User.create({
      name: 'MSU Portal',
      email: 'file-msu-uni@test.local',
      passwordHash,
      role: 'university',
      status: 'active',
      universityCode: 'MSU',
      universityName: 'Mari State University',
    })
    uniAToken = signAccessToken(String(uniA._id), 0)

    const uniB = await User.create({
      name: 'OSMU Portal',
      email: 'file-osmu-uni@test.local',
      passwordHash,
      role: 'university',
      status: 'active',
      universityCode: 'OSMU',
      universityName: 'Orenburg State Medical University',
    })
    uniBToken = signAccessToken(String(uniB._id), 0)

    const studentUser = await User.create({
      name: 'File Student',
      email: 'file-student@test.local',
      passwordHash,
      role: 'student',
      status: 'active',
      studentId: msu._id,
      universityCode: 'MSU',
    })
    studentAToken = signAccessToken(String(studentUser._id), 0)

    const uploaded = await uploadReceipt(port, adminToken, {
      buffer: pdfBuffer('msu'),
      name: 'receipt.pdf',
      mime: 'application/pdf',
    }, msuStudentId)
    assert.equal(uploaded.status, 201)
    msuFileId = String(uploaded.data.fileId)
  })

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()))
    })
    await mongoose.disconnect()
    await mongod.stop()
  })

  it('rejects unauthenticated file download', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/api/files/${msuFileId}`)
    assert.equal(res.status, 401)
  })

  it('valid owner can download their file', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/api/files/${msuFileId}`, {
      headers: { Authorization: `Bearer ${studentAToken}` },
    })
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('content-type'), 'application/pdf')
  })

  it('student A cannot access student B file', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/api/files/${osmuLegacyName}`, {
      headers: { Authorization: `Bearer ${studentAToken}` },
    })
    assert.equal(res.status, 404)
  })

  it('university A cannot access university B file', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/api/files/${osmuLegacyName}`, {
      headers: { Authorization: `Bearer ${uniAToken}` },
    })
    assert.equal(res.status, 403)
  })

  it('university B can access its own student legacy receipt', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/api/files/${osmuLegacyName}`, {
      headers: { Authorization: `Bearer ${uniBToken}` },
    })
    assert.equal(res.status, 200)
  })

  it('rejects invalid MIME upload', async () => {
    const bad = await uploadReceipt(port, adminToken, {
      buffer: Buffer.from('#!/bin/bash\necho pwned'),
      name: 'evil.pdf',
      mime: 'application/pdf',
    }, msuStudentId)
    assert.equal(bad.status, 400)
    assert.equal(bad.data.code, 'UPLOAD_TYPE_UNKNOWN')
  })

  it('rejects dangerous filename extension even when MIME is spoofed', async () => {
    const bad = await uploadReceipt(port, adminToken, {
      buffer: pdfBuffer('bad'),
      name: '../../etc/passwd.exe',
      mime: 'application/pdf',
    }, msuStudentId)
    assert.equal(bad.status, 400)
  })

  it('rejects oversized upload', async () => {
    const big = Buffer.alloc(uploadConfig.maxBytes + 1, 0x25)
    big.write('%PDF-1.4', 0)
    const form = new FormData()
    form.append('receipt', new Blob([big], { type: 'application/pdf' }), 'big.pdf')
    form.append('studentId', msuStudentId)
    const response = await fetch(`http://127.0.0.1:${port}/api/uploads/receipt`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: form,
    })
    assert.equal(response.status, 413)
  })

  it('rejects path traversal in file id', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/api/files/..%2F..%2Fetc%2Fpasswd`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    assert.equal(res.status, 400)
  })

  it('documents API no longer exposes public file paths', async () => {
    const docs = await json(port, 'GET', `/api/students/${osmuStudentId}/documents`, { token: uniBToken })
    assert.equal(docs.status, 200)
    const items = docs.data.items as Array<Record<string, unknown>>
    assert.ok(items.length > 0)
    assert.equal(String(items[0].downloadUrl).startsWith('/api/files/'), true)
    assert.equal('filePath' in items[0], false)
  })

  it('public /uploads static route is not available', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/uploads/${osmuLegacyName}`)
    assert.notEqual(res.status, 200)
  })

  it('creates StoredFile metadata on upload', async () => {
    const count = await StoredFile.countDocuments({ studentId: msuStudentId })
    assert.ok(count >= 1)
  })
})

describe('Phase 6 upload security helpers', () => {
  it('detects pdf magic bytes', async () => {
    const { detectFileType, assertAllowedUpload } = await import('./uploadSecurity.js')
    const buf = Buffer.from('%PDF-1.4\n')
    assert.equal(detectFileType(buf)?.mime, 'application/pdf')
    assert.doesNotThrow(() => assertAllowedUpload(buf, 'safe.pdf', 'application/pdf'))
  })
})
