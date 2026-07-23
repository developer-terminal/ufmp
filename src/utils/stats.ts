import type { ChartDataPoint, Student } from '@/types'
import { SESSIONS, UNIVERSITIES } from '@/constants'

export function getFeeBreakdown(sourceStudents: Student[]): ChartDataPoint[] {
  const totalAcademic = sourceStudents.reduce((sum, s) => sum + s.academicFee, 0)
  const totalHostel = sourceStudents.reduce((sum, s) => sum + s.hostelFee, 0)
  const totalOther = sourceStudents.reduce((sum, s) => sum + (s.messCharges || s.otherCharges || 0), 0)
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

export function getDashboardStats(sourceStudents: Student[], adminCount = 1) {
  const totalStudents = sourceStudents.length
  const totalRevenue = sourceStudents.reduce((s, st) => s + st.paidFee, 0)
  const pendingRevenue = sourceStudents.reduce((s, st) => s + (st.pendingFee > 0 ? st.pendingFee : 0), 0)
  const totalExcess = sourceStudents.reduce((s, st) => s + (st.pendingFee < 0 ? Math.abs(st.pendingFee) : 0), 0)
  const totalFee = sourceStudents.reduce((s, st) => s + st.totalFee, 0)
  const paidStudents = sourceStudents.filter((s) => s.paymentStatus === 'paid').length
  const pendingStudents = sourceStudents.filter((s) => s.paymentStatus !== 'paid').length

  const todayStr = new Date().toISOString().split('T')[0]
  const todayCollection = sourceStudents.reduce((sum, st) => {
    const todayPayments = (st.paymentHistory || []).filter((p) => p.date && p.date.startsWith(todayStr))
    return sum + todayPayments.reduce((pSum, p) => pSum + (p.amount || 0), 0)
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
    activeAdmins: adminCount,
    inactiveStudents: 0,
  }
}

export function getStudentFeeProgress(st: Student): ChartDataPoint[] {
  return [
    { name: 'Paid', value: st.paidFee },
    { name: 'Pending', value: st.pendingFee },
  ]
}

export function getStudentPaymentTimeline(st: Student): ChartDataPoint[] {
  return (st.paymentHistory || []).map((p) => ({
    name: new Date(p.date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }),
    amount: p.amount,
  }))
}

export interface UniversitySessionReportRow {
  universityName: string
  totalStudents: number
  session: string
  paidFee: number
  pendingAmount: number
}

export function getUniversitySessionReport(sourceStudents: Student[]): UniversitySessionReportRow[] {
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

export function getMonthlyCollection(sourceStudents: Student[]): ChartDataPoint[] {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return months.map((month) => {
    let collection = 0
    sourceStudents.forEach((st) => {
      (st.paymentHistory || []).forEach((p) => {
        const m = new Date(p.date).toLocaleDateString('en-US', { month: 'short' })
        if (m === month) collection += p.amount || 0
      })
    })
    return { name: month, collection, pending: 0 }
  })
}

export function getUniversityWiseData(sourceStudents: Student[]): ChartDataPoint[] {
  return UNIVERSITIES.map((u) => {
    const uStudents = sourceStudents.filter((s) => s.universityId === u.id || s.university.toLowerCase() === u.name.toLowerCase())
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

export function getSessionWiseData(sourceStudents: Student[]): ChartDataPoint[] {
  return SESSIONS.map((s) => {
    const sStudents = sourceStudents.filter((st) => st.sessionId === s.id || st.session === s.name)
    const collection = sStudents.reduce((sum, st) => sum + st.paidFee, 0)
    return {
      name: s.name,
      students: sStudents.length,
      collection,
    }
  })
}

export function getPaymentTrends(sourceStudents: Student[]): ChartDataPoint[] {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return months.map((month) => {
    let paid = 0
    sourceStudents.forEach((st) => {
      (st.paymentHistory || []).forEach((p) => {
        const m = new Date(p.date).toLocaleDateString('en-US', { month: 'short' })
        if (m === month) paid += p.amount || 0
      })
    })
    return { name: month, paid, pending: 0 }
  })
}
