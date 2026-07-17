import type {
  Activity,
  Admin,
  ChartDataPoint,
  Notification,
  Session,
  Student,
} from '@/types'
import { SESSIONS, UNIVERSITIES } from '@/constants'

export const admins: Admin[] = [
  { id: 'admin-1', name: 'Dr. Rajesh Kumar', email: 'rajesh.kumar@sdm.ac.in', phone: '+91 9876543210', assignedStudents: 6, status: 'active', joinedDate: '2020-06-15' },
]

export const sessions: Session[] = SESSIONS.map((s, i) => ({
  ...s,
  status: i === 1 ? ('active' as const) : i === 2 ? ('upcoming' as const) : ('completed' as const),
}))

export const students: Student[] = [
  {
    id: 'student-1',
    sdmId: 'rus-sdm-10023',
    name: 'Aarav Sharma',
    email: 'aarav.sharma@sdm.ac.in',
    phone: '+91 98765 10023',
    passportNumber: 'A1234567',
    university: 'Orenburg State Medical University',
    universityId: 'orenburg-state-medical-university',
    course: 'MBBS',
    session: '2026-27',
    sessionId: '2026-27',
    address: 'Flat 401, MG Road, Mumbai, India',
    adminId: 'admin-1',
    academicFee: 6500,
    hostelFee: 1500,
    otherCharges: 16000,
    scholarship: 500,
    discount: 200,
    fine: 100,
    totalFee: 7400,
    paidFee: 2400,
    pendingFee: 5000,
    paymentStatus: 'partial',
    lastPaymentDate: '2026-05-10T10:00:00Z',
    nextDueDate: '2026-08-15T00:00:00Z',
    hostelBlock: 'A',
    hostelRoom: 'A-201',
    guardianName: 'Sanjay Sharma',
    guardianPhone: '+91 98765 99999',
    guardianRelation: 'Father',
    status: 'active',
    feeRecords: [
      {
        id: 'fee-1',
        feeType: 'Tuition Fee',
        amount: 5000,
        paid: 0,
        pending: 5000,
        dueDate: '2026-08-15T00:00:00Z',
        status: 'overdue'
      },
      {
        id: 'fee-2',
        feeType: 'Hostel Fee',
        amount: 1500,
        paid: 1500,
        pending: 0,
        dueDate: '2026-05-01T00:00:00Z',
        status: 'paid'
      },
      {
        id: 'fee-3',
        feeType: 'Mess Charges',
        amount: 900,
        paid: 900,
        pending: 0,
        dueDate: '2026-05-01T00:00:00Z',
        status: 'paid'
      }
    ],
    paymentHistory: [
      {
        id: 'pay-1',
        receiptNo: 'RCP10023',
        date: '2026-05-10T10:00:00Z',
        amount: 2400,
        mode: 'Bank Transfer',
        status: 'success',
        description: 'First installment payment'
      }
    ]
  },
  {
    id: 'student-2',
    sdmId: 'rus-sdm-10045',
    name: 'Priya Patel',
    email: 'priya.patel@sdm.ac.in',
    phone: '+91 98765 10045',
    passportNumber: 'P7654321',
    university: 'Perm State Medical University',
    universityId: 'perm-state-medical-university',
    course: 'MBBS',
    session: '2026-27',
    sessionId: '2026-27',
    address: 'Sector 5, Gandhinagar, Gujarat, India',
    adminId: 'admin-1',
    academicFee: 6500,
    hostelFee: 1500,
    otherCharges: 15000,
    scholarship: 0,
    discount: 0,
    fine: 0,
    totalFee: 8000,
    paidFee: 6500,
    pendingFee: 1500,
    paymentStatus: 'partial',
    lastPaymentDate: '2026-06-12T14:30:00Z',
    nextDueDate: '2026-09-01T00:00:00Z',
    hostelBlock: 'B',
    hostelRoom: 'B-305',
    guardianName: 'Ramesh Patel',
    guardianPhone: '+91 98765 88888',
    guardianRelation: 'Father',
    status: 'active',
    feeRecords: [
      {
        id: 'fee-1',
        feeType: 'Tuition Fee',
        amount: 6500,
        paid: 6500,
        pending: 0,
        dueDate: '2026-06-01T00:00:00Z',
        status: 'paid'
      },
      {
        id: 'fee-2',
        feeType: 'Hostel Fee',
        amount: 1500,
        paid: 0,
        pending: 1500,
        dueDate: '2026-09-01T00:00:00Z',
        status: 'pending'
      }
    ],
    paymentHistory: [
      {
        id: 'pay-2',
        receiptNo: 'RCP10045',
        date: '2026-06-12T14:30:00Z',
        amount: 6500,
        mode: 'Online',
        status: 'success',
        description: 'Tuition fee cleared'
      }
    ]
  },
  {
    id: 'student-3',
    sdmId: 'rus-sdm-10061',
    name: 'Rahul Kumar',
    email: 'rahul.kumar@sdm.ac.in',
    phone: '+91 98765 10061',
    passportNumber: 'R9876543',
    university: 'Pskov State University',
    universityId: 'pskov-state-university',
    course: 'MBBS',
    session: '2026-27',
    sessionId: '2026-27',
    address: 'Ganga Nagar, Patna, Bihar, India',
    adminId: 'admin-1',
    academicFee: 4500,
    hostelFee: 1500,
    otherCharges: 20000,
    scholarship: 1000,
    discount: 500,
    fine: 0,
    totalFee: 5000,
    paidFee: 4000,
    pendingFee: 1000,
    paymentStatus: 'partial',
    lastPaymentDate: '2026-07-01T09:15:00Z',
    nextDueDate: '2026-08-30T00:00:00Z',
    hostelBlock: 'C',
    hostelRoom: 'C-102',
    guardianName: 'Krishna Kumar',
    guardianPhone: '+91 98765 77777',
    guardianRelation: 'Father',
    status: 'active',
    feeRecords: [
      {
        id: 'fee-1',
        feeType: 'Tuition Fee',
        amount: 4500,
        paid: 4000,
        pending: 500,
        dueDate: '2026-08-30T00:00:00Z',
        status: 'partial'
      },
      {
        id: 'fee-2',
        feeType: 'Hostel Fee',
        amount: 500,
        paid: 0,
        pending: 500,
        dueDate: '2026-08-30T00:00:00Z',
        status: 'pending'
      }
    ],
    paymentHistory: [
      {
        id: 'pay-3',
        receiptNo: 'RCP10061',
        date: '2026-07-01T09:15:00Z',
        amount: 4000,
        mode: 'Bank Transfer',
        status: 'success',
        description: 'Partial tuition payment'
      }
    ]
  },
  {
    id: 'student-4',
    sdmId: 'rus-sdm-10088',
    name: 'Ananya Nair',
    email: 'ananya.nair@sdm.ac.in',
    phone: '+91 98765 10088',
    passportNumber: 'A8888888',
    university: 'Tula State University',
    universityId: 'tula-state-university',
    course: 'MBBS',
    session: '2026-27',
    sessionId: '2026-27',
    address: 'Kochi, Kerala, India',
    adminId: 'admin-1',
    academicFee: 6000,
    hostelFee: 1500,
    otherCharges: 15000,
    scholarship: 0,
    discount: 0,
    fine: 0,
    totalFee: 7500,
    paidFee: 6000,
    pendingFee: 1500,
    paymentStatus: 'partial',
    lastPaymentDate: '2026-05-15T12:00:00Z',
    nextDueDate: '2026-10-15T00:00:00Z',
    hostelBlock: 'D',
    hostelRoom: 'D-410',
    guardianName: 'Radha Nair',
    guardianPhone: '+91 98765 66666',
    guardianRelation: 'Mother',
    status: 'active',
    feeRecords: [
      {
        id: 'fee-1',
        feeType: 'Tuition Fee',
        amount: 6000,
        paid: 6000,
        pending: 0,
        dueDate: '2026-05-01T00:00:00Z',
        status: 'paid'
      },
      {
        id: 'fee-2',
        feeType: 'Hostel Fee',
        amount: 1500,
        paid: 0,
        pending: 1500,
        dueDate: '2026-10-15T00:00:00Z',
        status: 'pending'
      }
    ],
    paymentHistory: [
      {
        id: 'pay-4',
        receiptNo: 'RCP10088',
        date: '2026-05-15T12:00:00Z',
        amount: 6000,
        mode: 'Bank Transfer',
        status: 'success',
        description: 'First semester tuition fee'
      }
    ]
  },
  {
    id: 'student-5',
    sdmId: 'rus-sdm-10101',
    name: 'Vikram Kulkarni',
    email: 'vikram.kulkarni@sdm.ac.in',
    phone: '+91 98765 10101',
    passportNumber: 'V1111111',
    university: 'Tver State Medical University',
    universityId: 'tver-state-medical-university',
    course: 'MBBS',
    session: '2026-27',
    sessionId: '2026-27',
    address: 'Deccan, Pune, Maharashtra, India',
    adminId: 'admin-1',
    academicFee: 3000,
    hostelFee: 1500,
    otherCharges: 15000,
    scholarship: 0,
    discount: 0,
    fine: 0,
    totalFee: 4500,
    paidFee: 0,
    pendingFee: 4500,
    paymentStatus: 'pending',
    lastPaymentDate: undefined,
    nextDueDate: '2026-08-01T00:00:00Z',
    hostelBlock: 'A',
    hostelRoom: 'A-108',
    guardianName: 'Vikas Kulkarni',
    guardianPhone: '+91 98765 55555',
    guardianRelation: 'Father',
    status: 'active',
    feeRecords: [
      {
        id: 'fee-1',
        feeType: 'Tuition Fee',
        amount: 3000,
        paid: 0,
        pending: 3000,
        dueDate: '2026-08-01T00:00:00Z',
        status: 'pending'
      },
      {
        id: 'fee-2',
        feeType: 'Hostel Fee',
        amount: 1500,
        paid: 0,
        pending: 1500,
        dueDate: '2026-08-01T00:00:00Z',
        status: 'pending'
      }
    ],
    paymentHistory: []
  },
  {
    id: 'student-6',
    sdmId: 'rus-sdm-10202',
    name: 'Sneha Rao',
    email: 'sneha.rao@sdm.ac.in',
    phone: '+91 98765 10202',
    passportNumber: 'S2222222',
    university: 'Kalmyk State University',
    universityId: 'kalmyk-state-university',
    course: 'MBBS',
    session: '2026-27',
    sessionId: '2026-27',
    address: 'Malleshwaram, Bangalore, India',
    adminId: 'admin-1',
    academicFee: 5000,
    hostelFee: 1500,
    otherCharges: 15000,
    scholarship: 0,
    discount: 0,
    fine: 0,
    totalFee: 6500,
    paidFee: 6500,
    pendingFee: 0,
    paymentStatus: 'paid',
    lastPaymentDate: '2026-04-10T11:00:00Z',
    nextDueDate: '2027-04-01T00:00:00Z',
    hostelBlock: 'B',
    hostelRoom: 'B-112',
    guardianName: 'Anantha Rao',
    guardianPhone: '+91 98765 44444',
    guardianRelation: 'Father',
    status: 'active',
    feeRecords: [
      {
        id: 'fee-1',
        feeType: 'Tuition Fee',
        amount: 5000,
        paid: 5000,
        pending: 0,
        dueDate: '2026-04-10T00:00:00Z',
        status: 'paid'
      },
      {
        id: 'fee-2',
        feeType: 'Hostel Fee',
        amount: 1500,
        paid: 1500,
        pending: 0,
        dueDate: '2026-04-10T00:00:00Z',
        status: 'paid'
      }
    ],
    paymentHistory: [
      {
        id: 'pay-5',
        receiptNo: 'RCP10202',
        date: '2026-04-10T11:00:00Z',
        amount: 6500,
        mode: 'Bank Transfer',
        status: 'success',
        description: 'Complete fee clearance'
      }
    ]
  }
]

