import type {
  Activity,
  Admin,
  ChartDataPoint,
  Notification,
  Session,
  Student,
} from '@/types'
import { SESSIONS, UNIVERSITIES } from '@/constants'

import mariStudents from './mari_students.json'

export const admins: Admin[] = [
  { id: 'admin-1', name: 'Dr. Rajesh Kumar', email: 'rajesh.kumar@sdm.ac.in', phone: '+91 9876543210', assignedStudents: 1115, status: 'active', joinedDate: '2020-06-15' },
]

export const sessions: Session[] = SESSIONS.map((s) => ({
  ...s,
  status: s.id === '2024-2030'
    ? ('active' as const)
    : s.startYear >= 2025
      ? ('upcoming' as const)
      : ('completed' as const),
}))

export const students: Student[] = mariStudents as unknown as Student[]

/** Replace in-memory student list after a successful API fetch */
export function setStudentsFromApi(newStudents: Student[]) {
  students.splice(0, students.length, ...newStudents)
}

function yearLabelFromNumber(year: number): string {
  const ordinals = ['1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year', '6th Year']
  return ordinals[year - 1] || `${year}th Year`
}

export const currentStudent: Student = {
  id: '',
  sdmId: '',
  name: 'No Active Student',
  email: '',
  phone: '',
  passportNumber: '',
  university: 'Orenburg State Medical University',
  universityId: 'orenburg-state-medical-university',
  course: 'MBBS',
  session: '2026-27',
  sessionId: '2026-27',
  address: '',
  adminId: 'admin-1',
  academicFee: 0,
  hostelFee: 0,
  otherCharges: 0,
  scholarship: 0,
  discount: 0,
  fine: 0,
  totalFee: 0,
  paidFee: 0,
  pendingFee: 0,
  paymentStatus: 'pending',
  status: 'active',
  guardianName: '',
  guardianPhone: '',
  guardianRelation: 'Father',
  feeRecords: [],
  paymentHistory: []
}

export const notifications: Notification[] = []

export const activities: Activity[] = []

export function getFeeBreakdown(): ChartDataPoint[] {
  const totalAcademic = students.reduce((sum, s) => sum + s.academicFee, 0)
  const totalHostel = students.reduce((sum, s) => sum + s.hostelFee, 0)
  const totalOther = students.reduce((sum, s) => sum + s.otherCharges, 0)
  const grand = totalAcademic + totalHostel + totalOther

  if (grand === 0) {
    return [
      { name: 'Academic', value: 0 },
      { name: 'Hostel', value: 0 },
      { name: 'Other', value: 0 },
    ]
  }

  return [
    { name: 'Academic', value: Math.round((totalAcademic / grand) * 100) },
    { name: 'Hostel', value: Math.round((totalHostel / grand) * 100) },
    { name: 'Other', value: Math.round((totalOther / grand) * 100) },
  ]
}

