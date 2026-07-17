export type PaymentStatus = 'paid' | 'pending' | 'partial' | 'overdue'
export type UserRole = 'student' | 'admin' | 'super-admin'

export interface University {
  id: string
  name: string
  code: string
  location: string
  studentsCount: number
  status: 'active' | 'inactive'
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
  hostelFeeRub?: number
  medicalInsurance?: string
  medicalInsuranceRub?: number
  otherChargesRub: number
  messFee: number | string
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

export interface FeeRecord {
  id: string
  feeType: string
  amount: number
  paid: number
  pending: number
  dueDate: string
  status: PaymentStatus
}

export interface PaymentHistoryItem {
  id: string
  receiptNo: string
  date: string
  amount: number
  mode: 'Online' | 'Cash' | 'Cheque' | 'UPI' | 'Bank Transfer'
  status: 'success' | 'pending' | 'failed'
  description: string
}

export interface Notification {
  id: string
  title: string
  message: string
  type: 'info' | 'warning' | 'success' | 'error'
  date: string
  read: boolean
}

export interface Activity {
  id: string
  action: string
  description: string
  timestamp: string
  user?: string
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
  messCharges?: number
  scholarship: number
  discount: number
  fine: number
  totalFee: number
  paidFee: number
  pendingFee: number
  paymentStatus: PaymentStatus
  lastPaymentDate?: string
  nextDueDate: string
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
  status: 'active' | 'inactive'
  enrollmentYearOfStudy?: number
  currentYearOfStudy?: number
  branchName?: string
  agentName?: string
  feeRecords: FeeRecord[]
  paymentHistory: PaymentHistoryItem[]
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
