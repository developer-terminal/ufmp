import mongoose, { Schema } from 'mongoose'

const userSchema = new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['student', 'admin', 'super-admin'], required: true },
  studentId: { type: Schema.Types.ObjectId, ref: 'Student' },
  permissions: { type: Schema.Types.Mixed, default: {} },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
}, { timestamps: true })

const studentSchema = new Schema({
  srNo: String,
  sdmId: { type: String, trim: true, index: true },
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
  universityCode: String,
  session: String,
  sessionId: String,
  course: String,
  yearOfStudy: String,
  enrollmentYearOfStudy: Number,
  currentYearOfStudy: Number,
  branch: String,
  branchName: String,
  counsellor: String,
  agentName: String,
  admissionType: String,
  mode: String,
  packageType: String,
  currency: String,
  status: String,
  remark: String,
  adminId: String,
  hostelBlock: String,
  hostelRoom: String,
  academicFee: Number,
  hostelFee: Number,
  messCharges: Number,
  otherCharges: Number,
  totalFee: Number,
  paidFee: Number,
  pendingFee: Number,
  paymentStatus: { type: String, enum: ['paid', 'pending', 'partial', 'overdue'], default: 'pending' },
  paidInUniv_1stSem: Number,
  paidInUniv_2ndSem: Number,
  paidInUniversity: Schema.Types.Mixed,
  yearFees: [{
    academicYear: String,
    tuitionFixed: Number, tuitionReceived: Number, tuitionPending: Number,
    hostelFixed: Number, hostelReceived: Number, hostelPending: Number,
    messFixed: Number, messReceived: Number, messPending: Number,
    combinedFixed: Number, combinedReceived: Number, combinedPending: Number,
    refund: Number,
  }],
  installments: Schema.Types.Mixed,
  paymentHistory: Schema.Types.Mixed,
  feeRecords: Schema.Types.Mixed,
  feeOverrides: { type: Schema.Types.Mixed, default: {} },
  feeUpdatedAt: Date,
  lastPaymentDate: String,
}, { timestamps: true, strict: false })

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
  mode: { type: String, default: 'Online' },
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

export const User = mongoose.models.User || mongoose.model('User', userSchema)
export const Student = mongoose.models.Student || mongoose.model('Student', studentSchema)
export const University = mongoose.models.University || mongoose.model('University', universitySchema)
export const Payment = mongoose.models.Payment || mongoose.model('Payment', paymentSchema)
export const ActivityLog = mongoose.models.Activity || mongoose.model('Activity', activitySchema)
export const SessionBatch = mongoose.models.SessionBatch || mongoose.model('SessionBatch', sessionBatchSchema)
export const AppSettings = mongoose.models.AppSettings || mongoose.model('AppSettings', appSettingsSchema)
export const Clearance = mongoose.models.Clearance || mongoose.model('Clearance', clearanceSchema)

export default { User, Student, University, Payment, ActivityLog, SessionBatch, AppSettings, Clearance }
