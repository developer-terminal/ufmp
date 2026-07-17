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
import { admins, getMonthlyCollection, getUniversityWiseData, getPaymentTrends, getFeeBreakdown, getSessionWiseData } from '@/data/mockData'
import { useApp } from '@/context/AppContext'

export default function SuperAdminAnalytics() {
  const navigate = useNavigate()
  const { addToast } = useApp()
  const [search, setSearch] = useState('')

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
            <AreaChartCard title="Revenue Graph" data={getMonthlyCollection()} dataKey="collection" onCardClick={() => navigate('/super-admin/reports')} className="cursor-pointer transition-shadow hover:shadow-md" />
            <PieChartCard title="Fee Type Distribution" data={getFeeBreakdown()} onCardClick={() => navigate('/super-admin/reports')} className="cursor-pointer transition-shadow hover:shadow-md" />
          </div>
          <LineChartCard title="Payment Trends" data={getPaymentTrends()} lines={[
            { key: 'paid', color: '#10b981', name: 'Paid' },
            { key: 'pending', color: '#f59e0b', name: 'Pending' },
          ]} onCardClick={() => navigate('/super-admin/reports')} className="cursor-pointer transition-shadow hover:shadow-md" />
        </TabsContent>

        <TabsContent value="revenue" className="mt-6">
          <MultiBarChartCard title="Monthly Collection vs Pending" data={getMonthlyCollection()} bars={[
            { key: 'collection', color: '#6366f1', name: 'Collection' },
            { key: 'pending', color: '#f59e0b', name: 'Pending' },
          ]} onCardClick={() => navigate('/super-admin/reports')} className="cursor-pointer transition-shadow hover:shadow-md" />
        </TabsContent>

        <TabsContent value="university" className="mt-6">
          <MultiBarChartCard title="University-wise Reports" data={getUniversityWiseData()} bars={[
            { key: 'collection', color: '#6366f1', name: 'Collection' },
            { key: 'pending', color: '#ef4444', name: 'Pending' },
          ]} onCardClick={() => navigate('/super-admin/reports')} className="cursor-pointer transition-shadow hover:shadow-md" />
        </TabsContent>

        <TabsContent value="session" className="mt-6">
          <MultiBarChartCard title="Session-wise Reports" data={getSessionWiseData()} bars={[
            { key: 'collection', color: '#10b981', name: 'Collection' },
            { key: 'students', color: '#6366f1', name: 'Students' },
          ]} onCardClick={() => navigate('/super-admin/reports')} className="cursor-pointer transition-shadow hover:shadow-md" />
        </TabsContent>
      </Tabs>
    </div>
  )
}
