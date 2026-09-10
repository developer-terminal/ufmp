import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Users, Wallet, Clock, BookOpen, Globe, RotateCcw, AlertOctagon, CalendarDays, Database } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { StatCard } from '@/components/common/StatCard'
import { SplitStatCard } from '@/components/common/SplitStatCard'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { useUniversities } from '@/context/UniversityContext'
import { useSessions } from '@/context/SessionContext'
import { useStudentStats } from '@/hooks/useStudentStats'
import { formatCurrency } from '@/utils/format'
import { dashboardFeeCardProps, activeStudentCount, rusticatedStudentCaption } from '@/utils/dashboardFees'
import { normalizeToReportingCurrency } from '@/utils/currencyConversion'
import { FEE_COLOR } from '@/utils/feeColors'
import { formatStudyYearLabel, getCurrentAdmissionSessionName, getNowInIst } from '@/utils/academicYear'
import { SESSION_DURATION_YEARS, SESSIONS } from '@/constants'
import { cn } from '@/utils/cn'

const STUDY_YEARS = [1, 2, 3, 4, 5, 6]

function FeeAmountWithCount({
  amount,
  count,
  amountClassName,
  href,
}: {
  amount: number
  count: number
  amountClassName: string
  href?: string
}) {
  const body = (
    <div className="text-center">
      <div className={cn('text-sm font-semibold whitespace-nowrap', amountClassName)}>
        {formatCurrency(amount)}
      </div>
      <div className="text-[11px] italic text-muted-foreground whitespace-nowrap mt-0.5">
        ({count.toLocaleString()} student{count === 1 ? '' : 's'})
      </div>
    </div>
  )
  if (!href) return body
  return (
    <Link to={href} className="block hover:opacity-80 transition-opacity">
      {body}
    </Link>
  )
}

