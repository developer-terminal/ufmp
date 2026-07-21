import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Filter, RotateCcw, Search } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { ExportButtons } from '@/components/common/ExportButtons'
import {
  MultiBarChartCard, PieChartCard, AreaChartCard, LineChartCard,
} from '@/components/charts/ChartComponents'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { SESSIONS, UNIVERSITIES } from '@/constants'
import { admins } from '@/data/mockData'
import { useApp } from '@/context/AppContext'
import { useStudents } from '@/context/StudentContext'
import { useMemo } from 'react'

export default function SuperAdminAnalytics() {
  const navigate = useNavigate()
  const { addToast } = useApp()
  const [search, setSearch] = useState('')
  const { students: liveStudents } = useStudents()

  const monthlyCollectionData = useMemo(() => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    return months.map((month) => {
      let collection = 0
      let pending = 0
      liveStudents.forEach((st) => {
        (st.paymentHistory || []).forEach((p: any) => {
          const m = new Date(p.date).toLocaleDateString('en-US', { month: 'short' })
          if (m === month) collection += (p.amountUsd ?? p.amount ?? 0)
        })
      })
      return { name: month, collection, pending }
    })
  }, [liveStudents])

  const feeBreakdownData = useMemo(() => {
    const totalAcademic = liveStudents.reduce((sum, s) => sum + s.totalFee, 0)
    return [
      { name: 'Tuition Fee', value: totalAcademic },
      {
        name: 'Hostel Fee',
        value: liveStudents.reduce((sum, s) => {
          const records = s.feeRecords || []
          const hostel = records.find((r: any) => r.feeType === 'Hostel')
          return sum + (hostel?.amount || 0)
        }, 0)
      },
      {
        name: 'Mess Fee',
        value: liveStudents.reduce((sum, s) => {
          const records = s.feeRecords || []
          const mess = records.find((r: any) => r.feeType === 'Mess')
          return sum + (mess?.amount || 0)
        }, 0)
      }
    ]
  }, [liveStudents])

  const paymentTrendsData = useMemo(() => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    return months.map((month) => {
      let paid = 0
      let pending = 0
      liveStudents.forEach((st) => {
        (st.paymentHistory || []).forEach((p: any) => {
          const m = new Date(p.date).toLocaleDateString('en-US', { month: 'short' })
          if (m === month) paid += (p.amountUsd ?? p.amount ?? 0)
        })
      })
      return { name: month, paid, pending }
    })
  }, [liveStudents])

  const universityWiseData = useMemo(() => {
    return UNIVERSITIES.map((u) => {
      const uStudents = liveStudents.filter(s => s.universityId === u.id || s.university.toLowerCase() === u.name.toLowerCase())
      const collection = uStudents.reduce((sum, s) => sum + s.paidFee, 0)
      const pending = uStudents.reduce((sum, s) => sum + (s.pendingFee > 0 ? s.pendingFee : 0), 0)
      return {
        name: u.code,
        students: uStudents.length,
        collection,
        pending,
      }
    })
  }, [liveStudents])

  const sessionWiseData = useMemo(() => {
    return SESSIONS.map((s) => {
      const sStudents = liveStudents.filter(st => st.sessionId === s.id || st.session === s.name)
      const collection = sStudents.reduce((sum, st) => sum + st.paidFee, 0)
      const pending = sStudents.reduce((sum, st) => sum + (st.pendingFee > 0 ? st.pendingFee : 0), 0)
      return {
        name: s.name,
        students: sStudents.length,
        collection,
        pending,
      }
    })
  }, [liveStudents])

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Breadcrumb items={[{ label: 'Analytics' }]} />
          <h1 className="text-2xl font-bold mt-2">Advanced Analytics</h1>
        </div>
        <ExportButtons />
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><Filter className="h-4 w-4" /> Advanced Filters</CardTitle></CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
            <div className="space-y-2"><Label>University</Label><Select defaultValue="all"><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All</SelectItem>{UNIVERSITIES.map((u) => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-2"><Label>Session</Label><Select defaultValue="all"><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All</SelectItem>{SESSIONS.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-2"><Label>Admin</Label><Select defaultValue="all"><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All</SelectItem>{admins.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-2"><Label>Status</Label><Select defaultValue="all"><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All</SelectItem><SelectItem value="paid">Paid</SelectItem><SelectItem value="pending">Pending</SelectItem></SelectContent></Select></div>
            <div className="space-y-2"><Label>Search</Label><div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" placeholder="Search..." /></div></div>
          </div>
          <div className="flex gap-2 mt-4">
            <Button onClick={() => addToast({ title: 'Filters applied', variant: 'success' })}><Filter className="h-4 w-4 mr-2" /> Apply</Button>
            <Button variant="outline" onClick={() => { setSearch(''); addToast({ title: 'Reset', variant: 'info' }) }}><RotateCcw className="h-4 w-4 mr-2" /> Reset</Button>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="revenue">Revenue</TabsTrigger>
          <TabsTrigger value="university">University</TabsTrigger>
          <TabsTrigger value="session">Session</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-6 space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <AreaChartCard title="Revenue Graph" data={monthlyCollectionData} dataKey="collection" onCardClick={() => navigate('/super-admin/reports')} className="cursor-pointer transition-shadow hover:shadow-md" />
            <PieChartCard title="Fee Type Distribution" data={feeBreakdownData} onCardClick={() => navigate('/super-admin/reports')} className="cursor-pointer transition-shadow hover:shadow-md" />
          </div>
          <LineChartCard title="Payment Trends" data={paymentTrendsData} lines={[
            { key: 'paid', color: '#10b981', name: 'Paid' },
            { key: 'pending', color: '#f59e0b', name: 'Pending' },
          ]} onCardClick={() => navigate('/super-admin/reports')} className="cursor-pointer transition-shadow hover:shadow-md" />
        </TabsContent>

        <TabsContent value="revenue" className="mt-6">
          <MultiBarChartCard title="Monthly Collection vs Pending" data={monthlyCollectionData} bars={[
            { key: 'collection', color: '#6366f1', name: 'Collection' },
            { key: 'pending', color: '#f59e0b', name: 'Pending' },
          ]} onCardClick={() => navigate('/super-admin/reports')} className="cursor-pointer transition-shadow hover:shadow-md" />
        </TabsContent>

        <TabsContent value="university" className="mt-6">
          <MultiBarChartCard title="University-wise Reports" data={universityWiseData} bars={[
            { key: 'collection', color: '#6366f1', name: 'Collection' },
            { key: 'pending', color: '#ef4444', name: 'Pending' },
          ]} onCardClick={() => navigate('/super-admin/reports')} className="cursor-pointer transition-shadow hover:shadow-md" />
        </TabsContent>

        <TabsContent value="session" className="mt-6">
          <MultiBarChartCard title="Session-wise Reports" data={sessionWiseData} bars={[
            { key: 'collection', color: '#10b981', name: 'Collection' },
            { key: 'students', color: '#6366f1', name: 'Students' },
          ]} onCardClick={() => navigate('/super-admin/reports')} className="cursor-pointer transition-shadow hover:shadow-md" />
        </TabsContent>
      </Tabs>
    </div>
  )
}
