import 'dotenv/config'
import crypto from 'node:crypto'
import dns from 'node:dns'
import path from 'node:path'
import express, { type NextFunction, type Request, type Response } from 'express'
import cors from 'cors'
import helmet from 'helmet'
import jwt from 'jsonwebtoken'
import mongoose, { Schema } from 'mongoose'
import multer from 'multer'
import nodemailer from 'nodemailer'
import bcrypt from 'bcryptjs'
import { z } from 'zod'

const isVercel = !!process.env.VERCEL
const env = z.object({
  MONGODB_URI: isVercel ? z.string().optional() : z.string().min(1),
  PORT: z.coerce.number().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  DNS_SERVERS: z.string().optional(),
  JWT_SECRET: isVercel ? z.string().optional() : z.string().min(32),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
}).parse(process.env)

const jwtSecret = env.JWT_SECRET || 'fallback-secret-for-vercel-build-only'

if (env.DNS_SERVERS) dns.setServers(env.DNS_SERVERS.split(',').map((server) => server.trim()))

const userSchema = new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['student', 'admin', 'super-admin'], required: true },
  studentId: { type: Schema.Types.ObjectId, ref: 'Student' },
}, { timestamps: true })

const studentSchema = new Schema({
  sdmId: { type: String, required: true, unique: true, trim: true },
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  phone: String,
  passportNumber: { type: String, required: true, trim: true },
  aadhaarNumber: { type: String, select: false },
  address: String,
  state: String,
  city: String,
  pinCode: String,
  father: { name: String, phone: String, email: String },
  mother: { name: String, phone: String, email: String },
  universityId: { type: Schema.Types.ObjectId, ref: 'University', required: true },
  session: String,
  admissionType: { type: String, enum: ['fresh', 'transferred', 're-admission'] },
  packageType: { type: String, enum: ['yearly', 'one-time'] },
  feeOverrides: { type: Schema.Types.Mixed, default: {} },
  paymentStatus: { type: String, enum: ['paid', 'pending', 'partial', 'overdue'], default: 'pending' },
}, { timestamps: true })

const universitySchema = new Schema({
  name: { type: String, required: true, trim: true },
  code: { type: String, required: true, unique: true, uppercase: true, trim: true },
  location: { type: String, required: true },
  session: { type: String, required: true },
  currencyNote: String,
  grandTotal: { usd: Number, rub: Number },
  years: [{
    year: { type: Number, required: true },
    tuitionFee: Schema.Types.Mixed,
    tuitionFeeRub: Number,
    hostelFee: String,
    hostelFeeRub: Number,
    medicalInsurance: String,
    medicalInsuranceRub: Number,
    otherChargesRub: Number,
    messFee: Schema.Types.Mixed,
    adminCharge: Number,
    totalFee: { usd: Number, rub: Number },
  }],
  notes: [String],
  active: { type: Boolean, default: true },
}, { timestamps: true })

