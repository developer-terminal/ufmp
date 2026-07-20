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
import { currentStudent, notifications, getStudentPaymentTimeline } from '@/data/mockData'
import { formatUSD, formatDate } from '@/utils/format'
import { useApp } from '@/context/AppContext'

export default function StudentDashboard() {
  const { activeStudent, clearanceRequests } = useApp()
  const student = activeStudent || currentStudent

  const approvedRequests = useMemo(() => {
    return clearanceRequests.filter((r) => r.studentId === student.id && r.status === 'approved')
  }, [clearanceRequests, student.id])

  const getApprovedRequest = (feeType: string) => {
    return approvedRequests.find((r) => r.feeType === feeType)
  }

  // Calculate dynamic totals
  const { totalUsdFee, totalUsdPaid, totalUsdPending } = useMemo(() => {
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

  const renderPaidTotal = () => {
    return formatUSD(totalUsdPaid)
  }

  const hostelValue = formatUSD(student.hostelFee)
  const academicValue = formatUSD(student.academicFee)

  const isFullyPaid = totalUsdPending === 0

  // Chart data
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
        <StatCard title="Paid Fee" value={renderPaidTotal()} icon={CheckCircle} variant="success" />
        <StatCard title="Pending Fee" value={formatUSD(totalUsdPending)} icon={Clock} variant="warning" />
        <StatCard title="Payment Status" value={<StatusBadge status={isFullyPaid ? 'paid' : 'partial'} />} icon={CreditCard} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Hostel Fee" value={hostelValue} icon={Building} />
        <StatCard title="Academic Fee" value={academicValue} icon={GraduationCap} />
        <StatCard title="Last Payment" value={student.lastPaymentDate ? formatDate(student.lastPaymentDate) : 'N/A'} icon={Calendar} subtitle={student.lastPaymentDate ? formatUSD(student.paymentHistory[0]?.amount ?? 0) : undefined} />
        <StatCard title="Next Due Date" value={formatDate(student.nextDueDate || '')} icon={Clock} variant="danger" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <DonutChartCard title="Fee Progress" description="Paid vs pending breakdown" data={feeProgress} centerLabel="Total" centerValue={formatUSD(student.totalFee)} />
        <LineChartCard title="Payment Timeline" description="Your recent payments" data={timeline} lines={[{ key: 'amount', color: '#6366f1', name: 'Amount' }]} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader><CardTitle className="text-base">Recent Activities</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {student.paymentHistory.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-4">No recent payments.</p>
            ) : (
              student.paymentHistory.slice(0, 4).map((p) => (
                <div key={p.id} className="flex items-start gap-3">
                  <div className="mt-1 h-2 w-2 rounded-full bg-primary shrink-0" />
                  <div>
                    <p className="text-sm font-medium">{p.description}</p>
                    <p className="text-xs text-muted-foreground">{formatDate(p.date)} · {formatUSD(p.amount)}</p>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-1">
          <CardHeader><CardTitle className="text-base">Upcoming Dues</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {student.feeRecords.filter((f) => f.pending > 0 && !getApprovedRequest(f.feeType)).slice(0, 4).map((f) => (
              <div key={f.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                <div>
                  <p className="text-sm font-medium">{f.feeType}</p>
                  <p className="text-xs text-muted-foreground">Due: {formatDate(f.dueDate)}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold">{formatUSD(f.pending)}</p>
                  <StatusBadge status={f.status} />
                </div>
              </div>
            ))}
            {student.feeRecords.filter((f) => f.pending > 0 && !getApprovedRequest(f.feeType)).length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-4">No upcoming dues.</p>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-1">
          <CardHeader><CardTitle className="text-base">Announcements</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {notifications.slice(0, 3).map((n) => (
              <div key={n.id} className="p-3 rounded-lg border">
                <div className="flex items-center gap-2 mb-1">
                  <Badge variant={n.type === 'warning' ? 'warning' : n.type === 'success' ? 'success' : 'info'}>{n.type}</Badge>
                  {!n.read && <span className="h-2 w-2 rounded-full bg-primary" />}
                </div>
                <p className="text-sm font-medium">{n.title}</p>
                <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{n.message}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
