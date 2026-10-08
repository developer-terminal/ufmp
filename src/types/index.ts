export type PaymentStatus = 'paid' | 'pending' | 'partial' | 'overdue'
export type UserRole = 'student' | 'admin' | 'super-admin' | 'university' | 'audit'

export interface AuthUser {
  id: string
  name: string
  email: string
  role: UserRole
  studentId?: string
  universityId?: string
  universityCode?: string
  universityName?: string
  managedUniversityCodes?: string[]
  managedLocations?: string[]
  mustChangePassword?: boolean
}

export interface University {
  id: string
  name: string
  code: string
  location: string
  studentsCount: number
  status: 'active' | 'inactive'
  /** Default / latest catalog session label. */
  session: string
  currencyNote: string
  grandTotal: CurrencyTotal
  years: UniversityYearFee[]
  notes?: string[]
  /** Session-specific fee sheets (2026-2032, 2025-2031, …). */
  feeCatalogs?: UniversityFeeCatalog[]
}

export interface UniversityFeeCatalog {
  session: string
  currencyNote: string
  grandTotal: CurrencyTotal
  years: UniversityYearFee[]
  notes?: string[]
}

export interface CurrencyTotal {
  usd?: number
  rub?: number
}

export interface UniversityYearFee {
  year: number
  tuitionFee?: number | CurrencyTotal
  tuitionFeeRub?: number
  hostelFee?: string
  hostelFeeUsd?: number
  hostelFeeRub?: number
  medicalInsurance?: string
  medicalInsuranceRub?: number
  otherChargesRub: number
  messFee: number | string
  messFeeUsd?: number
  messFeeRub?: number
  adminCharge: number
  totalFee: CurrencyTotal
}

export interface Session {
  id: string
  name: string
  startYear: number
  endYear: number
  status: 'active' | 'upcoming' | 'completed'
}

export interface Admin {
  id: string
  name: string
  email: string
  phone: string
  avatar?: string
  assignedStudents: number
  status: 'active' | 'inactive'
  joinedDate: string
}

export interface YearFeeRecord {
  academicYear: string
  tuitionFixed: number
  tuitionReceived: number
  tuitionPending: number
  hostelFixed?: number
  hostelReceived?: number
  hostelPending?: number
  messFixed?: number
  messReceived?: number
  messPending?: number
  otacFixed?: number
  otacReceived?: number
  otacPending?: number
  combinedFixed?: number
  combinedReceived?: number
  combinedPending?: number
  refund?: number
}

export interface FeeRecord {
  id: string
  feeType: string
  yearLabel?: string
  academicYear?: string
  amount: number
  paid: number
  pending: number
  exchangeRate?: number
  inrAmount?: number
  inrPaid?: number
  inrPending?: number
  dueDate: string
  status: PaymentStatus
}

export interface PaymentHistoryItem {
  id: string
  receiptNo?: string
  date: string
  amount: number
  inrAmount?: number
  exchangeRate?: number
  rate?: number          // INR exchange rate (from Excel)
  amountUsd?: number     // USD equivalent
  installmentNo?: number // 1-7 installment number
  installmentNumber?: number
  appliedTo?: 'tuition' | 'mess' | 'otac'
  feeType?: string
  mode: 'Quick' | 'Meduhub' | 'Other' | 'Direct-U' | 'Direct-I' | 'Direct-E' | string
  status?: 'success' | 'pending' | 'failed'
  description?: string
  referenceNumber?: string
  receiptUrl?: string
  verified?: boolean
  verifiedBy?: string
  retainBy?: string
  otherDetail?: string
  otherReference?: string
  universityName?: string
  remark?: string
}


export interface Notification {
  id: string
  studentId?: string
  sdmId?: string
  title: string
  message: string
  type: 'info' | 'warning' | 'success' | 'error'
  kind?: string
  amount?: number
  currency?: string
  note?: string
  date: string
  read: boolean
}

export interface Activity {
  id: string
  adminName: string
  adminEmail: string
  action: 'EXPORT_DATA' | 'ADD_STUDENT' | 'EDIT_STUDENT' | 'DELETE_STUDENT' | 'UPDATE_FEE' | 'LOGIN' | 'CLEARANCE_UPDATE' | string
  description: string
  timestamp: string
  ipAddress: string
  location: string
  user?: string
  metadata?: Record<string, any>
}

