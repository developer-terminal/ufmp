import { useMemo, useState, Fragment } from 'react'
import { Link } from 'react-router-dom'
import { Users, Clock, Wallet, Building2, Eye, CalendarDays } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { StatCard } from '@/components/common/StatCard'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useApp } from '@/context/AppContext'
import { useSessions } from '@/context/SessionContext'
import { useStudentList } from '@/hooks/useStudentList'
import { useStudentStats } from '@/hooks/useStudentStats'
import { formatStudentAmount, getStudentYearLabel } from '@/utils/format'
import { activeStudentCount, rusticatedStudentCaption, dashboardFeeCardProps } from '@/utils/dashboardFees'
import { normalizeToReportingCurrency } from '@/utils/currencyConversion'
import { studentRouteId } from '@/utils/studentId'
import { listStudentFees } from '@/utils/studentFees'
import { FeeSplitDetail, StudentNameFeeToggle } from '@/components/common/FeeSplitHint'
import { SESSIONS } from '@/constants'
import { uniqueAdmissionSessions } from '@/utils/academicYear'
import type { CurrencyTotals } from '@/types/studentList'

function formatMultiCurrency(totals: CurrencyTotals): string {
  const parts: string[] = []
  if (totals.USD) parts.push(`${formatStudentAmount(totals.USD, 'USD')} USD`)
  if (totals.INR) parts.push(`${formatStudentAmount(totals.INR, 'INR')} INR`)
  if (totals.RUB) parts.push(`${formatStudentAmount(totals.RUB, 'RUB')} RUB`)
  return parts.length > 0 ? parts.join(' · ') : `${formatStudentAmount(0, 'USD')} USD`
}

