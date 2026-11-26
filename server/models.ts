import mongoose, { Schema } from 'mongoose'

const userSchema = new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['student', 'admin', 'super-admin', 'university', 'audit'], required: true },
  studentId: { type: Schema.Types.ObjectId, ref: 'Student' },
  universityId: String,
  universityCode: { type: String, index: true, uppercase: true, trim: true },
  universityName: { type: String },
  managedUniversityCodes: [{ type: String, uppercase: true, trim: true }],
  managedLocations: [{ type: String, trim: true }],
  permissions: { type: Schema.Types.Mixed, default: {} },
  status: { type: String, enum: ['active', 'inactive', 'suspended'], default: 'active' },
  tokenVersion: { type: Number, default: 0 },
  mustChangePassword: { type: Boolean, default: false },
  passwordResetTokenHash: { type: String, select: false },
  passwordResetExpires: { type: Date, select: false },
}, { timestamps: true })

userSchema.index({ studentId: 1 }, { unique: true, sparse: true })

const studentSchema = new Schema({
  srNo: String,
  sdmId: { type: String, trim: true, lowercase: true },
  name: String,
  studentName: String,
  email: String,
  phone: String,
  contact: String,
  passportNumber: String,
  aadhaarNumber: { type: String, select: false },
  address: String,
  state: String,
  city: String,
  pinCode: String,
  father: { name: String, phone: String, email: String },
  mother: { name: String, phone: String, email: String },
  fatherName: String,
  fatherPhone: String,
  fatherEmail: String,
  motherName: String,
  motherPhone: String,
  motherEmail: String,
  guardianName: String,
  guardianPhone: String,
  guardianRelation: String,
  university: String,
  universityId: String,
  universityCode: { type: String, uppercase: true, trim: true, index: true },
  session: String,
  sessionId: String,
  course: String,
  program: String,
  sourceCourse: String,
  sourceYearOfStudy: String,
  yearOfStudy: String,
  enrollmentYearOfStudy: Number,
  currentYearOfStudy: Number,
  yearManualOverride: Number,
  yearManualReason: String,
  yearLastAutoAdvancedOn: String,
  branch: String,
  branchName: String,
  counsellor: String,
  agentName: String,
  admissionType: String,
  mode: String,
  packageType: String,
  currency: String,
  status: String,
  accountSetupRequired: { type: Boolean, default: false },
  remark: String,
  adminId: String,
  hostelBlock: String,
  hostelRoom: String,
  academicFee: Number,
  hostelFee: Number,
  messCharges: Number,
  messOptedIn: { type: Boolean, default: false },
  messReceived: { type: Number, default: 0 },
  messPending: { type: Number, default: 0 },
  otac: { type: Number, default: 0 },
  otacOptedIn: { type: Boolean, default: false },
  otacReceived: { type: Number, default: 0 },
  otacPending: { type: Number, default: 0 },
  tuitionReceived: Number,
  tuitionPending: Number,
  otherCharges: Number,
  totalFee: Number,
  paidFee: Number,
  pendingFee: Number,
  overdueFee: { type: Number, default: 0 },
  paymentStatus: { type: String, enum: ['paid', 'pending', 'partial', 'overdue'], default: 'pending' },
  paidInUniv_1stSem: Number,
  paidInUniv_2ndSem: Number,
  paidInUniversity: Schema.Types.Mixed,
  yearFees: [{
    academicYear: String,
    tuitionFixed: Number, tuitionReceived: Number, tuitionPending: Number,
    hostelFixed: Number, hostelReceived: Number, hostelPending: Number,
    messFixed: Number, messReceived: Number, messPending: Number,
    otacFixed: Number, otacReceived: Number, otacPending: Number,
    combinedFixed: Number, combinedReceived: Number, combinedPending: Number,
    refund: Number,
  }],
  installments: Schema.Types.Mixed,
  paymentHistory: Schema.Types.Mixed,
  feeRecords: Schema.Types.Mixed,
  feeOverrides: { type: Schema.Types.Mixed, default: {} },
  feeUpdatedAt: Date,
  lastPaymentDate: String,
  /** Last pending-fee reminder sent (email/SMS/WhatsApp/in-app). Used for 24h cooldown. */
  lastFeeReminderAt: Date,
  /** When the student graduated / completed the programme. */
  passedOutAt: Date,
  passoutReason: { type: String, enum: ['auto', 'manual'] },
  passoutByAdminId: String,
  passoutByAdminName: String,
}, { timestamps: true, strict: true })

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
  feeCatalogs: [{
    session: String,
    currencyNote: String,
    grandTotal: { usd: Number, rub: Number },
    years: [{ type: Schema.Types.Mixed }],
    notes: [String],
  }],
  active: { type: Boolean, default: true },
}, { timestamps: true })

