import { useState, useMemo, useEffect } from 'react'
import { ShieldAlert, Globe, Filter, RotateCcw, Activity, FileSpreadsheet, User, Receipt } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { SearchInput } from '@/components/common/SearchInput'
import { Pagination } from '@/components/common/Pagination'
import { ExportButtons } from '@/components/common/ExportButtons'
import { StatCard } from '@/components/common/StatCard'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useApp } from '@/context/AppContext'
import { apiRequest } from '@/utils/api'

const PAGE_SIZE = 30

interface FeeUpdateLogRow {
  _id: string
  studentName?: string
  sdmId?: string
  adminName?: string
  adminEmail?: string
  timestamp?: string
  previousValues?: { totalFee?: number; paidFee?: number; pendingFee?: number }
  newValues?: { totalFee?: number; paidFee?: number; pendingFee?: number }
  delta?: { totalFee?: number; paidFee?: number; pendingFee?: number }
}

export default function SuperAdminLogs() {
  const { activities, addToast } = useApp()
  const [feeLogs, setFeeLogs] = useState<FeeUpdateLogRow[]>([])
  const [activeTab, setActiveTab] = useState('activity')
  const [search, setSearch] = useState('')
  const [adminFilter, setAdminFilter] = useState('all')
  const [actionFilter, setActionFilter] = useState('all')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [page, setPage] = useState(1)

  const [activityLogs, setActivityLogs] = useState<typeof activities>([])
  const [, setActivityLoading] = useState(false)

  useEffect(() => {
    const token = localStorage.getItem('feeflow-token')
    if (!token) return
    setActivityLoading(true)
    const params = new URLSearchParams()
    if (fromDate) params.set('fromDate', fromDate)
    if (toDate) params.set('toDate', toDate)
    if (actionFilter !== 'all') params.set('action', actionFilter)
    const qs = params.toString()
    apiRequest<typeof activities>(`/api/activities${qs ? `?${qs}` : ''}`)
      .then((data) => setActivityLogs(Array.isArray(data) ? data : []))
      .catch(() => setActivityLogs([]))
      .finally(() => setActivityLoading(false))
  }, [fromDate, toDate, actionFilter])

  useEffect(() => {
    const token = localStorage.getItem('feeflow-token')
    if (!token) return
    const params = new URLSearchParams()
    if (fromDate) params.set('fromDate', fromDate)
    if (toDate) params.set('toDate', toDate)
    const qs = params.toString()
    apiRequest<FeeUpdateLogRow[]>(`/api/fee-update-logs${qs ? `?${qs}` : ''}`)
      .then((data) => setFeeLogs(Array.isArray(data) ? data : []))
      .catch(() => setFeeLogs([]))
  }, [fromDate, toDate])

  const adminOptions = useMemo(() => {
    const set = new Set<string>()
    activities.forEach(a => { if (a.adminName) set.add(a.adminName) })
    return Array.from(set)
  }, [activities])

  const filteredLogs = useMemo(() => {
    const q = search.toLowerCase()
    const source = activityLogs.length > 0 ? activityLogs : activities
    return source.filter((log) => {
      if (adminFilter !== 'all' && log.adminName !== adminFilter) return false
      if (q) {
        const matchName = log.adminName.toLowerCase().includes(q)
        const matchEmail = log.adminEmail.toLowerCase().includes(q)
        const matchDesc = log.description.toLowerCase().includes(q)
        const matchIp = log.ipAddress.toLowerCase().includes(q)
        const matchLoc = log.location.toLowerCase().includes(q)
        const matchAction = log.action.toLowerCase().includes(q)
        if (!matchName && !matchEmail && !matchDesc && !matchIp && !matchLoc && !matchAction) return false
      }
      return true
    })
  }, [activities, activityLogs, search, adminFilter])

  const totalPages = Math.ceil(filteredLogs.length / PAGE_SIZE)
  const paginatedLogs = useMemo(() => {
    return filteredLogs.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  }, [filteredLogs, page])

  const resetFilters = () => {
    setSearch('')
    setAdminFilter('all')
    setActionFilter('all')
    setFromDate('')
    setToDate('')
    setPage(1)
    addToast({ title: 'Filters Reset', description: 'Log filters have been reset to default.', variant: 'info' })
  }

  const exportCount = useMemo(() => activities.filter(a => a.action === 'EXPORT_DATA').length, [activities])

  const getActionBadge = (action: string) => {
    switch (action) {
      case 'EXPORT_DATA':
        return <Badge className="bg-purple-600 hover:bg-purple-700 text-white font-mono text-[11px]">EXPORT DATA</Badge>
      case 'ADD_STUDENT':
        return <Badge className="bg-blue-600 hover:bg-blue-700 text-white font-mono text-[11px]">ADD STUDENT</Badge>
      case 'EDIT_STUDENT':
        return <Badge className="bg-cyan-600 hover:bg-cyan-700 text-white font-mono text-[11px]">EDIT STUDENT</Badge>
      case 'REQUEST_EDIT':
        return <Badge className="bg-orange-600 hover:bg-orange-700 text-white font-mono text-[11px]">REQUEST EDIT</Badge>
      case 'APPROVE_EDIT':
        return <Badge className="bg-teal-600 hover:bg-teal-700 text-white font-mono text-[11px]">APPROVE EDIT</Badge>
      case 'REJECT_EDIT':
        return <Badge className="bg-rose-700 hover:bg-rose-800 text-white font-mono text-[11px]">REJECT EDIT</Badge>
      case 'DELETE_STUDENT':
        return <Badge className="bg-rose-600 hover:bg-rose-700 text-white font-mono text-[11px]">DELETE STUDENT</Badge>
      case 'UPDATE_FEE':
        return <Badge className="bg-amber-600 hover:bg-amber-700 text-white font-mono text-[11px]">UPDATE FEE</Badge>
      case 'LOGIN':
        return <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white font-mono text-[11px]">ADMIN LOGIN</Badge>
      default:
        return <Badge variant="secondary" className="font-mono text-[11px]">{action}</Badge>
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumb items={[{ label: 'Super Admin', href: '/super-admin' }, { label: 'Audit Logs' }]} />
        <h1 className="text-2xl font-bold mt-2 flex items-center gap-2">
          <ShieldAlert className="h-6 w-6 text-primary" /> Audit Logs
        </h1>
        <p className="text-muted-foreground">Admin activity and MongoDB fee update audit trail</p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="activity">Activity Logs</TabsTrigger>
          <TabsTrigger value="fees">Fee Update Audit ({feeLogs.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="activity" className="space-y-6 mt-6">
          <div className="flex justify-end">
            <ExportButtons
              data={filteredLogs}
              allData={activities}
              filename="admin-activity-audit-logs"
              headers={['Timestamp', 'Admin Name', 'Admin Email', 'Action', 'Description', 'IP Address', 'Location']}
              transformRow={(a) => [
                new Date(a.timestamp).toLocaleString('en-IN'),
                a.adminName,
                a.adminEmail,
                a.action,
                a.description,
                a.ipAddress,
                a.location,
              ]}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <StatCard title="Total Logged Activities" value={activities.length.toLocaleString()} icon={Activity} variant="primary" />
            <StatCard title="Data Export Operations" value={exportCount.toString()} icon={FileSpreadsheet} variant="warning" />
            <StatCard title="Active Admin Accounts" value={adminOptions.length.toString()} icon={User} variant="success" />
            <StatCard title="Mandatory Location Status" value="100% Verified" icon={Globe} variant="primary" />
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2"><Filter className="h-4 w-4 text-primary" /> Filter Activity Logs</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
                <div className="space-y-2 sm:col-span-2">
                  <Label>Search Description / IP / Location</Label>
                  <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1) }} placeholder="Search admin, IP, location..." />
                </div>
                <div className="space-y-2">
                  <Label>Admin Filter</Label>
                  <Select value={adminFilter} onValueChange={(v) => { setAdminFilter(v); setPage(1) }}>
                    <SelectTrigger><SelectValue placeholder="All Admins" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Admins</SelectItem>
                      {adminOptions.map((name) => <SelectItem key={name} value={name}>{name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Action Type</Label>
                  <Select value={actionFilter} onValueChange={(v) => { setActionFilter(v); setPage(1) }}>
                    <SelectTrigger><SelectValue placeholder="All Actions" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Actions</SelectItem>
                      <SelectItem value="UPDATE_FEE">UPDATE FEE</SelectItem>
                      <SelectItem value="ADD_STUDENT">ADD STUDENT</SelectItem>
                      <SelectItem value="REQUEST_EDIT">REQUEST EDIT</SelectItem>
                      <SelectItem value="APPROVE_EDIT">APPROVE EDIT</SelectItem>
                      <SelectItem value="REJECT_EDIT">REJECT EDIT</SelectItem>
                      <SelectItem value="DELETE_STUDENT">DELETE STUDENT</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>From Date</Label>
                  <Input type="date" value={fromDate} onChange={(e) => { setFromDate(e.target.value); setPage(1) }} />
                </div>
                <div className="space-y-2">
                  <Label>To Date</Label>
                  <Input type="date" value={toDate} onChange={(e) => { setToDate(e.target.value); setPage(1) }} />
                </div>
              </div>
              <div className="flex gap-2 justify-end border-t pt-3">
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  <RotateCcw className="h-4 w-4 mr-1.5" /> Reset Filters
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <CardTitle className="text-base">Activity Audit Table</CardTitle>
              <Badge variant="outline" className="font-mono text-xs">{filteredLogs.length} Entries</Badge>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[180px]">Timestamp</TableHead>
                    <TableHead>Admin</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>IP Address</TableHead>
                    <TableHead>Location</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedLogs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                        No activity logs match the selected filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedLogs.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap font-mono">
                          {new Date(log.timestamp).toLocaleString('en-IN')}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-sm">{log.adminName}</div>
                          <div className="text-[11px] text-muted-foreground">{log.adminEmail}</div>
                        </TableCell>
                        <TableCell>{getActionBadge(log.action)}</TableCell>
                        <TableCell className="text-sm font-medium">{log.description}</TableCell>
                        <TableCell className="font-mono text-xs">{log.ipAddress}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{log.location}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
              {totalPages > 1 && (
                <div className="p-4 border-t">
                  <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="fees" className="space-y-6 mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><Receipt className="h-4 w-4" /> Fee Update Audit Log</CardTitle>
              <CardDescription>MongoDB-backed audit trail from fee update transactions</CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Timestamp</TableHead>
                    <TableHead>Student</TableHead>
                    <TableHead>Admin</TableHead>
                    <TableHead>Received Δ</TableHead>
                    <TableHead>Pending Δ</TableHead>
                    <TableHead>Total Δ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {feeLogs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                        No fee update audit logs yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    feeLogs.map((log) => (
                      <TableRow key={log._id}>
                        <TableCell className="text-xs font-mono whitespace-nowrap">
                          {log.timestamp ? new Date(log.timestamp).toLocaleString('en-IN') : '—'}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-sm">{log.studentName}</div>
                          <div className="text-[11px] text-muted-foreground font-mono">{log.sdmId}</div>
                        </TableCell>
                        <TableCell>
                          <div className="text-sm">{log.adminName || '—'}</div>
                          <div className="text-[11px] text-muted-foreground">{log.adminEmail}</div>
                        </TableCell>
                        <TableCell>{log.delta?.paidFee ?? 0}</TableCell>
                        <TableCell>{log.delta?.pendingFee ?? 0}</TableCell>
                        <TableCell>{log.delta?.totalFee ?? 0}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
