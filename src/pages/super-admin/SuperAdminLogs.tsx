import { useState, useMemo } from 'react'
import { ShieldAlert, MapPin, Globe, Filter, RotateCcw, Activity, FileSpreadsheet, User, Calendar } from 'lucide-react'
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
import { useApp } from '@/context/AppContext'
import { formatDate } from '@/utils/format'

const PAGE_SIZE = 30

export default function SuperAdminLogs() {
  const { activities, addToast } = useApp()
  const [search, setSearch] = useState('')
  const [adminFilter, setAdminFilter] = useState('all')
  const [actionFilter, setActionFilter] = useState('all')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [page, setPage] = useState(1)

  const adminOptions = useMemo(() => {
    const set = new Set<string>()
    activities.forEach(a => { if (a.adminName) set.add(a.adminName) })
    return Array.from(set)
  }, [activities])

  const filteredLogs = useMemo(() => {
    const q = search.toLowerCase()
    return activities.filter((log) => {
      if (adminFilter !== 'all' && log.adminName !== adminFilter) return false
      if (actionFilter !== 'all' && log.action !== actionFilter) return false

      if (fromDate) {
        const logDate = new Date(log.timestamp).setHours(0, 0, 0, 0)
        const fDate = new Date(fromDate).setHours(0, 0, 0, 0)
        if (logDate < fDate) return false
      }

      if (toDate) {
        const logDate = new Date(log.timestamp).setHours(0, 0, 0, 0)
        const tDate = new Date(toDate).setHours(23, 59, 59, 999)
        if (logDate > tDate) return false
      }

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
  }, [activities, search, adminFilter, actionFilter, fromDate, toDate])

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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Breadcrumb items={[{ label: 'Super Admin', href: '/super-admin' }, { label: 'Activity Audit Logs' }]} />
          <h1 className="text-2xl font-bold mt-2 flex items-center gap-2">
            <ShieldAlert className="h-6 w-6 text-primary" /> Activity Audit Logs
          </h1>
          <p className="text-muted-foreground">Realtime audit stream of admin operations, data exports, IP addresses, and GPS locations</p>
        </div>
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
            a.location
          ]}
        />
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard title="Total Logged Activities" value={activities.length.toLocaleString()} icon={Activity} variant="primary" />
        <StatCard title="Data Export Operations" value={exportCount.toString()} icon={FileSpreadsheet} variant="warning" />
        <StatCard title="Active Admin Accounts" value={adminOptions.length.toString()} icon={User} variant="success" />
        <StatCard title="Mandatory Location Status" value="100% Verified" icon={Globe} variant="primary" />
      </div>

      {/* Filters Card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2"><Filter className="h-4 w-4 text-primary" /> Filter Activity Logs</CardTitle>
          <CardDescription>Search by admin, action type, IP address, location, or date range</CardDescription>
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
                  <SelectItem value="EXPORT_DATA">EXPORT DATA</SelectItem>
                  <SelectItem value="ADD_STUDENT">ADD STUDENT</SelectItem>
                  <SelectItem value="EDIT_STUDENT">EDIT STUDENT</SelectItem>
                  <SelectItem value="DELETE_STUDENT">DELETE STUDENT</SelectItem>
                  <SelectItem value="UPDATE_FEE">UPDATE FEE</SelectItem>
                  <SelectItem value="LOGIN">ADMIN LOGIN</SelectItem>
                  <SelectItem value="CLEARANCE_UPDATE">CLEARANCE UPDATE</SelectItem>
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

      {/* Activity Logs Table */}
      <Card>
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base">Realtime Activity Audit Table</CardTitle>
            <CardDescription>Showing {filteredLogs.length} matching audit logs</CardDescription>
          </div>
          <Badge variant="outline" className="font-mono text-xs">{filteredLogs.length} Entries</Badge>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[180px]">Timestamp</TableHead>
                <TableHead>Admin</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Description & Details</TableHead>
                <TableHead>IP Address</TableHead>
                <TableHead>Location Tag</TableHead>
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
                paginatedLogs.map((log) => {
                  const dateStr = new Date(log.timestamp).toLocaleString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                    hour12: true
                  })

                  return (
                    <TableRow key={log.id}>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap font-mono">
                        {dateStr}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <div className="font-medium text-sm">{log.adminName}</div>
                        <div className="text-[11px] text-muted-foreground">{log.adminEmail}</div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {getActionBadge(log.action)}
                      </TableCell>
                      <TableCell className="text-sm font-medium">
                        {log.description}
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-xs">
                        <span className="bg-muted px-2 py-0.5 rounded border">{log.ipAddress}</span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        <div className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
                          <span>{log.location}</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
          {totalPages > 1 && (
            <div className="p-4 border-t">
              <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
