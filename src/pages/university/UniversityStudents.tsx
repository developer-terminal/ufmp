import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Eye, Users, Clock, CheckCircle2, AlertOctagon } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { SearchInput } from '@/components/common/SearchInput'
import { Pagination } from '@/components/common/Pagination'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { useApp } from '@/context/AppContext'
import { useStudentList } from '@/hooks/useStudentList'
import { useStudentStats } from '@/hooks/useStudentStats'
import { getInitials, formatStudentAmount, getStudentYearLabel } from '@/utils/format'
import { listStudentFees } from '@/utils/studentFees'
import { studentRouteId } from '@/utils/studentId'
import { StatusBadge } from '@/components/common/StatusBadge'
import { derivePaymentStatusFromFees } from '@/utils/feeCalc'

const PAGE_SIZE = 25

export default function UniversityStudents() {
  const { currentUser } = useApp()
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'paid' | 'excess'>('all')

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 300)
    return () => window.clearTimeout(timer)
  }, [search])

  const { items: pageRows, total, loading } = useStudentList({
    page,
    limit: PAGE_SIZE,
    q: debouncedSearch,
    filter: statusFilter === 'all' ? undefined : statusFilter,
  })
  const { stats } = useStudentStats({})
  const counts = {
    all: stats.totalStudents,
    pending: stats.pendingCount,
    paid: stats.paidCount,
    excess: stats.excessCount,
  }
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <Breadcrumb items={[{ label: 'University', href: '/university' }, { label: 'Students' }]} />
          <h1 className="text-2xl font-bold mt-1">Students</h1>
          <p className="text-sm text-muted-foreground">
            {currentUser?.universityName || 'University'} — view only
          </p>
        </div>
        <Badge variant="secondary">No edit access</Badge>
      </div>

      <div className="flex flex-wrap gap-2">
        {([
          { key: 'all', label: 'All', icon: Users, count: counts.all },
          { key: 'pending', label: 'Pending', icon: Clock, count: counts.pending },
          { key: 'paid', label: 'Paid', icon: CheckCircle2, count: counts.paid },
          { key: 'excess', label: 'Excess', icon: AlertOctagon, count: counts.excess },
        ] as const).map((f) => (
          <Button
            key={f.key}
            size="sm"
            variant={statusFilter === f.key ? 'default' : 'outline'}
            onClick={() => { setStatusFilter(f.key); setPage(1) }}
          >
            <f.icon className="h-3.5 w-3.5 mr-1.5" />
            {f.label}
            <Badge variant="secondary" className="ml-2 h-5 px-1.5">{f.count}</Badge>
          </Button>
        ))}
      </div>

      <Card>
        <CardContent className="p-4 space-y-4">
          <SearchInput
            value={search}
            onChange={(v) => { setSearch(v); setPage(1) }}
            placeholder="Search by name, SDM ID, phone, email…"
          />

          {loading ? (
            <p className="text-sm text-muted-foreground py-10 text-center">Loading students…</p>
          ) : pageRows.length === 0 ? (
            <p className="text-sm text-muted-foreground py-10 text-center">No students match your filters.</p>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Session</TableHead>
                    <TableHead>Year</TableHead>
                    <TableHead className="text-right">Fixed</TableHead>
                    <TableHead className="text-right">Paid</TableHead>
                    <TableHead className="text-right">Pending</TableHead>
                    <TableHead className="text-right">Excess</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-16" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageRows.map((s) => {
                    const { fixed, received, pending, currency: cur } = listStudentFees(s)
                    const status = derivePaymentStatusFromFees(fixed, received, pending)
                    const pendingDue = pending > 0 ? pending : 0
                    const excessAmt = pending < 0 ? Math.abs(pending) : 0
                    return (
                      <TableRow key={s.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Avatar className="h-8 w-8">
                              <AvatarFallback className="text-xs">{getInitials(s.name)}</AvatarFallback>
                            </Avatar>
                            <div>
                              <div className="font-medium text-sm">{s.name}</div>
                              <div className="text-[11px] font-mono text-muted-foreground">{s.sdmId}</div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm">{s.session || '—'}</TableCell>
                        <TableCell className="text-sm">{getStudentYearLabel(s)}</TableCell>
                        <TableCell className="text-sm text-right font-medium">
                          {formatStudentAmount(fixed, cur)}
                        </TableCell>
                        <TableCell className="text-sm text-right font-medium text-emerald-700">
                          {formatStudentAmount(received, cur)}
                        </TableCell>
                        <TableCell className="text-sm text-right font-medium text-amber-700">
                          {pendingDue > 0 ? formatStudentAmount(pendingDue, cur) : '—'}
                        </TableCell>
                        <TableCell className="text-sm text-right font-medium text-blue-600">
                          {excessAmt > 0 ? formatStudentAmount(excessAmt, cur) : '—'}
                        </TableCell>
                        <TableCell><StatusBadge status={status} /></TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" asChild title="View details">
                            <Link to={`/university/students/${studentRouteId(s)}`}>
                              <Eye className="h-4 w-4" />
                            </Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
              <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} totalItems={total} pageSize={PAGE_SIZE} />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