export const currentStudent = students[0]

export const notifications: Notification[] = [
  { id: 'n1', title: 'Fee Due Reminder', message: 'Your academic fee is due. Please pay before the deadline to avoid late fees.', type: 'warning', date: '2026-07-01T10:00:00', read: false },
  { id: 'n2', title: 'Welcome to Portal', message: 'FeeFlow portal is set up. You can view fees and submit payments requests.', type: 'success', date: '2026-06-28T14:30:00', read: false },
]

export const activities: Activity[] = [
  { id: 'a1', action: 'System Setup', description: 'Mock database initialized with 6 active demo users', timestamp: '2026-07-15T12:00:00', user: 'Super Admin' },
]

export function getFeeBreakdown(): ChartDataPoint[] {
  return [
    { name: 'Academic', value: 65 },
    { name: 'Hostel', value: 25 },
    { name: 'Other', value: 10 },
  ]
}

export function getDashboardStats() {
  const totalStudents = students.length
  const totalRevenue = students.reduce((s, st) => s + st.paidFee, 0)
  const pendingRevenue = students.reduce((s, st) => s + st.pendingFee, 0)
  const totalFee = students.reduce((s, st) => s + st.totalFee, 0)
  const paidStudents = students.filter((s) => s.paymentStatus === 'paid').length
  const pendingStudents = students.filter((s) => s.paymentStatus !== 'paid').length

  return {
    totalStudents,
    totalRevenue,
    pendingRevenue,
    totalFee,
    paidStudents,
    pendingStudents,
    todayCollection: 150000,
    monthlyCollection: 2500000,
    activeAdmins: admins.length,
    inactiveStudents: 0,
  }
}