const paymentSchema = new Schema({
  studentId: { type: Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
  receiptNo: { type: String, required: true, unique: true },
  amountUsd: { type: Number, min: 0 },
  exchangeRate: { type: Number, min: 0 },
  amountInr: { type: Number, required: true, min: 0 },
  mode: { type: String, enum: ['Online', 'Cash', 'Cheque', 'UPI', 'Bank Transfer'], required: true },
  status: { type: String, enum: ['pending', 'success', 'failed'], default: 'pending' },
  proof: { fileName: String, filePath: String, mimeType: String },
  paymentLinkToken: { type: String, unique: true, sparse: true },
  paymentLinkExpiresAt: Date,
  paymentLinkSentAt: Date,
  collectedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  description: String,
}, { timestamps: true })

const activitySchema = new Schema({
  id: { type: String, required: true },
  adminName: { type: String, required: true },
  adminEmail: { type: String, required: true },
  action: { type: String, required: true },
  description: { type: String, required: true },
  timestamp: { type: String, required: true },
  ipAddress: { type: String, default: '103.21.124.89' },
  location: { type: String, default: 'New Delhi, India' },
}, { timestamps: true })

const User = mongoose.model('User', userSchema)
const Student = mongoose.model('Student', studentSchema)
const University = mongoose.model('University', universitySchema)
const Payment = mongoose.model('Payment', paymentSchema)
const ActivityLog = mongoose.model('Activity', activitySchema)

const app = express()
const upload = multer({
  storage: multer.diskStorage({
    destination: path.resolve('uploads'),
    filename: (_request, file, callback) => callback(null, `${crypto.randomUUID()}${path.extname(file.originalname)}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
})

app.use(helmet())
app.use(cors({ origin: env.CORS_ORIGIN.split(','), credentials: true }))
app.use(express.json({ limit: '1mb' }))
app.use('/uploads', express.static(path.resolve('uploads')))

const authenticate = (roles?: string[]) => (request: Request, response: Response, next: NextFunction) => {
  try {
    const token = request.headers.authorization?.replace('Bearer ', '')
    const payload = jwt.verify(token ?? '', jwtSecret) as { id: string; role: string }
    if (roles && !roles.includes(payload.role)) return response.status(403).json({ error: 'Forbidden' })
    response.locals.user = payload
    next()
  } catch {
    response.status(401).json({ error: 'Authentication required' })
  }
}

app.get('/api/health', (_request, response) => response.json({ database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' }))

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
    const body = z.object({
      identifier: z.string().min(2),
      password: z.string().min(1)
    }).parse(request.body)

    const identifierLower = body.identifier.trim().toLowerCase()
    const passwordTrim = body.password.trim()

    // 1. Check if the identifier is a Student SDM ID (starts with "rus-sdm-")
    if (identifierLower.startsWith('rus-sdm-')) {
      const student = await Student.findOne({ sdmId: new RegExp(`^${identifierLower}$`, 'i') })
      if (!student) {
        return response.status(401).json({ error: 'Invalid SDM ID or Contact number' })
      }

      // Check password against student phone
      const studentPhoneNormalized = student.phone ? student.phone.replace(/\s+/g, '') : ''
      const inputPhoneNormalized = passwordTrim.replace(/\s+/g, '')

      if (!studentPhoneNormalized || studentPhoneNormalized !== inputPhoneNormalized) {
        return response.status(401).json({ error: 'Invalid SDM ID or Contact number' })
      }

      // Get or create User document linked to this student
      let user = await User.findOne({ studentId: student._id })
      if (!user) {
        const passwordHash = await bcrypt.hash(passwordTrim, 12)
        user = await User.create({
          name: student.name,
          email: student.email,
          passwordHash,
          role: 'student',
          studentId: student._id
        })
      }

      const token = jwt.sign({ id: user.id, role: 'student' }, jwtSecret, { expiresIn: '8h' })
      return response.json({
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: 'student',
          studentId: student._id
        }
      })
    }

    // 2. Otherwise, treat as Admin/Super-Admin email login
    const user = await User.findOne({ email: identifierLower }).select('+passwordHash')
    if (!user || !await bcrypt.compare(passwordTrim, user.passwordHash)) {
      return response.status(401).json({ error: 'Invalid email or password' })
    }

    const token = jwt.sign({ id: user.id, role: user.role }, jwtSecret, { expiresIn: '8h' })
    response.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        studentId: user.studentId
      }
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

app.get('/api/students', authenticate(['admin', 'super-admin']), async (_request, response, next) => {
  try { response.json(await Student.find().populate('universityId').sort({ createdAt: -1 })) } catch (error) { next(error) }
})
app.get('/api/students/:id', authenticate(), async (request, response, next) => {
  try { response.json(await Student.findById(request.params.id).populate('universityId')) } catch (error) { next(error) }
})
app.post('/api/students', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try { response.status(201).json(await Student.create(request.body)) } catch (error) { next(error) }
})
app.patch('/api/students/:id', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try { response.json(await Student.findByIdAndUpdate(request.params.id, request.body, { new: true, runValidators: true })) } catch (error) { next(error) }
})

app.get('/api/students/:id/payments', authenticate(), async (request, response, next) => {
  try { response.json(await Payment.find({ studentId: request.params.id }).sort({ createdAt: -1 })) } catch (error) { next(error) }
})
app.post('/api/students/:id/payments', authenticate(['admin', 'super-admin']), upload.single('proof'), async (request, response, next) => {
  try {
    const amountUsd = request.body.amountUsd ? Number(request.body.amountUsd) : undefined
    const exchangeRate = request.body.exchangeRate ? Number(request.body.exchangeRate) : undefined
    const amountInr = amountUsd && exchangeRate ? Math.round(amountUsd * exchangeRate) : Number(request.body.amountInr)
    const payment = await Payment.create({
      studentId: request.params.id as any,
      receiptNo: `RCP-${Date.now()}`,
      amountUsd,
      exchangeRate,
      amountInr,
      mode: request.body.mode,
      status: request.body.status ?? 'success',
      proof: request.file && { fileName: request.file.originalname, filePath: `/uploads/${request.file.filename}`, mimeType: request.file.mimetype },
      collectedBy: response.locals.user?.id as any,
      description: request.body.description,
    })
    response.status(201).json(payment)
  } catch (error) { next(error) }
})

app.get('/api/activities', async (_request, response, next) => {
  try {
    const logs = await ActivityLog.find().sort({ createdAt: -1 }).limit(200)
    response.json(logs)
  } catch (error) { next(error) }
})

app.post('/api/activities', async (request, response, next) => {
  try {
    const log = await ActivityLog.create({
      id: request.body.id || `act-${Date.now()}`,
      adminName: request.body.adminName || 'Dr. Rajesh Kumar',
      adminEmail: request.body.adminEmail || 'admin@ruseducation.in',
      action: request.body.action || 'ACTIVITY',
      description: request.body.description || '',
      timestamp: request.body.timestamp || new Date().toISOString(),
      ipAddress: request.body.ipAddress || '103.21.124.89',
      location: request.body.location || 'New Delhi, India',
    })
    response.status(201).json(log)
  } catch (error) { next(error) }
})

app.post('/api/payments/:id/send-link', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try {
    const payment = await Payment.findById(request.params.id).populate('studentId')
    if (!payment) return response.status(404).json({ error: 'Payment not found' })
    if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS || !env.SMTP_FROM) return response.status(503).json({ error: 'SMTP is not configured' })
    const token = crypto.randomBytes(32).toString('hex')
    payment.paymentLinkToken = token
    payment.paymentLinkExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    payment.paymentLinkSentAt = new Date()
    await payment.save()
    const student = payment.studentId as unknown as { email: string; name: string }
    const link = `${env.CORS_ORIGIN}/pay/${token}`
    await nodemailer.createTransport({ host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_PORT === 465, auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } }).sendMail({ from: env.SMTP_FROM, to: student.email, subject: 'FeeFlow payment link', text: `Hello ${student.name}, pay your fee securely: ${link}` })
    response.json({ paymentLink: link })
  } catch (error) { next(error) }
})

app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
  const message = error instanceof Error ? error.message : 'Internal server error'
  response.status(400).json({ error: message })
})

async function seedDefaultAdmins() {
  try {
    const defaultAdmins = [
      { name: 'Administrator', email: 'admin@ruseducation.in', password: 'admin', role: 'admin' },
      { name: 'Super Administrator', email: 'superadmin@ruseducation.in', password: 'superadmin', role: 'super-admin' }
    ]
    for (const adminData of defaultAdmins) {
      const exists = await User.exists({ email: adminData.email })
      if (!exists) {
        const passwordHash = await bcrypt.hash(adminData.password, 12)
        await User.create({
          name: adminData.name,
          email: adminData.email,
          passwordHash,
          role: adminData.role
        })
        console.log(`Seeded default admin user: ${adminData.email}`)
      }
    }
  } catch (error: any) {
    console.error('Error seeding default admins:', error.message)
  }
}

export { seedDefaultAdmins }

if (!process.env.VERCEL) {
  mongoose.connect(env.MONGODB_URI)
    .then(async () => {
      await Promise.all(['users', 'students', 'universities', 'payments'].map((name) =>
        mongoose.connection.createCollection(name).catch((error: { code?: number }) => {
          if (error.code !== 48) throw error
        })
      ))
      await seedDefaultAdmins()
      app.listen(env.PORT, () => console.log(`FeeFlow API running on port ${env.PORT}`))
    })
    .catch((error) => { console.error('MongoDB connection failed:', error.message); process.exit(1) })
}

export default app