export interface FeeUpdateLog {
  id: string
  studentId: string
  studentName?: string
  sdmId?: string
  adminId?: string
  adminEmail?: string
  adminName?: string
  timestamp: string
  previousValues: {
    totalFee: number
    paidFee: number
    pendingFee: number
    academicFee: number
    hostelFee: number
    messCharges: number
    paymentStatus: string
    installmentCount: number
  }
  newValues: {
    totalFee: number
    paidFee: number
    pendingFee: number
    academicFee: number
    hostelFee: number
    messCharges: number
    paymentStatus: string
    installmentCount: number
  }
  delta: {
    totalFee: number
    paidFee: number
    pendingFee: number
  }
  installmentChanges?: Array<{
    installmentNo: number
    action: 'added' | 'updated' | 'removed'
    amountUsd: number
  }>
}

export interface Student {
  id: string
  sdmId: string
  name: string
  email: string
  phone: string
  passportNumber: string
  aadhaarNumber?: string
  avatar?: string
  university: string
  universityId: string
  universityCode?: string
  course: string
  session: string
  sessionId: string
  admissionType?: string
  packageType?: string
  address: string
  state?: string
  city?: string
  pinCode?: string
  adminId: string
  hostelFee: number
  academicFee: number
  otherCharges: number
  otac?: number
  otacOptedIn?: boolean
  otacReceived?: number
  otacPending?: number
  tuitionReceived?: number
  tuitionPending?: number
  messCharges?: number
  messOptedIn?: boolean
  messReceived?: number
  messPending?: number
  scholarship: number
  discount: number
  fine: number
  totalFee: number
  paidFee: number
  pendingFee: number
  /** After 10 August: pending + upcoming year fee (year-wise) or pending only (one-time). */
  overdueFee?: number
  /** Year-wise upcoming fee after 10 August, not yet added to Total Due. */
  upcomingFee?: number
  feeMode?: 'one-time' | 'year-wise'
  paymentStatus: PaymentStatus
  lastPaymentDate?: string
  /** ISO timestamp of last fee reminder; green for 24h in admin student list. */
  lastFeeReminderAt?: string
  nextDueDate?: string
  hostelBlock?: string
  hostelRoom?: string
  guardianName: string
  guardianPhone: string
  guardianRelation: string
  fatherName?: string
  fatherPhone?: string
  fatherEmail?: string
  motherName?: string
  motherPhone?: string
  motherEmail?: string
  status: 'active' | 'inactive' | 'Studying' | 'Rusticated' | 'Withdrawn' | 'Passed Out' | string
  enrollmentYearOfStudy?: number
  currentYearOfStudy?: number
  /** When set, freezes auto Aug-10 progression (fail / back cases). */
  yearManualOverride?: number | null
  yearManualReason?: string
  branchName?: string
  branch?: string
  counsellor?: string
  contactNumber?: string
  agentName?: string
  currency?: string
  paidInUniversity?: { sem1?: number; sem2?: number; '1stSem'?: number; '2ndSem'?: number }
  remark?: string
  srNo?: string
  yearFees?: YearFeeRecord[]
  feeRecords: FeeRecord[]
  paymentHistory: PaymentHistoryItem[]
  /** ISO date when marked Passed Out (auto or manual). */
  passedOutAt?: string
  passoutReason?: 'auto' | 'manual'
  passoutByAdminName?: string
}

export interface NavItem {
  title: string
  href: string
  icon: string
  badge?: number
}

export interface ChartDataPoint {
  name: string
  value?: number
  [key: string]: string | number | undefined
}

export interface FeeClearanceRequest {
  id: string
  studentId: string
  studentName: string
  sdmId: string
  feeType: string
  amount: number
  currency: 'USD' | 'RUB'
  requestDate: string
  status: 'pending' | 'approved' | 'rejected'
  exchangeRate?: number
  inrAmount?: number
  clearedDate?: string
}

export type EditRequestType = 'student-edit' | 'fee-totals'

export interface StudentEditRequest {
  id: string
  studentId: string
  studentName: string
  sdmId: string
  requestType?: EditRequestType
  requestedByName: string
  requestedByEmail: string
  requestedById?: string
  status: 'pending' | 'approved' | 'rejected' | 'used'
  requestDate: string
  processedAt?: string
  processedBy?: string
  notes?: string
  /** Current user has viewed this item in their notification inbox. */
  seen?: boolean
}
