import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Users, Clock, Wallet, TrendingUp, CalendarDays } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { StatCard } from '@/components/common/StatCard'
import { MultiBarChartCard, LineChartCard } from '@/components/charts/ChartComponents'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { getAdminStudents, getMonthlyCollection, activities, getDashboardStats } from '@/data/mockData'
import { formatCurrency, formatDate } from '@/utils/format'

export default function AdminDashboard() {
  const navigate = useNavigate()
  const adminStudents = getAdminStudents('admin-1')
  const stats = getDashboardStats()
  const monthlyData = getMonthlyCollection()

  const adminStats = useMemo(() => ({
    totalStudents: adminStudents.length,
    pendingFees: adminStudents.reduce((s, st) => s + st.pendingFee, 0),
    totalCollection: adminStudents.reduce((s, st) => s + st.paidFee, 0),
    todayCollection: stats.todayCollection,
    monthlyCollection: stats.monthlyCollection,
  }), [adminStudents, stats])

  const growthData = monthlyData.map((d: any, i: number) => ({ name: d.name, students: 15 + i * 2, collection: d.collection }))

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Dashboard' }]} />
      <div>
        <h1 className="text-2xl font-bold">Admin Dashboard</h1>
        <p className="text-muted-foreground">Overview of your assigned students</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard title="Total Students" value={adminStats.totalStudents} icon={Users} variant="primary" />
        <StatCard title="Pending Fees" value={formatCurrency(adminStats.pendingFees)} icon={Clock} variant="warning" />
        <StatCard title="Total Collection" value={formatCurrency(adminStats.totalCollection)} icon={Wallet} variant="success" />
        <StatCard title="Today's Collection" value={formatCurrency(adminStats.todayCollection)} icon={CalendarDays} />
        <StatCard title="Monthly Collection" value={formatCurrency(adminStats.monthlyCollection)} icon={TrendingUp} variant="primary" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <MultiBarChartCard title="Monthly Collection" description="Collection vs pending fees" data={monthlyData} bars={[
          { key: 'collection', color: '#6366f1', name: 'Collection' },
          { key: 'pending', color: '#f59e0b', name: 'Pending' },
        ]} onCardClick={() => navigate('/admin/reports')} className="cursor-pointer transition-shadow hover:shadow-md" />
        <LineChartCard title="Student Growth" description="Assigned students over time" data={growthData} lines={[
          { key: 'students', color: '#10b981', name: 'Students' },
        ]} onCardClick={() => navigate('/admin/students')} className="cursor-pointer transition-shadow hover:shadow-md" />
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Recent Activities</CardTitle>
          <Link to="/admin/students" className="text-sm text-primary hover:underline">View all students</Link>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {activities.map((a) => (
              <div key={a.id} className="flex items-start gap-3 pb-4 border-b last:border-0 last:pb-0">
                <div className="mt-1 h-2 w-2 rounded-full bg-primary shrink-0" />
                <div className="flex-1">
                  <p className="text-sm font-medium">{a.action}</p>
                  <p className="text-xs text-muted-foreground">{a.description}</p>
                </div>
                <span className="text-xs text-muted-foreground whitespace-nowrap">{formatDate(a.timestamp)}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
