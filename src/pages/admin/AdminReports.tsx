import { useMemo, useState } from 'react'
import { Clock, Download, Filter, RotateCcw, Users, Wallet } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { ExportButtons } from '@/components/common/ExportButtons'
import { StatCard } from '@/components/common/StatCard'
import { MultiBarChartCard, PieChartCard } from '@/components/charts/ChartComponents'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { SESSIONS, UNIVERSITIES } from '@/constants'
import { students, getUniversitySessionReport, getUniversityWiseData, getFeeBreakdown, getDashboardStats } from '@/data/mockData'
import { formatCurrency } from '@/utils/format'
import { downloadCsv } from '@/utils/csv'
import { useApp } from '@/context/AppContext'
export default function AdminReports() {
  const { addToast } = useApp()
  const stats = getDashboardStats()
  const uniData = getUniversityWiseData()
  const feeBreakdown = getFeeBreakdown()
  const [filters, setFilters] = useState({ university: 'all', session: 'all', status: 'all' })

  const applyFilters = () => addToast({ title: 'Filters applied', variant: 'success' })
  const resetFilters = () => { setFilters({ university: 'all', session: 'all', status: 'all' }); addToast({ title: 'Filters reset', variant: 'info' }) }
  const filteredStudents = useMemo(() => {
    return students.filter((student) => {
      if (filters.university !== 'all' && student.universityId !== filters.university) return false
      if (filters.session !== 'all' && student.sessionId !== filters.session) return false
      if (filters.status !== 'all' && student.paymentStatus !== filters.status) return false
      return true
    })
  }, [filters])

  const reportRows = useMemo(
    () => getUniversitySessionReport(filteredStudents),
    [filteredStudents]
  )

  const exportReportCsv = () => {
    downloadCsv(
      'university-session-fee-report.csv',
      ['University Name', 'Total Students', 'Session', 'Paid Fee', 'Pending Amount'],
      reportRows.map((row) => [
        row.universityName,
        row.totalStudents,
        row.session,
        row.paidFee,
        row.pendingAmount,
      ])
    )
    addToast({ title: 'CSV export complete', description: 'University session report downloaded.', variant: 'success' })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Breadcrumb items={[{ label: 'Reports' }]} />
          <h1 className="text-2xl font-bold mt-2">Reports</h1>
        </div>
        <ExportButtons />
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><Filter className="h-4 w-4" /> Filters</CardTitle></CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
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

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">University Session Fee Report</CardTitle>
          <Button size="sm" variant="outline" onClick={exportReportCsv}>
            <Download className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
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
              {reportRows.map((row) => (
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
        </CardContent>
      </Card>
    </div>
  )
}