export default function UniversityDashboard() {
  const { currentUser } = useApp()
  const { sessions } = useSessions()
  const [selectedSession, setSelectedSession] = useState('all')
  const [expandedFeeId, setExpandedFeeId] = useState<string | null>(null)
  const listParams = {
    session: selectedSession,
  }
  const { stats, loading: statsLoading } = useStudentStats(listParams)
  const { items: recent, loading: listLoading } = useStudentList({ page: 1, limit: 8, ...listParams })
  const loading = statsLoading || listLoading

  const sessionOptions = useMemo(() => {
    return uniqueAdmissionSessions(
      sessions.map((item) => item.name),
      SESSIONS.map((item) => item.name),
      stats.sessions,
    )
  }, [sessions, stats.sessions])

  const studentsHref = selectedSession === 'all'
    ? '/university/students'
    : `/university/students?session=${encodeURIComponent(selectedSession)}`

  const sessionLabel = selectedSession === 'all' ? 'All sessions' : selectedSession

  const uniName = currentUser?.universityName || 'Your University'
  const uniCode = currentUser?.universityCode
  const rusticatedCount = stats.rusticatedCount || 0
  const studentsCount = activeStudentCount(stats.totalStudents, rusticatedCount)

  const pendingOtherUsd = Math.max(
    0,
    normalizeToReportingCurrency(stats.pending, 'USD')
      - normalizeToReportingCurrency(stats.feeBreakdown.pending.tuition, 'USD')
      - normalizeToReportingCurrency(stats.feeBreakdown.pending.mess, 'USD')
      - normalizeToReportingCurrency(stats.feeBreakdown.pending.otac, 'USD'),
  )
  const fixedCard = dashboardFeeCardProps(stats.fixed, stats.feeBreakdown.fixed)
  const collectedCard = dashboardFeeCardProps(stats.paid, stats.feeBreakdown.paid)
  const pendingCard = dashboardFeeCardProps(stats.pending, stats.feeBreakdown.pending, pendingOtherUsd)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <Breadcrumb items={[{ label: 'University Portal' }]} />
          <h1 className="text-2xl font-bold mt-1">Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Read-only view for{' '}
            <span className="font-semibold text-foreground">{uniName}</span>
            {uniCode ? (
              <Badge variant="outline" className="ml-2 font-mono text-[10px]">{uniCode}</Badge>
            ) : null}
            <span className="block mt-1">{sessionLabel}</span>
          </p>
        </div>
        <div className="flex flex-col sm:items-end gap-2 shrink-0">
          <Badge variant="secondary" className="w-fit">View only — no edits</Badge>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5" />
              Admission Session
            </Label>
            <Select value={selectedSession} onValueChange={setSelectedSession}>
              <SelectTrigger className="w-full sm:w-[220px] h-9 font-medium">
                <SelectValue placeholder="Select session" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All sessions</SelectItem>
                {sessionOptions.map((name) => (
                  <SelectItem key={name} value={name}>{name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Students"
          value={String(studentsCount)}
          caption={rusticatedStudentCaption(rusticatedCount)}
          icon={Users}
        />
        <StatCard title="Pending Students" value={String(stats.pendingCount)} icon={Clock} variant="danger" />
        <StatCard
          title="Received"
          value={collectedCard.exact}
          breakdown={collectedCard.breakdown}
          icon={Wallet}
          variant="success"
        />
        <StatCard
          title="Total Due Fees"
          value={fixedCard.exact}
          breakdown={fixedCard.breakdown}
          icon={Building2}
          variant="info"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          title="Pending Amount"
          value={pendingCard.exact}
          breakdown={pendingCard.breakdown}
          icon={Clock}
          variant="danger"
        />
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Received students (Received &gt; 0)</CardDescription>
            <CardTitle className="text-xl text-emerald-700">{stats.paidCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Excess (negative pending)</CardDescription>
            <CardTitle className="text-xl text-blue-700 leading-snug">
              {formatMultiCurrency(stats.excess)}
              <span className="block text-sm font-medium text-muted-foreground mt-1">
                {stats.excessCount} student{stats.excessCount === 1 ? '' : 's'}
              </span>
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Recent students</CardTitle>
            <CardDescription>
              {sessionLabel} — excess is the absolute value of a negative pending fee
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link to={studentsHref}>View all</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground py-8 text-center">Loading…</p>
          ) : recent.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">
              {selectedSession === 'all'
                ? 'No students linked to this university yet.'
                : `No students in session ${selectedSession}.`}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>
                    Student
                    <div className="text-[10px] font-normal text-muted-foreground">Click name for T/M/O</div>
                  </TableHead>
                  <TableHead>Session</TableHead>
                  <TableHead>Year</TableHead>
                  <TableHead className="text-right">Due</TableHead>
                  <TableHead className="text-right">Pending</TableHead>
                  <TableHead className="text-right">Received</TableHead>
                  <TableHead className="text-right">Excess</TableHead>
                  <TableHead className="w-16" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {recent.map((s) => {
                  const { fixed, received, pending, excess, currency: cur } = listStudentFees(s)
                  const pendingDue = pending > 0 ? pending : 0
                  const expanded = expandedFeeId === s.id
                  return (
                    <Fragment key={s.id}>
                    <TableRow>
                      <TableCell>
                        <StudentNameFeeToggle
                          name={s.name}
                          expanded={expanded}
                          onToggle={() => setExpandedFeeId(expanded ? null : s.id)}
                          className="text-sm"
                        />
                        <div className="text-xs font-mono text-muted-foreground">{s.sdmId}</div>
                      </TableCell>
                      <TableCell className="text-sm whitespace-nowrap">{s.session || '—'}</TableCell>
                      <TableCell className="text-sm">{getStudentYearLabel(s)}</TableCell>
                      <TableCell className="text-sm text-right">{formatStudentAmount(fixed, cur)}</TableCell>
                      <TableCell className="text-sm text-right text-amber-700">
                        {pendingDue > 0 ? formatStudentAmount(pendingDue, cur) : '—'}
                      </TableCell>
                      <TableCell className="text-sm text-right text-emerald-700">{formatStudentAmount(received, cur)}</TableCell>
                      <TableCell className="text-sm text-right text-blue-600">
                        {excess > 0 ? formatStudentAmount(excess, cur) : '—'}
                      </TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon" asChild>
                          <Link to={`/university/students/${studentRouteId(s)}`}><Eye className="h-4 w-4" /></Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                    {expanded && (
                      <TableRow className="bg-muted/30 hover:bg-muted/30">
                        <TableCell colSpan={8} className="py-2 pl-4">
                          <FeeSplitDetail student={s} native />
                        </TableCell>
                      </TableRow>
                    )}
                    </Fragment>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
