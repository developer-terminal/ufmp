import { useState, useMemo } from 'react'
import { Clock, Filter, RotateCcw, Users, Wallet } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { ExportButtons } from '@/components/common/ExportButtons'
import { StatCard } from '@/components/common/StatCard'
import { Pagination } from '@/components/common/Pagination'
import { MultiBarChartCard, PieChartCard, LineChartCard } from '@/components/charts/ChartComponents'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { SESSIONS, UNIVERSITIES } from '@/constants'
import { formatCurrency } from '@/utils/format'
import { useStudents } from '@/context/StudentContext'
import { useApp } from '@/context/AppContext'

export default function AdminReports() {
  const { addToast } = useApp()
  const { students: liveStudents } = useStudents()
  const [filters, setFilters] = useState({ university: 'all', session: 'all', status: 'all' })

  const applyFilters = () => addToast({ title: 'Filters applied', variant: 'success' })
  const resetFilters = () => { setFilters({ university: 'all', session: 'all', status: 'all' }); addToast({ title: 'Filters reset', variant: 'info' }) }
  
  const filteredStudents = useMemo(() => {
    return liveStudents.filter((student) => {
      // Handle university mapping matching name or ID
      if (filters.university !== 'all' && student.universityId !== filters.university && student.university !== filters.university) return false
      // Handle session matching name or ID
      if (filters.session !== 'all' && student.sessionId !== filters.session && student.session !== filters.session) return false
      if (filters.status !== 'all' && student.paymentStatus !== filters.status) return false
      return true
    })
  }, [liveStudents, filters])

  const stats = useMemo(() => {
    const totalStudents = filteredStudents.length
    const totalRevenue = filteredStudents.reduce((sum, s) => sum + (s.paidFee || 0), 0)
    const pendingRevenue = filteredStudents.reduce((sum, s) => sum + (s.pendingFee > 0 ? s.pendingFee : 0), 0)
    return { totalStudents, totalRevenue, pendingRevenue }
  }, [filteredStudents])

  const uniData = useMemo(() => {
    const data: Record<string, { name: string; collection: number; pending: number }> = {}
    filteredStudents.forEach((st) => {
      const u = st.university || 'Other'
      if (!data[u]) {
        data[u] = { name: u, collection: 0, pending: 0 }
      }
      data[u].collection += st.paidFee || 0
      data[u].pending += st.pendingFee > 0 ? st.pendingFee : 0
    })
    return Object.values(data)
  }, [filteredStudents])

  const feeBreakdown = useMemo(() => {
    const totalAcademic = filteredStudents.reduce((sum, s) => sum + (s.academicFee || 0), 0)
    const totalHostel = filteredStudents.reduce((sum, s) => sum + (s.hostelFee || 0), 0)
    const totalOther = filteredStudents.reduce((sum, s) => sum + (s.messCharges || s.otherCharges || 0), 0)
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
  }, [filteredStudents])

  const monthlyData = useMemo(() => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    return months.map((month) => {
      let collection = 0
      let pending = 0
      filteredStudents.forEach((st) => {
        (st.paymentHistory || []).forEach((p: any) => {
          const m = new Date(p.date).toLocaleDateString('en-US', { month: 'short' })
          if (m === month) {
            collection += p.amountUsd ?? p.amount ?? 0
          }
        })
      })
      return { name: month, collection, pending }
    })
  }, [filteredStudents])

  const growthData = useMemo(() => {
    return monthlyData.map((d: any, i: number) => ({
      name: d.name,
      students: filteredStudents.length > 0 ? Math.round((filteredStudents.length * (i + 1)) / 12) : 0,
      collection: d.collection
    }))
  }, [monthlyData, filteredStudents])

  const [page, setPage] = useState(1)
  const PAGE_SIZE = 30

  const reportRows = useMemo(() => {
    const groups: Record<string, { universityName: string; totalStudents: number; session: string; paidFee: number; pendingAmount: number }> = {}
    filteredStudents.forEach((st) => {
      const key = `${st.university}-${st.session}`
      if (!groups[key]) {
        groups[key] = {
          universityName: st.university,
          totalStudents: 0,
          session: st.session || '—',
          paidFee: 0,
          pendingAmount: 0,
        }
      }
      groups[key].totalStudents++
      groups[key].paidFee += st.paidFee || 0
      groups[key].pendingAmount += st.pendingFee || 0
    })
    return Object.values(groups).sort((a, b) => a.universityName.localeCompare(b.universityName))
  }, [filteredStudents])

  const totalPages = Math.ceil(reportRows.length / PAGE_SIZE)
  const paginatedRows = useMemo(
    () => reportRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [reportRows, page]
  )



  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Breadcrumb items={[{ label: 'Reports' }]} />
          <h1 className="text-2xl font-bold mt-2">Reports</h1>
        </div>
        <ExportButtons
          data={filteredStudents}
          allData={liveStudents}
          filename="filtered-students-report"
          headers={['SDM ID', 'Name', 'Email', 'Phone', 'Passport', 'University', 'Course', 'Session', 'Total Fee', 'Paid Fee', 'Pending Fee', 'Payment Status']}
          transformRow={(s) => [s.sdmId, s.name, s.email, s.phone, s.passportNumber, s.university, s.course, s.session, s.totalFee, s.paidFee, s.pendingFee, s.paymentStatus]}
        />
      </div>

      <Card>
        <CardContent className="p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b">
            <div>
              <CardTitle className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Filter className="h-4 w-4" /> Filters
              </CardTitle>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 mt-4">
            <div className="space-y-2"><Label>University</Label><Select value={filters.university} onValueChange={(v) => setFilters({ ...filters, university: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All</SelectItem>{UNIVERSITIES.map((u) => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-2"><Label>Session</Label><Select value={filters.session} onValueChange={(v) => setFilters({ ...filters, session: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All</SelectItem>{SESSIONS.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-2"><Label>Status</Label><Select value={filters.status} onValueChange={(v) => setFilters({ ...filters, status: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All</SelectItem><SelectItem value="paid">Paid</SelectItem><SelectItem value="pending">Pending</SelectItem><SelectItem value="overdue">Overdue</SelectItem></SelectContent></Select></div>
            <div className="space-y-2"><Label>From Date</Label><Input type="date" /></div>
            <div className="space-y-2"><Label>To Date</Label><Input type="date" /></div>
          </div>
          <div className="flex gap-2 mt-4">
            <Button onClick={applyFilters}><Filter className="h-4 w-4 mr-2" /> Apply Filters</Button>
            <Button variant="outline" onClick={resetFilters}><RotateCcw className="h-4 w-4 mr-2" /> Reset</Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard title="Total Students" value={stats.totalStudents.toLocaleString()} icon={Users} />
        <StatCard title="Total Collection" value={formatCurrency(stats.totalRevenue)} icon={Wallet} variant="success" />
        <StatCard title="Pending Fees" value={formatCurrency(stats.pendingRevenue)} icon={Clock} variant="warning" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <MultiBarChartCard title="University-wise Collection" data={uniData} bars={[
          { key: 'collection', color: '#6366f1', name: 'Collection' },
          { key: 'pending', color: '#f59e0b', name: 'Pending' },
        ]} />
        <PieChartCard title="Fee Breakdown" data={feeBreakdown} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <MultiBarChartCard title="Monthly Collection" description="Collection vs pending fees" data={monthlyData} bars={[
          { key: 'collection', color: '#6366f1', name: 'Collection' },
          { key: 'pending', color: '#f59e0b', name: 'Pending' },
        ]} />
        <LineChartCard title="Student Growth" description="Assigned students over time" data={growthData} lines={[
          { key: 'students', color: '#10b981', name: 'Students' },
        ]} />
      </div>

      <Card>
        <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">University Session Fee Report</CardTitle>
            <p className="text-xs text-muted-foreground mt-0.5">Showing fee collection breakdown aggregated by university and session</p>
          </div>
          <ExportButtons
            data={reportRows}
            allData={reportRows}
            filename="university-session-fee-report"
            headers={['University Name', 'Total Students', 'Session', 'Paid Fee ($)', 'Pending Amount ($)']}
            transformRow={(row) => [row.universityName, row.totalStudents, row.session, row.paidFee, row.pendingAmount]}
          />
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>University Name</TableHead>
                <TableHead className="text-right">Total Students</TableHead>
                <TableHead>Session</TableHead>
                <TableHead className="text-right">Paid Fee</TableHead>
                <TableHead className="text-right">Pending Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedRows.map((row) => (
                <TableRow key={`${row.universityName}-${row.session}`}>
                  <TableCell className="font-medium">{row.universityName}</TableCell>
                  <TableCell className="text-right">{row.totalStudents.toLocaleString()}</TableCell>
                  <TableCell>{row.session}</TableCell>
                  <TableCell className="text-right text-emerald-600">{formatCurrency(row.paidFee)}</TableCell>
                  <TableCell className="text-right text-amber-600">{formatCurrency(row.pendingAmount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {totalPages > 1 && (
            <div className="p-4 border-t">
              <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