export default function AdminDashboard() {
  const { catalogUniversities } = useUniversities()
  const { sessions } = useSessions()

  const defaultSession = useMemo(
    () => getCurrentAdmissionSessionName(getNowInIst(), SESSION_DURATION_YEARS),
    [],
  )

  const [selectedCountry, setSelectedCountry] = useState('all')
  const [selectedSession, setSelectedSession] = useState('all')
  const [overviewYear, setOverviewYear] = useState('all')
  const [visibleCount, setVisibleCount] = useState(10)

  const { stats, loading: statsLoading } = useStudentStats({
    session: selectedSession,
    year: overviewYear,
  })

  const activeCatalogUniversities = useMemo(
    () =>
      catalogUniversities
        .filter((item) => item.status !== 'inactive')
        .sort((a, b) => a.name.trim().localeCompare(b.name.trim(), 'en', { sensitivity: 'base', numeric: true })),
    [catalogUniversities],
  )

  const totalCountries = useMemo(
    () => new Set(activeCatalogUniversities.map((item) => item.location).filter(Boolean)).size,
    [activeCatalogUniversities],
  )

  const universityCount = activeCatalogUniversities.length

  const sessionOptions = useMemo(() => {
    return Array.from(new Set([
      defaultSession,
      ...sessions.map((item) => item.name),
      ...SESSIONS.map((item) => item.name),
      ...stats.sessions,
    ].filter(Boolean))).sort((a, b) => b.localeCompare(a))
  }, [defaultSession, sessions, stats.sessions])

  const pendingOtherUsd = Math.max(
    0,
    (stats.normalizedUsd?.pendingOutstanding ?? normalizeToReportingCurrency(stats.pending, 'USD'))
      - normalizeToReportingCurrency(stats.feeBreakdown.pending.tuition, 'USD')
      - normalizeToReportingCurrency(stats.feeBreakdown.pending.hostel, 'USD')
      - normalizeToReportingCurrency(stats.feeBreakdown.pending.mess, 'USD'),
  )

  const totalFeeCard = dashboardFeeCardProps(stats.fixed, stats.feeBreakdown.fixed)
  const receivedFeeCard = dashboardFeeCardProps(stats.paid, stats.feeBreakdown.paid)
  const pendingFeeCard = dashboardFeeCardProps(
    stats.pending,
    stats.feeBreakdown.pending,
    pendingOtherUsd,
  )
  const usd = stats.normalizedUsd
  const rusticatedCount = stats.rusticatedCount || 0
  const studentsCount = activeStudentCount(stats.totalStudents, rusticatedCount)

  const overviewFiltersActive =
    selectedCountry !== 'all' || selectedSession !== 'all' || overviewYear !== 'all'

  const resetOverviewFilters = () => {
    setSelectedCountry('all')
    setSelectedSession('all')
    setOverviewYear('all')
    setVisibleCount(10)
  }

  const sessionLabel = selectedSession === 'all' ? 'All sessions' : selectedSession

  const studentsSubtitle = selectedSession === 'all'
    ? 'Across all universities & sessions'
    : `Session ${selectedSession}`

  const universitySummary = useMemo(() => {
    const statsByUniversity = new Map(
      stats.byUniversity.map((row) => [row.university.toLowerCase(), row]),
    )

    return activeCatalogUniversities
      .map((uni) => {
        const row =
          statsByUniversity.get(uni.name.toLowerCase()) ||
          statsByUniversity.get(uni.code.toLowerCase())
        return {
          university: uni.name,
          totalCount: row?.totalStudents || 0,
          pendingCount: row?.pendingCount || 0,
          overdueCount: row?.overdueCount || 0,
          pendingAmount: row?.pendingAmount || 0,
          paidCount: row?.paidCount || 0,
          excessCount: row?.excessCount || 0,
          collectedAmount: row?.collectedAmount || 0,
          excessAmount: row?.excessAmount || 0,
          overdueAmount: row?.overdueAmount || 0,
          fixedAmount: row?.fixedAmount || 0,
          country: uni.location,
        }
      })
      .filter((row) => selectedCountry === 'all' || row.country === selectedCountry)
      .sort((a, b) =>
        a.university.trim().localeCompare(b.university.trim(), 'en', { sensitivity: 'base', numeric: true }),
      )
  }, [activeCatalogUniversities, stats.byUniversity, selectedCountry])

  const studentsHref = (row: { university: string }, extra?: Record<string, string>) => {
    const params = new URLSearchParams()
    params.set('university', row.university)
    if (selectedSession !== 'all') params.set('session', selectedSession)
    if (overviewYear !== 'all') params.set('year', overviewYear)
    Object.entries(extra || {}).forEach(([key, value]) => params.set(key, value))
    return `/admin/students?${params.toString()}`
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Dashboard' }]} />
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col sm:flex-row sm:items-start justify-between gap-4"
      >
        <div>
          <h1 className="text-2xl font-bold">Admin Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {sessionLabel} · {studentsCount.toLocaleString()} students in view
          </p>
          <Button asChild variant="outline" size="sm" className="mt-3">
            <Link to="/admin/master-data">
              <Database className="h-4 w-4 mr-2" />
              Master Data Import
            </Link>
          </Button>
        </div>
        <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
          <Label className="text-xs text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
            <CalendarDays className="h-3.5 w-3.5" />
            Admission Session
          </Label>
          <Select
            value={selectedSession}
            onValueChange={(v) => { setSelectedSession(v); setVisibleCount(10) }}
          >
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
      </motion.div>

      {/* Row 1 — Countries/Universities · Students · Total Due Fees */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <SplitStatCard
          leftLabel="Countries"
          leftValue={totalCountries.toLocaleString()}
          rightLabel="Universities"
          rightValue={universityCount.toLocaleString()}
          icon={Globe}
        />
        <Link to="/admin/students" className="block transition-transform hover:-translate-y-0.5">
          <StatCard
            title="Students"
            value={studentsCount.toLocaleString()}
            subtitle={studentsSubtitle}
            caption={rusticatedStudentCaption(rusticatedCount)}
            icon={Users}
            variant="primary"
          />
        </Link>
        <Link to="/admin/reports" className="block transition-transform hover:-translate-y-0.5">
          <SplitStatCard
            title="Total Due Fees"
            leftLabel="Current Year Due"
            leftValue={totalFeeCard.value}
            rightLabel="6-Year / Package"
            rightValue={formatCurrency(stats.programFeeUsd || 0)}
            icon={BookOpen}
            variant="info"
            compactValues
            breakdown={totalFeeCard.breakdown}
          />
        </Link>
      </div>

      {/* Row 2 — Received · Pending · Overdue */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Link to="/admin/students?filter=paid" className="block transition-transform hover:-translate-y-0.5">
          <StatCard
            title="Received Fees"
            value={receivedFeeCard.value}
            breakdown={receivedFeeCard.breakdown}
            icon={Wallet}
            variant="success"
          />
        </Link>
        <Link to="/admin/students?filter=pending" className="block transition-transform hover:-translate-y-0.5">
          <StatCard
            title="Pending Fees"
            value={pendingFeeCard.value}
            breakdown={pendingFeeCard.breakdown}
            icon={Clock}
            variant="danger"
          />
        </Link>
        <Link to="/admin/students?filter=overdue" className="block transition-transform hover:-translate-y-0.5">
          <StatCard
            title="Overdue"
            value={formatCurrency(usd?.overdue ?? normalizeToReportingCurrency(stats.overdue, 'USD'))}
            subtitle={`${stats.overdueCount.toLocaleString()} student${stats.overdueCount === 1 ? '' : 's'} · pending + this year's fee for year-wise`}
            icon={AlertOctagon}
            variant="warning"
          />
        </Link>
      </div>

      {/* University Wise Overview */}
      <Card className="border border-slate-100 dark:border-slate-800/80 shadow-sm">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b">
          <div>
            <CardTitle className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Globe className="h-5 w-5 text-indigo-500" />
              University Report (Year-Wise)
            </CardTitle>
              <CardDescription className="text-xs text-muted-foreground mt-1">
                One row per university. Amount with student count below. Stack: Total → Pending → Paid → Overdue → Excess. Session / Year filters narrow totals; click a fee cell to open matching students.
              </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={selectedCountry}
              onValueChange={(v) => { setSelectedCountry(v); setVisibleCount(10) }}
            >
              <SelectTrigger className="w-40 h-9 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All countries</SelectItem>
                <SelectItem value="Russia">Russia</SelectItem>
                <SelectItem value="Guyana">Guyana</SelectItem>
              </SelectContent>
            </Select>
            {overviewFiltersActive && (
              <Button variant="ghost" size="sm" className="h-8 gap-1.5" onClick={resetOverviewFilters}>
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/50 dark:bg-slate-900/30">
                  <TableHead className="font-semibold text-slate-700 dark:text-slate-300">University Name</TableHead>
                  <TableHead className="font-semibold text-slate-700 dark:text-slate-300">Session</TableHead>
                  <TableHead className="font-semibold text-slate-700 dark:text-slate-300 text-center">Year of Study</TableHead>
                  <TableHead className={cn('font-semibold text-center min-w-[7.5rem]', FEE_COLOR.total)}>Total</TableHead>
                  <TableHead className={cn('font-semibold text-center min-w-[7.5rem]', FEE_COLOR.pending)}>Pending</TableHead>
                  <TableHead className={cn('font-semibold text-center min-w-[7.5rem]', FEE_COLOR.received)}>Paid</TableHead>
                  <TableHead className={cn('font-semibold text-center min-w-[7.5rem]', FEE_COLOR.overdue)}>Overdue</TableHead>
                  <TableHead className="font-semibold text-sky-700 dark:text-sky-400 text-center min-w-[7.5rem]">Excess</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {statsLoading ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-8 text-muted-foreground text-sm">
                      Loading overview…
                    </TableCell>
                  </TableRow>
                ) : universitySummary.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-8 text-muted-foreground text-sm">
                      No records found for the selected filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  universitySummary.slice(0, visibleCount).map((row) => (
                    <TableRow key={row.university} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/10">
                      <TableCell className="font-semibold text-slate-800 dark:text-slate-200">{row.university}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          {sessionLabel}
                        </span>
                      </TableCell>
                      <TableCell className="text-center">
                        <Select
                          value={overviewYear}
                          onValueChange={(v) => { setOverviewYear(v); setVisibleCount(10) }}
                        >
                          <SelectTrigger
                            className={cn(
                              'h-auto w-auto min-w-0 mx-auto border-0 px-2.5 py-1 text-[11px] font-bold shadow-none',
                              'rounded-full bg-indigo-100 text-indigo-700 hover:bg-indigo-200',
                              'dark:bg-indigo-950/40 dark:text-indigo-300 dark:hover:bg-indigo-950/60',
                              'focus:ring-0 focus:ring-offset-0 [&>svg]:h-3 [&>svg]:w-3 [&>svg]:opacity-70',
                            )}
                          >
                            <SelectValue>
                              {overviewYear === 'all' ? 'All years' : formatStudyYearLabel(Number(overviewYear))}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All years</SelectItem>
                            {STUDY_YEARS.map((value) => (
                              <SelectItem key={value} value={String(value)}>{formatStudyYearLabel(value)}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="align-middle">
                        <FeeAmountWithCount
                          amount={row.fixedAmount}
                          count={row.totalCount}
                          amountClassName={FEE_COLOR.total}
                          href={studentsHref(row)}
                        />
                      </TableCell>
                      <TableCell className="align-middle">
                        <FeeAmountWithCount
                          amount={row.pendingAmount}
                          count={row.pendingCount}
                          amountClassName={FEE_COLOR.pending}
                          href={studentsHref(row, { filter: 'pending' })}
                        />
                      </TableCell>
                      <TableCell className="align-middle">
                        <FeeAmountWithCount
                          amount={row.collectedAmount}
                          count={row.paidCount}
                          amountClassName={FEE_COLOR.received}
                          href={studentsHref(row, { filter: 'paid' })}
                        />
                      </TableCell>
                      <TableCell className="align-middle">
                        <FeeAmountWithCount
                          amount={row.overdueAmount}
                          count={row.overdueCount}
                          amountClassName={FEE_COLOR.overdue}
                          href={studentsHref(row, { filter: 'overdue' })}
                        />
                      </TableCell>
                      <TableCell className="align-middle">
                        <FeeAmountWithCount
                          amount={row.excessAmount}
                          count={row.excessCount}
                          amountClassName="text-sky-700 dark:text-sky-400"
                          href={studentsHref(row, { filter: 'excess' })}
                        />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          {universitySummary.length > visibleCount && (
            <div className="p-3 border-t text-center">
              <button
                onClick={() => setVisibleCount((prev) => prev + 10)}
                className="text-xs font-bold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 hover:underline cursor-pointer"
              >
                View More Universities
              </button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
