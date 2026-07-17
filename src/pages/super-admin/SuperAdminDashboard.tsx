import { motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import {
  Users, Wallet, Clock, CalendarDays, TrendingUp, Building2, Shield, UserX,
} from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { StatCard } from '@/components/common/StatCard'
import {
  MultiBarChartCard, PieChartCard, AreaChartCard, LineChartCard,
} from '@/components/charts/ChartComponents'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  getDashboardStats, getMonthlyCollection, getUniversityWiseData,
  getSessionWiseData, getPaymentTrends, getFeeBreakdown,
} from '@/data/mockData'
import { formatCurrency } from '@/utils/format'

export default function SuperAdminDashboard() {
  const navigate = useNavigate()
  const stats = getDashboardStats()
  const monthlyData = getMonthlyCollection()
  const uniData = getUniversityWiseData()
  const sessionData = getSessionWiseData()
  const paymentTrends = getPaymentTrends()
  const feeBreakdown = getFeeBreakdown()

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Executive Dashboard' }]} />
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-3xl font-bold tracking-tight">Executive Dashboard</h1>
        <p className="text-muted-foreground">Complete overview across all universities and admins</p>
      </motion.div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Students" value={stats.totalStudents.toLocaleString()} icon={Users} variant="primary" trend={{ value: 12, label: 'vs last month' }} />
        <StatCard title="Total Revenue" value={formatCurrency(stats.totalRevenue)} icon={Wallet} variant="success" trend={{ value: 8.5, label: 'vs last month' }} />
        <StatCard title="Pending Revenue" value={formatCurrency(stats.pendingRevenue)} icon={Clock} variant="warning" />
        <StatCard title="Today's Collection" value={formatCurrency(stats.todayCollection)} icon={CalendarDays} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Monthly Collection" value={formatCurrency(stats.monthlyCollection)} icon={TrendingUp} variant="primary" />
        <StatCard title="Total Universities" value="5" icon={Building2} />
        <StatCard title="Active Admins" value={stats.activeAdmins} icon={Shield} variant="success" />
        <StatCard title="Inactive Students" value={stats.inactiveStudents} icon={UserX} variant="danger" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <AreaChartCard
          title="Revenue Trends"
          description="Monthly revenue collection"
          data={monthlyData}
          dataKey="collection"
          color="#6366f1"
          onCardClick={() => navigate('/super-admin/reports')}
          className="cursor-pointer transition-shadow hover:shadow-md"
        />
        <LineChartCard title="Payment Trends" description="Paid vs pending over time" data={paymentTrends} lines={[
          { key: 'paid', color: '#10b981', name: 'Paid' },
          { key: 'pending', color: '#f59e0b', name: 'Pending' },
        ]} onCardClick={() => navigate('/super-admin/analytics')} className="cursor-pointer transition-shadow hover:shadow-md" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <MultiBarChartCard
          title="University Comparison"
          data={uniData}
          bars={[{ key: 'collection', color: '#6366f1', name: 'Collection' }]}
          onCardClick={() => navigate('/super-admin/reports')}
          className="cursor-pointer transition-shadow hover:shadow-md"
        />
        <MultiBarChartCard
          title="Session Comparison"
          data={sessionData}
          bars={[{ key: 'collection', color: '#10b981', name: 'Collection' }]}
          onCardClick={() => navigate('/super-admin/reports')}
          className="cursor-pointer transition-shadow hover:shadow-md"
        />
        <PieChartCard
          title="Fee Distribution"
          data={feeBreakdown}
          onCardClick={() => navigate('/super-admin/reports')}
          className="cursor-pointer transition-shadow hover:shadow-md"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Hostel Collection</CardTitle></CardHeader>
          <CardContent>
            <MultiBarChartCard
              title=""
              data={uniData.map((u: any) => ({ ...u, hostel: Math.round(Number(u.collection) * 0.3) }))}
              bars={[{ key: 'hostel', color: '#8b5cf6', name: 'Hostel' }]}
              className="border-0 shadow-none cursor-pointer"
              onCardClick={() => navigate('/super-admin/reports')}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Academic Collection</CardTitle></CardHeader>
          <CardContent>
            <MultiBarChartCard
              title=""
              data={uniData.map((u: any) => ({ ...u, academic: Math.round(Number(u.collection) * 0.65) }))}
              bars={[{ key: 'academic', color: '#3b82f6', name: 'Academic' }]}
              className="border-0 shadow-none cursor-pointer"
              onCardClick={() => navigate('/super-admin/reports')}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