const paymentSchema = new Schema({
  studentId: { type: Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
  receiptNo: { type: String, required: true, unique: true },
  amountUsd: { type: Number, min: 0 },
  exchangeRate: { type: Number, min: 0 },
  amountInr: { type: Number, required: true, min: 0 },
  mode: { type: String, default: 'Online' },
  status: { type: String, enum: ['pending', 'success', 'failed'], default: 'pending' },
  proof: { fileName: String, filePath: String, fileId: String, mimeType: String },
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
  // Never fabricate an origin: rows written without a real value record 'unknown'.
  ipAddress: { type: String, default: 'unknown' },
  location: { type: String, default: 'unknown' },
  meta: { type: Schema.Types.Mixed },
}, { timestamps: true })

const sessionBatchSchema = new Schema({
  name: { type: String, required: true, unique: true },
  startYear: { type: Number, required: true },
  endYear: { type: Number, required: true },
  status: { type: String, enum: ['active', 'upcoming', 'completed'], default: 'upcoming' },
}, { timestamps: true })

const appSettingsSchema = new Schema({
  key: { type: String, required: true, unique: true, default: 'global' },
  countries: { type: Schema.Types.Mixed, default: [] },
  branches: { type: Schema.Types.Mixed, default: [] },
}, { timestamps: true })

const clearanceSchema = new Schema({
  studentId: { type: Schema.Types.ObjectId, ref: 'Student', index: true },
  studentName: String,
  sdmId: String,
  feeType: String,
  amount: Number,
  currency: { type: String, enum: ['USD', 'RUB'], default: 'USD' },
  requestDate: { type: String, default: () => new Date().toISOString() },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  exchangeRate: Number,
  inrAmount: Number,
  clearedDate: String,
  requestType: String,
  notes: String,
  requestedBy: String,
  processedBy: String,
}, { timestamps: true })

const editRequestSchema = new Schema({
  studentId: { type: String, required: true, index: true },
  studentName: { type: String, required: true },
  sdmId: { type: String, default: '' },
  requestType: { type: String, enum: ['student-edit', 'fee-totals'], default: 'student-edit', index: true },
  requestedByName: { type: String, default: 'Administrator' },
  requestedByEmail: { type: String, default: '' },
  requestedById: { type: String, default: '' },
  status: { type: String, enum: ['pending', 'approved', 'rejected', 'used'], default: 'pending', index: true },
  requestDate: { type: String, default: () => new Date().toISOString() },
  processedAt: String,
  processedBy: String,
  notes: String,
  /** User IDs who have viewed this request in their inbox for the current status. */
  seenByUserIds: { type: [String], default: [] },
}, { timestamps: true })

const studentNotificationSchema = new Schema({
  studentId: { type: String, required: true, index: true },
  sdmId: { type: String, default: '' },
  title: { type: String, required: true },
  message: { type: String, required: true },
  type: { type: String, enum: ['info', 'warning', 'success', 'error'], default: 'warning' },
  kind: { type: String, default: 'fee_reminder' },
  amount: { type: Number, default: 0 },
  currency: { type: String, default: 'USD' },
  note: String,
  read: { type: Boolean, default: false, index: true },
  date: { type: String, default: () => new Date().toISOString() },
}, { timestamps: true })

/** Shared login/reset rate-limit counters. Kept in MongoDB so every serverless instance sees the same window. */
const loginAttemptSchema = new Schema({
  _id: { type: String, required: true },
  count: { type: Number, default: 0 },
  resetAt: { type: Date, required: true },
}, { versionKey: false })
loginAttemptSchema.index({ resetAt: 1 }, { expireAfterSeconds: 0 })

export const LoginAttempt = mongoose.models.LoginAttempt || mongoose.model('LoginAttempt', loginAttemptSchema)

export const User = mongoose.models.User || mongoose.model('User', userSchema)
export const Student = mongoose.models.Student || mongoose.model('Student', studentSchema)
export const University = mongoose.models.University || mongoose.model('University', universitySchema)
export const Payment = mongoose.models.Payment || mongoose.model('Payment', paymentSchema)
export const ActivityLog = mongoose.models.Activity || mongoose.model('Activity', activitySchema)
export const SessionBatch = mongoose.models.SessionBatch || mongoose.model('SessionBatch', sessionBatchSchema)
export const AppSettings = mongoose.models.AppSettings || mongoose.model('AppSettings', appSettingsSchema)
export const Clearance = mongoose.models.Clearance || mongoose.model('Clearance', clearanceSchema)
export const EditRequest = mongoose.models.EditRequest || mongoose.model('EditRequest', editRequestSchema)
export const StudentNotification = mongoose.models.StudentNotification || mongoose.model('StudentNotification', studentNotificationSchema)

const importRunSchema = new Schema({
  startedBy: String,
  startedByEmail: String,
  startedAt: String,
  finishedAt: String,
  durationMs: Number,
  sourceFileName: String,
  mode: String,
  universityCode: String,
  rows: Number,
  inserted: Number,
  updated: Number,
  skipped: Number,
  invalid: Number,
  duplicate: Number,
  unchanged: Number,
  failed: Number,
  deleted: Number,
}, { timestamps: true })

export const ImportRun = mongoose.models.ImportRun || mongoose.model('ImportRun', importRunSchema)

const storedFileSchema = new Schema({
  storageName: { type: String, required: true, unique: true, index: true },
  originalName: { type: String, required: true },
  mimeType: { type: String, required: true },
  size: { type: Number, required: true, min: 0 },
  studentId: { type: Schema.Types.ObjectId, ref: 'Student', index: true },
  uploadedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  category: { type: String, enum: ['receipt', 'payment_proof', 'document'], required: true },
}, { timestamps: true })

export const StoredFile = mongoose.models.StoredFile || mongoose.model('StoredFile', storedFileSchema)

export default {
  User, Student, University, Payment, ActivityLog, SessionBatch, AppSettings, Clearance, EditRequest, StudentNotification, ImportRun, StoredFile,
}
