import crypto from 'node:crypto'
import path from 'node:path'
import os from 'node:os'
import fs from 'node:fs'
import express, { type NextFunction, type Request, type Response } from 'express'
import cors from 'cors'
import helmet from 'helmet'
import jwt from 'jsonwebtoken'
import multer from 'multer'
import nodemailer from 'nodemailer'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { env, jwtSecret } from './env.js'
import { connectDatabase, ensureDbConnected, ensureIndexes, isDbConnected } from './db.js'
import { errorHandler } from './errors.js'
import { authenticate, requestLogger } from './middleware.js'
import { User, Student, University, Payment, ActivityLog, SessionBatch, AppSettings, Clearance } from './models.js'
import { mapDbStudentToFrontend, mapFrontendToDb } from './studentMapper.js'
import {
  applyFeeUpdate,
  deleteStudentDocument,
  findStudentDocument,
  updateStudentDocument,
  FeeUpdateLog,
} from './feeUpdate.js'
import { feeUpdateBodySchema, loginBodySchema, studentBodySchema } from './schemas.js'

const isVercel = !!process.env.VERCEL

export const studentListFilter = {
  $or: [
    { universityCode: 'MSU' },
    { 'yearFees.0': { $exists: true } },
  ],
}

const app = express()
const uploadDir = isVercel ? path.join(os.tmpdir(), 'uploads') : path.resolve('uploads')
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true })
}

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    filename: (_request, file, callback) => callback(null, `${crypto.randomUUID()}${path.extname(file.originalname)}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
})

app.use(helmet())
app.use(cors({ origin: env.CORS_ORIGIN.split(','), credentials: true }))
app.use(express.json({ limit: '5mb' }))
app.use(requestLogger)
app.use('/api', ensureDbConnected)
app.use('/uploads', express.static(path.resolve('uploads')))

app.get('/api/health', (_request, response) => {
  response.json({
    status: 'ok',
    database: isDbConnected() ? 'connected' : 'disconnected',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  })
})

app.post('/api/auth/bootstrap-admin', async (request, response, next) => {
  try {
    if (await User.exists({})) return response.status(409).json({ error: 'An administrator already exists' })
    const body = z.object({ name: z.string().min(2), email: z.string().email(), password: z.string().min(12) }).parse(request.body)
    const user = await User.create({ ...body, passwordHash: await bcrypt.hash(body.password, 12), role: 'super-admin' })
    response.status(201).json({ id: user.id, email: user.email, role: user.role })
  } catch (error) { next(error) }
})

app.post('/api/auth/login', async (request, response, next) => {
  try {
    const body = loginBodySchema.parse(request.body)
    const identifierLower = body.identifier.trim().toLowerCase()
    const passwordTrim = body.password.trim()

    if (identifierLower.startsWith('rus-sdm-')) {
      let student = await Student.findOne({ sdmId: new RegExp(`^${identifierLower}$`, 'i'), ...studentListFilter })
      if (!student) {
        student = await Student.findOne({ sdmId: new RegExp(`^${identifierLower}$`, 'i') })
      }
      if (!student) {
        return response.status(401).json({ error: 'Invalid SDM ID or Contact number' })
      }

      const phone = student.phone || (student as any).contact || ''
      const studentPhoneNormalized = phone ? phone.replace(/\s+/g, '') : ''
      const inputPhoneNormalized = passwordTrim.replace(/\s+/g, '')

      if (!studentPhoneNormalized || studentPhoneNormalized !== inputPhoneNormalized) {
        return response.status(401).json({ error: 'Invalid SDM ID or Contact number' })
      }

      let user = await User.findOne({ studentId: student._id })
      if (!user) {
        user = await User.create({
          name: (student as any).name || (student as any).studentName,
          email: (student as any).email || `${student.sdmId}@ruseducation.in`,
          passwordHash: await bcrypt.hash(passwordTrim, 12),
          role: 'student',
          studentId: student._id,
        })
      }

      const token = jwt.sign({ id: user.id, role: 'student' }, jwtSecret)
      return response.json({
        token,
        user: { id: user.id, name: user.name, email: user.email, role: 'student', studentId: student._id },
      })
    }

    const user = await User.findOne({ email: identifierLower }).select('+passwordHash')
    if (!user || !await bcrypt.compare(passwordTrim, user.passwordHash)) {
      return response.status(401).json({ error: 'Invalid email or password' })
    }

    const token = jwt.sign({ id: user.id, role: user.role }, jwtSecret)
    response.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role, studentId: user.studentId },
    })
  } catch (error) { next(error) }
})

app.get('/api/universities', authenticate(), async (_request, response, next) => {
  try { response.json(await University.find({ active: true }).sort({ name: 1 })) } catch (error) { next(error) }
})
app.post('/api/universities', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try { response.status(201).json(await University.create(request.body)) } catch (error) { next(error) }
})
app.patch('/api/universities/:id', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try { response.json(await University.findByIdAndUpdate(request.params.id, request.body, { new: true, runValidators: true })) } catch (error) { next(error) }
})

app.get('/api/admin-users', authenticate(['super-admin', 'admin']), async (_request, response, next) => {
  try {
    response.json(await User.find({ role: { $in: ['admin', 'super-admin'] } }).sort({ createdAt: -1 }))
  } catch (error) { next(error) }
})

app.post('/api/admin-users', authenticate(['super-admin']), async (request, response, next) => {
  try {
    const { name, email, password, role, permissions } = request.body
    if (!name || !email || !password) {
      return response.status(400).json({ error: 'Name, email, and password are required' })
    }
    const user = await User.create({
      name: String(name).trim(),
      email: String(email).toLowerCase().trim(),
      passwordHash: await bcrypt.hash(String(password).trim(), 12),
      role: role || 'admin',
      permissions: permissions || {
        canEditStudents: true,
        canUpdateFees: true,
        canDeleteStudents: false,
        canManageUniversities: true,
        canViewReports: true,
        canProcessClearance: true,
      },
      status: 'active',
    })
    response.status(201).json(user)
  } catch (error) { next(error) }
})

app.patch('/api/admin-users/:id', authenticate(['super-admin']), async (request, response, next) => {
  try {
    const { name, email, password, role, permissions, status } = request.body
    const updateData: Record<string, any> = {}
    if (name) updateData.name = String(name).trim()
    if (email) updateData.email = String(email).toLowerCase().trim()
    if (role) updateData.role = role
    if (permissions) updateData.permissions = permissions
    if (status) updateData.status = status
    if (password && String(password).trim()) {
      updateData.passwordHash = await bcrypt.hash(String(password).trim(), 12)
    }
    const updated = await User.findByIdAndUpdate(request.params.id, updateData, { new: true })
    if (!updated) return response.status(404).json({ error: 'User not found' })
    response.json(updated)
  } catch (error) { next(error) }
})

app.delete('/api/admin-users/:id', authenticate(['super-admin']), async (request, response, next) => {
  try {
    const deleted = await User.findByIdAndDelete(request.params.id)
    if (!deleted) return response.status(404).json({ error: 'User not found' })
    response.json({ success: true })
  } catch (error) { next(error) }
})

app.get('/api/students', authenticate(['admin', 'super-admin']), async (_request, response, next) => {
  try {
    const docs = await Student.find(studentListFilter).sort({ srNo: 1, createdAt: -1 }).lean()
    response.json(docs.map((doc) => mapDbStudentToFrontend(doc)))
  } catch (error) { next(error) }
})

app.get('/api/students/:id', authenticate(), async (request, response, next) => {
  try {
    const doc = await findStudentDocument(Student, request.params.id, studentListFilter)
    if (!doc) return response.status(404).json({ error: 'Student not found', code: 'STUDENT_NOT_FOUND' })
    response.json(mapDbStudentToFrontend(doc))
  } catch (error) { next(error) }
})

app.post('/api/uploads/receipt', authenticate(['admin', 'super-admin']), upload.single('receipt'), async (request, response, next) => {
  try {
    if (!request.file) return response.status(400).json({ error: 'Receipt file is required' })
    response.status(201).json({
      url: `/uploads/${request.file.filename}`,
      fileName: request.file.originalname,
      mimeType: request.file.mimetype,
    })
  } catch (error) { next(error) }
})

app.post('/api/students', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try {
    studentBodySchema.parse(request.body)
    const payload = mapFrontendToDb(request.body)
    const created = await Student.create(payload)
    response.status(201).json(mapDbStudentToFrontend(created.toObject()))
  } catch (error) { next(error) }
})

app.patch('/api/students/:id', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try {
    studentBodySchema.parse(request.body)
    const payload = mapFrontendToDb(request.body)
    let updated = await updateStudentDocument(Student, request.params.id, payload, studentListFilter)
    if (!updated && request.body.sdmId) {
      updated = await updateStudentDocument(Student, String(request.body.sdmId), payload, studentListFilter)
    }
    if (!updated) return response.status(404).json({ error: 'Student not found', code: 'STUDENT_NOT_FOUND' })
    response.json(mapDbStudentToFrontend(updated))
  } catch (error) { next(error) }
})

app.patch('/api/students/:id/fees', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try {
    const body = feeUpdateBodySchema.parse(request.body)
    const adminUser = response.locals.user as { id: string; role: string }

    const result = await applyFeeUpdate(
      Student,
      Payment,
      request.params.id,
      {
        sdmId: body.sdmId,
        academicFee: body.academicFee,
        hostelFee: body.hostelFee,
        messCharges: body.messCharges,
        totalFee: body.totalFee,
        paidFee: body.paidFee,
        currency: body.currency,
        paymentStatus: body.paymentStatus,
        remark: body.remark ?? body.remarks,
        exchangeRate: body.exchangeRate,
        paymentHistory: body.paymentHistory,
        installments: body.installments,
      },
      { id: adminUser.id, role: adminUser.role, name: body.adminName, email: body.adminEmail },
      studentListFilter,
    )

    if (!result.ok) {
      return response.status(result.status).json({ error: result.error, code: 'FEE_UPDATE_FAILED' })
    }

    response.json(result.student)
  } catch (error) { next(error) }
})

app.delete('/api/students/:id', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try {
    const deleted = await deleteStudentDocument(Student, request.params.id, studentListFilter)
    if (!deleted) return response.status(404).json({ error: 'Student not found', code: 'STUDENT_NOT_FOUND' })
    response.json({ success: true })
  } catch (error) { next(error) }
})

app.get('/api/students/:id/payments', authenticate(), async (request, response, next) => {
  try {
    const student = await findStudentDocument(Student, request.params.id, studentListFilter)
    if (!student) return response.status(404).json({ error: 'Student not found' })
    response.json(await Payment.find({ studentId: student._id }).sort({ createdAt: -1 }))
  } catch (error) { next(error) }
})

app.post('/api/students/:id/payments', authenticate(['admin', 'super-admin']), upload.single('proof'), async (request, response, next) => {
  try {
    const student = await findStudentDocument(Student, request.params.id, studentListFilter)
    if (!student) return response.status(404).json({ error: 'Student not found' })

    const amountUsd = request.body.amountUsd ? Number(request.body.amountUsd) : undefined
    const exchangeRate = request.body.exchangeRate ? Number(request.body.exchangeRate) : undefined
    const amountInr = amountUsd && exchangeRate ? Math.round(amountUsd * exchangeRate) : Number(request.body.amountInr)

    const payment = await Payment.create({
      studentId: student._id,
      receiptNo: `RCP-${Date.now()}`,
      amountUsd,
      exchangeRate,
      amountInr,
      mode: request.body.mode || 'Online',
      status: request.body.status ?? 'success',
      proof: request.file && { fileName: request.file.originalname, filePath: `/uploads/${request.file.filename}`, mimeType: request.file.mimetype },
      collectedBy: response.locals.user?.id,
      description: request.body.description,
    })
    response.status(201).json(payment)
  } catch (error) { next(error) }
})

app.get('/api/activities', authenticate(['admin', 'super-admin']), async (_request, response, next) => {
  try {
    response.json(await ActivityLog.find().sort({ createdAt: -1 }).limit(200))
  } catch (error) { next(error) }
})

app.post('/api/activities', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try {
    const log = await ActivityLog.create({
      id: request.body.id || `act-${Date.now()}`,
      adminName: request.body.adminName || 'Administrator',
      adminEmail: request.body.adminEmail || 'admin@ruseducation.in',
      action: request.body.action || 'ACTIVITY',
      description: request.body.description || '',
      timestamp: request.body.timestamp || new Date().toISOString(),
      ipAddress: request.body.ipAddress || request.ip || 'unknown',
      location: request.body.location || 'unknown',
    })
    response.status(201).json(log)
  } catch (error) { next(error) }
})

app.get('/api/payments', authenticate(['admin', 'super-admin']), async (_request, response, next) => {
  try {
    const payments = await Payment.find().sort({ createdAt: -1 }).limit(500).populate('studentId', 'name sdmId')
    response.json(payments)
  } catch (error) { next(error) }
})

app.get('/api/fee-update-logs', authenticate(['admin', 'super-admin']), async (_request, response, next) => {
  try {
    const logs = await FeeUpdateLog.find().sort({ createdAt: -1 }).limit(200)
    response.json(logs)
  } catch (error) { next(error) }
})

const DEFAULT_SESSIONS = [
  { name: '2024-2030', startYear: 2024, endYear: 2030, status: 'active' },
  { name: '2023-2029', startYear: 2023, endYear: 2029, status: 'completed' },
  { name: '2025-2031', startYear: 2025, endYear: 2031, status: 'upcoming' },
  { name: '2022-2028', startYear: 2022, endYear: 2028, status: 'completed' },
  { name: '2026-2032', startYear: 2026, endYear: 2032, status: 'upcoming' },
]

app.get('/api/sessions', authenticate(['admin', 'super-admin']), async (_request, response, next) => {
  try {
    let docs = await SessionBatch.find().sort({ startYear: -1 })
    if (docs.length === 0) {
      docs = await SessionBatch.insertMany(DEFAULT_SESSIONS)
    }
    response.json(docs.map((s) => ({
      id: s.name,
      name: s.name,
      startYear: s.startYear,
      endYear: s.endYear,
      status: s.status,
    })))
  } catch (error) { next(error) }
})

app.post('/api/sessions', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try {
    const { name, startYear, endYear, status } = request.body
    const created = await SessionBatch.create({ name, startYear, endYear, status: status || 'upcoming' })
    response.status(201).json({ id: created.name, name: created.name, startYear: created.startYear, endYear: created.endYear, status: created.status })
  } catch (error) { next(error) }
})

app.patch('/api/sessions/:id', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try {
    const updated = await SessionBatch.findOneAndUpdate(
      { name: request.params.id },
      request.body,
      { new: true },
    )
    if (!updated) return response.status(404).json({ error: 'Session not found' })
    response.json({ id: updated.name, name: updated.name, startYear: updated.startYear, endYear: updated.endYear, status: updated.status })
  } catch (error) { next(error) }
})

app.delete('/api/sessions/:id', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try {
    const deleted = await SessionBatch.findOneAndDelete({ name: request.params.id })
    if (!deleted) return response.status(404).json({ error: 'Session not found' })
    response.json({ success: true })
  } catch (error) { next(error) }
})

app.get('/api/settings', authenticate(['admin', 'super-admin']), async (_request, response, next) => {
  try {
    let doc = await AppSettings.findOne({ key: 'global' })
    if (!doc) {
      doc = await AppSettings.create({ key: 'global', countries: [], branches: [] })
    }
    response.json(doc)
  } catch (error) { next(error) }
})

app.put('/api/settings', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try {
    const doc = await AppSettings.findOneAndUpdate(
      { key: 'global' },
      { countries: request.body.countries, branches: request.body.branches },
      { new: true, upsert: true },
    )
    response.json(doc)
  } catch (error) { next(error) }
})

app.get('/api/clearances', authenticate(['admin', 'super-admin']), async (_request, response, next) => {
  try {
    response.json(await Clearance.find().sort({ createdAt: -1 }).limit(200))
  } catch (error) { next(error) }
})

app.post('/api/clearances', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try {
    const created = await Clearance.create(request.body)
    response.status(201).json(created)
  } catch (error) { next(error) }
})

app.patch('/api/clearances/:id', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try {
    const updated = await Clearance.findByIdAndUpdate(request.params.id, request.body, { new: true })
    if (!updated) return response.status(404).json({ error: 'Clearance not found' })
    response.json(updated)
  } catch (error) { next(error) }
})

app.post('/api/payments/:id/send-link', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try {
    const payment = await Payment.findById(request.params.id).populate('studentId')
    if (!payment) return response.status(404).json({ error: 'Payment not found' })
    if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS || !env.SMTP_FROM) {
      return response.status(503).json({ error: 'SMTP is not configured' })
    }
    const token = crypto.randomBytes(32).toString('hex')
    payment.paymentLinkToken = token
    payment.paymentLinkExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    payment.paymentLinkSentAt = new Date()
    await payment.save()
    const student = payment.studentId as unknown as { email: string; name: string }
    const link = `${env.CORS_ORIGIN}/pay/${token}`
    await nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    }).sendMail({
      from: env.SMTP_FROM,
      to: student.email,
      subject: 'FeeFlow payment link',
      text: `Hello ${student.name}, pay your fee securely: ${link}`,
    })
    response.json({ paymentLink: link })
  } catch (error) { next(error) }
})

if (!isVercel && process.env.NODE_ENV === 'production') {
  const distPath = path.resolve('dist')
  if (fs.existsSync(distPath)) {
    app.use(express.static(distPath))
    app.get(/^(?!\/api).*/, (_request, response) => {
      response.sendFile(path.join(distPath, 'index.html'))
    })
  }
}

app.use(errorHandler)

export async function seedDefaultAdmins() {
  try {
    const defaultAdmins = [
      { name: 'Administrator', email: 'admin@ruseducation.in', password: 'admin', role: 'admin' as const },
      { name: 'Super Administrator', email: 'superadmin@ruseducation.in', password: 'superadmin', role: 'super-admin' as const },
    ]
    for (const adminData of defaultAdmins) {
      const exists = await User.exists({ email: adminData.email })
      if (!exists) {
        await User.create({
          name: adminData.name,
          email: adminData.email,
          passwordHash: await bcrypt.hash(adminData.password, 12),
          role: adminData.role,
        })
        console.log(`[seed] default admin: ${adminData.email}`)
      }
    }
  } catch (error: any) {
    console.error('[seed] error:', error.message)
  }
}

if (!isVercel) {
  connectDatabase()
    .then(async () => {
      await ensureIndexes()
      await seedDefaultAdmins()
      app.listen(env.PORT, () => console.log(`FeeFlow API running on port ${env.PORT}`))
    })
    .catch((error) => {
      console.error('[db] startup failed:', error.message)
      process.exit(1)
    })
}

export default app