export function getDashboardStats() {
  const totalStudents = students.length
  const totalRevenue = students.reduce((s, st) => s + st.paidFee, 0)
  const pendingRevenue = students.reduce((s, st) => s + (st.pendingFee > 0 ? st.pendingFee : 0), 0)
  const totalExcess = students.reduce((s, st) => s + (st.pendingFee < 0 ? Math.abs(st.pendingFee) : 0), 0)
  const totalFee = students.reduce((s, st) => s + st.totalFee, 0)
  const paidStudents = students.filter((s) => s.paymentStatus === 'paid').length
  const pendingStudents = students.filter((s) => s.paymentStatus !== 'paid').length

  const todayStr = new Date().toISOString().split('T')[0]
  const todayCollection = students.reduce((sum, st) => {
    const todayPayments = (st.paymentHistory || []).filter((p) => p.date && p.date.startsWith(todayStr))
    return sum + todayPayments.reduce((pSum, p) => pSum + p.amount, 0)
  }, 0)

  return {
    totalStudents,
    totalRevenue,
    pendingRevenue,
    totalExcess,
    totalFee,
    paidStudents,
    pendingStudents,
    todayCollection,
    monthlyCollection: totalRevenue,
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
  return (st.paymentHistory || []).map((p) => ({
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

export function addStudent(newStudentData: Partial<Student> & Record<string, any>): Student {
  const universityObj = UNIVERSITIES.find(u => u.id === newStudentData.university || u.id === newStudentData.universityId || u.name === newStudentData.university)
  const sessionObj = SESSIONS.find(s => s.id === newStudentData.session || s.id === newStudentData.sessionId || s.name === newStudentData.session)

  const sdmId = newStudentData.sdmId
    ? (newStudentData.sdmId.startsWith('rus-sdm-') ? newStudentData.sdmId : `rus-sdm-${newStudentData.sdmId}`)
    : `rus-sdm-${Math.floor(10000 + Math.random() * 90000)}`

  const enrollmentYear = Number(newStudentData.enrollmentYearOfStudy) || 1
  const branch = newStudentData.branchName || newStudentData.branch || ''
  const counsellor = newStudentData.agentName || newStudentData.counsellor || ''

  const newStudent: Student = {
    id: `student-${Date.now()}`,
    sdmId,
    name: newStudentData.name || 'New Student',
    email: newStudentData.email || '',
    phone: newStudentData.phone || '',
    passportNumber: newStudentData.passportNumber || '',
    university: universityObj?.name || newStudentData.university || 'Mari State University',
    universityId: universityObj?.id || newStudentData.universityId || 'mari-state-university',
    course: yearLabelFromNumber(enrollmentYear),
    session: sessionObj?.name || newStudentData.session || '2024-2030',
    sessionId: sessionObj?.id || newStudentData.sessionId || '2024-2030',
    admissionType: newStudentData.admissionType || 'Fresh',
    packageType: newStudentData.packageType || 'Standard',
    address: newStudentData.address || '',
    state: newStudentData.state || '',
    city: newStudentData.city || '',
    pinCode: newStudentData.pinCode || '',
    adminId: 'admin-1',
    enrollmentYearOfStudy: enrollmentYear,
    currentYearOfStudy: enrollmentYear,
    branch,
    branchName: branch,
    counsellor,
    agentName: counsellor,
    hostelFee: typeof newStudentData.hostelFee === 'number' ? newStudentData.hostelFee : 1500,
    academicFee: typeof newStudentData.academicFee === 'number' ? newStudentData.academicFee : 6500,
    otherCharges: typeof newStudentData.otherCharges === 'number' ? newStudentData.otherCharges : 1000,
    scholarship: 0,
    discount: 0,
    fine: 0,
    totalFee: 8000,
    paidFee: 0,
    pendingFee: 8000,
    paymentStatus: 'pending',
    nextDueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    hostelBlock: newStudentData.hostelBlock || 'Block A',
    hostelRoom: newStudentData.hostelRoom || '101',
    guardianName: newStudentData.fatherName || newStudentData.guardianName || 'Guardian',
    guardianPhone: newStudentData.fatherPhone || newStudentData.guardianPhone || '',
    guardianRelation: newStudentData.guardianRelation || 'Father',
    fatherName: newStudentData.fatherName || '',
    fatherPhone: newStudentData.fatherPhone || '',
    fatherEmail: newStudentData.fatherEmail || '',
    motherName: newStudentData.motherName || '',
    motherPhone: newStudentData.motherPhone || '',
    motherEmail: newStudentData.motherEmail || '',
    status: 'active',
    feeRecords: [],
    paymentHistory: [],
  }

  students.unshift(newStudent)
  return newStudent
}

export function updateStudent(id: string, updatedData: Partial<Student> & Record<string, any>): Student | undefined {
  const index = students.findIndex((s) => s.id === id || s.sdmId === id)
  if (index !== -1) {
    const universityObj = UNIVERSITIES.find(u => u.id === updatedData.university || u.id === updatedData.universityId || u.name === updatedData.university)
    const sessionObj = SESSIONS.find(s => s.id === updatedData.session || s.id === updatedData.sessionId || s.name === updatedData.session)

    students[index] = {
      ...students[index],
      ...updatedData,
      branch: updatedData.branchName || updatedData.branch || students[index].branch,
      branchName: updatedData.branchName || updatedData.branch || students[index].branchName,
      counsellor: updatedData.agentName || updatedData.counsellor || students[index].counsellor,
      agentName: updatedData.agentName || updatedData.counsellor || students[index].agentName,
      enrollmentYearOfStudy: updatedData.enrollmentYearOfStudy ?? students[index].enrollmentYearOfStudy,
      currentYearOfStudy: updatedData.enrollmentYearOfStudy ?? students[index].currentYearOfStudy,
      course: updatedData.enrollmentYearOfStudy
        ? yearLabelFromNumber(Number(updatedData.enrollmentYearOfStudy))
        : (updatedData.course || students[index].course),
      university: universityObj ? universityObj.name : (updatedData.university || students[index].university),
      universityId: universityObj ? universityObj.id : (updatedData.universityId || students[index].universityId),
      session: sessionObj ? sessionObj.name : (updatedData.session || students[index].session),
      sessionId: sessionObj ? sessionObj.id : (updatedData.sessionId || students[index].sessionId),
    }
    return students[index]
  }
  return undefined
}

export function deleteStudent(id: string): void {
  const index = students.findIndex((s) => s.id === id || s.sdmId === id)
  if (index !== -1) {
    students.splice(index, 1)
  }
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
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return months.map((month) => {
    let collection = 0
    let pending = 0
    students.forEach((st) => {
      (st.paymentHistory || []).forEach((p) => {
        const m = new Date(p.date).toLocaleDateString('en-US', { month: 'short' })
        if (m === month) collection += p.amount
      })
    })
    return { name: month, collection, pending }
  })
}

export function getUniversityWiseData(): ChartDataPoint[] {
  return UNIVERSITIES.map((u) => {
    const uStudents = students.filter(s => s.universityId === u.id || s.university.toLowerCase() === u.name.toLowerCase())
    const collection = uStudents.reduce((sum, s) => sum + s.paidFee, 0)
    const pending = uStudents.reduce((sum, s) => sum + s.pendingFee, 0)
    return {
      name: u.code,
      students: uStudents.length,
      collection,
      pending,
    }
  })
}

export function getSessionWiseData(): ChartDataPoint[] {
  return SESSIONS.map((s) => {
    const sStudents = students.filter(st => st.sessionId === s.id || st.session === s.name)
    const collection = sStudents.reduce((sum, st) => sum + st.paidFee, 0)
    return {
      name: s.name,
      students: sStudents.length,
      collection,
    }
  })
}

export function getPaymentTrends(): ChartDataPoint[] {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return months.map((month) => {
    let paid = 0
    let pending = 0
    students.forEach((st) => {
      (st.paymentHistory || []).forEach((p) => {
        const m = new Date(p.date).toLocaleDateString('en-US', { month: 'short' })
        if (m === month) paid += p.amount
      })
    })
    return { name: month, paid, pending }
  })
}

export const universities = UNIVERSITIES.map((u) => ({
  ...u,
  studentsCount: 0,
  status: 'active' as const,
}))