export function getStudentFeeProgress(st: Student = currentStudent): ChartDataPoint[] {
  return [
    { name: 'Paid', value: st.paidFee },
    { name: 'Pending', value: st.pendingFee },
  ]
}

export function getStudentPaymentTimeline(st: Student = currentStudent): ChartDataPoint[] {
  return st.paymentHistory.map((p) => ({
    name: new Date(p.date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }),
    amount: p.amount,
  }))
}

export function getAdminStudents(adminId: string): Student[] {
  return students.filter((s) => s.adminId === adminId)
}

export function getStudentById(id: string): Student | undefined {
  return students.find((s) => s.id === id || s.sdmId === id)
}

export interface UniversitySessionReportRow {
  universityName: string
  totalStudents: number
  session: string
  paidFee: number
  pendingAmount: number
}

export function getUniversitySessionReport(sourceStudents: Student[] = students): UniversitySessionReportRow[] {
  const grouped = new Map<string, UniversitySessionReportRow>()

  sourceStudents.forEach((student) => {
    const key = `${student.university}::${student.session}`
    const existing = grouped.get(key)

    if (!existing) {
      grouped.set(key, {
        universityName: student.university,
        totalStudents: 1,
        session: student.session,
        paidFee: student.paidFee,
        pendingAmount: student.pendingFee,
      })
      return
    }

    existing.totalStudents += 1
    existing.paidFee += student.paidFee
    existing.pendingAmount += student.pendingFee
  })

  return Array.from(grouped.values()).sort((a, b) => {
    const byUniversity = a.universityName.localeCompare(b.universityName)
    if (byUniversity !== 0) return byUniversity
    return a.session.localeCompare(b.session)
  })
}

export function getMonthlyCollection(): ChartDataPoint[] {
  return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((month) => ({
    name: month,
    collection: 250000 + Math.floor(Math.random() * 100000),
    pending: 50000 + Math.floor(Math.random() * 20000),
  }))
}

export function getUniversityWiseData(): ChartDataPoint[] {
  return UNIVERSITIES.slice(0, 5).map((u) => ({
    name: u.code,
    students: 1,
    collection: 5000,
    pending: 2000,
  }))
}

export function getSessionWiseData(): ChartDataPoint[] {
  return SESSIONS.map((s) => ({
    name: s.name,
    students: 2,
    collection: 10000,
  }))
}

export function getPaymentTrends(): ChartDataPoint[] {
  return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((month) => ({
    name: month,
    paid: 100000 + Math.floor(Math.random() * 50000),
    pending: 30000 + Math.floor(Math.random() * 10000),
  }))
}

export const universities = UNIVERSITIES.map((u) => ({
  ...u,
  studentsCount: 1,
  status: 'active' as const,
}))
