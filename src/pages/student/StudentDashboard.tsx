import { useMemo } from 'react'
import { motion } from 'framer-motion'
import {
  Wallet, CheckCircle, Clock, Building, GraduationCap, Calendar, CreditCard,
} from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { StatCard } from '@/components/common/StatCard'
import { StatusBadge } from '@/components/common/StatusBadge'
import { DonutChartCard, LineChartCard } from '@/components/charts/ChartComponents'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/common/EmptyState'
import { formatUSD } from '@/utils/format'
import { getStudentPaymentTimeline } from '@/utils/stats'
import { useApp } from '@/context/AppContext'
import { useStudentSelf } from '@/hooks/useStudentSelf'

export default function StudentDashboard() {
  const { clearanceRequests } = useApp()
  const { student, loading, error } = useStudentSelf()

  const approvedRequests = useMemo(() => {
    if (!student) return []
    return clearanceRequests.filter((r) => r.studentId === student.id && r.status === 'approved')
  }, [clearanceRequests, student])

  const { totalUsdFee, totalUsdPaid, totalUsdPending } = useMemo(() => {
    if (!student) return { totalUsdFee: 0, totalUsdPaid: 0, totalUsdPending: 0 }
    let usdPaid = 0
    let usdPending = 0

    student.feeRecords.forEach((fee) => {
      const approved = approvedRequests.find((r) => r.feeType === fee.feeType)
      if (approved) {
        usdPaid += fee.amount
      } else {
        usdPaid += fee.paid
        usdPending += fee.pending
      }
    })

    return {
      totalUsdFee: student.totalFee,
      totalUsdPaid: usdPaid,
      totalUsdPending: usdPending,
    }
  }, [student, approvedRequests])

  if (loading) {
    return <div className="text-muted-foreground">Loading your dashboard...</div>
  }

  if (!student || error) {
    return <EmptyState title="Student profile unavailable" description={error || 'Please log in again.'} />
  }

  const feeProgress = [
    { name: 'Paid (USD)', value: totalUsdPaid },
    { name: 'Pending (USD)', value: totalUsdPending },
  ]

  const timeline = getStudentPaymentTimeline(student)

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumb items={[{ label: 'Dashboard' }]} />
        <motion.h1 initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-2xl font-bold mt-2">
          Welcome back, {student.name.split(' ')[0]}
        </motion.h1>
        <p className="text-muted-foreground">Here's an overview of your fee status</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Fee" value={formatUSD(totalUsdFee)} icon={Wallet} variant="primary" />
        <StatCard title="Paid Fee" value={formatUSD(totalUsdPaid)} icon={CheckCircle} variant="success" />
        <StatCard title="Pending Fee" value={formatUSD(totalUsdPending)} icon={Clock} variant="warning" />
        <StatCard title="University" value={student.university.split(' ')[0]} icon={Building} variant="primary" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <DonutChartCard title="Fee Progress" data={feeProgress} />
        <LineChartCard
          title="Payment Timeline"
          data={timeline}
          lines={[{ key: 'amount', color: '#10b981', name: 'Amount' }]}
        />
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Quick Info</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center gap-3"><GraduationCap className="h-5 w-5 text-primary" /><div><p className="text-xs text-muted-foreground">Course</p><p className="font-medium">{student.course}</p></div></div>
          <div className="flex items-center gap-3"><Calendar className="h-5 w-5 text-primary" /><div><p className="text-xs text-muted-foreground">Session</p><p className="font-medium">{student.session}</p></div></div>
          <div className="flex items-center gap-3"><CreditCard className="h-5 w-5 text-primary" /><div><p className="text-xs text-muted-foreground">Payment Status</p><StatusBadge status={student.paymentStatus} /></div></div>
          <div className="flex items-center gap-3"><Badge variant="outline">{student.sdmId}</Badge></div>
        </CardContent>
      </Card>
    </div>
  )
}
