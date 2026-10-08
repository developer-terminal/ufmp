import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Users, Wallet, Clock, Filter, RotateCcw, BookOpen, Globe, Receipt, UtensilsCrossed, ArrowUpCircle, CalendarDays,
} from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { StatCard, type StatCardField } from '@/components/common/StatCard'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useUniversities } from '@/context/UniversityContext'
import { useSessions } from '@/context/SessionContext'
import { useStudentStats } from '@/hooks/useStudentStats'
import { formatStudentAmount } from '@/utils/format'
import { dashboardFeeCardProps, activeStudentCount } from '@/utils/dashboardFees'
import { normalizeToReportingCurrency } from '@/utils/currencyConversion'
import { formatStudyYearLabel, getCurrentAdmissionSessionName, getNowInIst, uniqueAdmissionSessions } from '@/utils/academicYear'
import { SESSION_DURATION_YEARS, SESSIONS } from '@/constants'
import { cn } from '@/utils/cn'
import { useApp } from '@/context/AppContext'
import { isAuditRole, reportsHome } from '@/utils/portal'
import { filterUniversitiesForPartition, useUniversityPartition } from '@/hooks/useUniversityPartition'
import { ISOLATED_UNIVERSITY, studentsPathForPartition } from '@/utils/universityPartition'
import type { CurrencyTotals } from '@/types/studentList'

/** Display USD only across dashboards (INR is limited to Fee Update). */
function currencyFields(totals: CurrencyTotals, options?: { showZeroUsd?: boolean }): StatCardField[] {
  const amount = totals.USD || 0
  if (amount === 0 && !options?.showZeroUsd) {
    return [{ label: 'USD', value: formatStudentAmount(0, 'USD') }]
  }
  return [{ label: 'USD', value: formatStudentAmount(amount, 'USD') }]
}

/**
 * Received = sheet Received (absolute). Excess is |negative pending| — do not add it into Received.
 */
function paidAndExcessFields(paid: CurrencyTotals, excess: CurrencyTotals): StatCardField[] {
  const received = paid.USD || 0
  const excessAmount = excess.USD || 0
  const fields: StatCardField[] = [
    { label: 'Received', value: formatStudentAmount(received, 'USD') },
  ]
  if (excessAmount > 0) {
    fields.push({
      label: 'Excess extra',
      value: formatStudentAmount(excessAmount, 'USD'),
    })
  }
  return fields
}

function categoryUsdValue(totals: CurrencyTotals): string {
  return formatStudentAmount(totals.USD || 0, 'USD')
}

function MaybeLink({
  to,
  enabled,
  children,
}: {
  to: string
  enabled: boolean
  children: ReactNode
}) {
  if (!enabled) return <div>{children}</div>
  return <Link to={to} className="block transition-transform hover:-translate-y-0.5">{children}</Link>
}

const STUDY_YEARS = [1, 2, 3, 4, 5, 6]
type SectionFeeView = 'pending' | 'paid'

export default function SuperAdminDashboard() {
  const { role, currentUser } = useApp()
  const readOnly = isAuditRole(role)
  const reportsHref = reportsHome(role)
  const { isTsmu, listParams: partitionParams, partition, universityLabel } = useUniversityPartition()
  const studentsListHref = studentsPathForPartition(role, partition)
  const { universities: scopedUniversities, catalogUniversities } = useUniversities()
  const universities = filterUniversitiesForPartition(
    readOnly ? scopedUniversities : catalogUniversities,
    partition,
  )
  const { sessions } = useSessions()
  const defaultSession = useMemo(
    () => getCurrentAdmissionSessionName(getNowInIst(), SESSION_DURATION_YEARS),
    [],
  )
  const [university, setUniversity] = useState('all')
  const [selectedSession, setSelectedSession] = useState('all')
  const [year, setYear] = useState('all')
  const [sectionFeeView, setSectionFeeView] = useState<SectionFeeView>('pending')

  const effectiveUniversity = isTsmu
    ? (partitionParams.university || ISOLATED_UNIVERSITY.code)
    : university

  const { stats: globalStats } = useStudentStats({
    session: selectedSession,
    ...partitionParams,
    university: isTsmu ? effectiveUniversity : undefined,
  })
  const { stats: sectionStats } = useStudentStats({
    university: effectiveUniversity,
    session: selectedSession,
    year,
    excludeUniversity: isTsmu ? undefined : partitionParams.excludeUniversity,
  })

  const activeUniversities = useMemo(
    () => universities.filter((item) => item.status !== 'inactive'),
    [universities],
  )

  const totalCountries = useMemo(
    () => new Set(activeUniversities.map((item) => item.location).filter(Boolean)).size,
    [activeUniversities],
  )

  const universityOptions = Array.from(new Set([
    ...activeUniversities.map((item) => item.name),
    ...globalStats.universities,
  ].filter(Boolean))).sort((a, b) => a.localeCompare(b))

  const sessionOptions = uniqueAdmissionSessions(
    [defaultSession],
    sessions.map((item) => item.name),
    SESSIONS.map((item) => item.name),
    globalStats.sessions,
  )

  const filtersActive = (!isTsmu && university !== 'all') || selectedSession !== 'all' || year !== 'all'

  const studentsHref = (extra?: Record<string, string>) => {
    const params = new URLSearchParams()
    if (!isTsmu && university !== 'all') params.set('university', university)
    if (selectedSession !== 'all') params.set('session', selectedSession)
    if (year !== 'all') params.set('year', year)
    Object.entries(extra || {}).forEach(([key, value]) => params.set(key, value))
    const query = params.toString()
    return query ? `${studentsListHref}?${query}` : studentsListHref
  }

  const resetFilters = () => {
    setUniversity('all')
    setSelectedSession('all')
    setYear('all')
    setSectionFeeView('pending')
  }

  const totalFeeCard = dashboardFeeCardProps(globalStats.fixed, globalStats.feeBreakdown.fixed, 0, { tsmu: isTsmu })
  const receivedFeeCard = dashboardFeeCardProps(globalStats.paid, globalStats.feeBreakdown.paid, 0, { tsmu: isTsmu })
  const pendingFeeCard = dashboardFeeCardProps(globalStats.pending, globalStats.feeBreakdown.pending, 0, { tsmu: isTsmu })
  const excessUsd = normalizeToReportingCurrency(globalStats.excess, 'USD')
  const excessCount = globalStats.excessCount || 0
  const rusticatedCount = globalStats.rusticatedCount || 0
  const studentsCount = activeStudentCount(globalStats.totalStudents, rusticatedCount)

  const sectionPendingFields = currencyFields(sectionStats.pending, { showZeroUsd: true })
  const sectionPaidExcessFields = paidAndExcessFields(sectionStats.paid, sectionStats.excess)
  const sectionScopeActive = (!isTsmu && university !== 'all') || selectedSession !== 'all' || year !== 'all'
  const outsideSectionCount = Math.max(0, globalStats.totalStudents - sectionStats.totalStudents)
  const totalStudentSubtitle = [
    sectionScopeActive && outsideSectionCount > 0
      ? `${outsideSectionCount.toLocaleString()} outside this filter`
      : null,
    `${sectionStats.totalStudents.toLocaleString()} students`,
    `${sectionStats.pendingCount.toLocaleString()} pending`,
    `${sectionStats.paidCount.toLocaleString()} received (Received > 0)`,
    `${sectionStats.excessCount.toLocaleString()} excess`,
  ].filter(Boolean).join(' · ')

  const sectionCategoryBreakdown = sectionFeeView === 'paid'
    ? sectionStats.feeBreakdown.paid
    : sectionStats.feeBreakdown.pending

  const categoryCards = [
    {
      title: 'Tuition Fee Yearly',
      value: categoryUsdValue(sectionCategoryBreakdown.tuition),
      icon: BookOpen,
      variant: (sectionFeeView === 'paid' ? 'success' : 'danger') as 'success' | 'danger',
    },
    {
      title: 'Mess Fee',
      value: categoryUsdValue(sectionCategoryBreakdown.mess),
      icon: UtensilsCrossed,
      variant: (sectionFeeView === 'paid' ? 'success' : 'danger') as 'success' | 'danger',
    },
    {
      title: 'Admin',
      value: categoryUsdValue(sectionCategoryBreakdown.otac),
      icon: Receipt,
      variant: (sectionFeeView === 'paid' ? 'success' : 'danger') as 'success' | 'danger',
    },
  ]

  const filterLabel = [
    isTsmu ? ISOLATED_UNIVERSITY.name : (university === 'all' ? 'All universities' : university),
    selectedSession === 'all' ? 'All sessions' : selectedSession,
    year === 'all' ? 'All years' : formatStudyYearLabel(Number(year)),
  ].join(' · ')

  const sessionLabel = selectedSession === 'all' ? 'All sessions' : selectedSession
  const studentsSubtitle = selectedSession === 'all'
    ? (isTsmu
      ? ISOLATED_UNIVERSITY.name
      : readOnly
        ? `Assigned locations${currentUser?.managedLocations?.length ? ` (${currentUser.managedLocations.join(', ')})` : ''}`
        : universityLabel)
    : `Session ${selectedSession}`

  const topStudentsHref = selectedSession === 'all'
    ? studentsListHref
    : `${studentsListHref}?session=${encodeURIComponent(selectedSession)}`
  const topFilterHref = (filter: string) => {
    const params = new URLSearchParams()
    if (selectedSession !== 'all') params.set('session', selectedSession)
    params.set('filter', filter)
    return `${studentsListHref}?${params.toString()}`
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={isTsmu
        ? [{ label: 'Tver State Medical' }, { label: 'Dashboard' }]
        : [{ label: 'Management Dashboard' }]}
      />
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col sm:flex-row sm:items-start justify-between gap-4"
      >
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            {isTsmu ? 'Tver State Medical Dashboard' : 'Management Dashboard'}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {sessionLabel} · {studentsCount.toLocaleString()} students in view · {universityLabel}
          </p>
        </div>
        <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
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
      </motion.div>

      {/* Row 1 — Countries/Universities · Students · Total Due Fees */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          title="Countries & Universities"
          value={totalCountries.toLocaleString()}
          exactAmount={`${universityOptions.length.toLocaleString()} universities`}
          breakdown={[
            { label: 'Countries', value: totalCountries.toLocaleString() },
            { label: 'Universities', value: universityOptions.length.toLocaleString() },
          ]}
          icon={Globe}
          variant="primary"
        />
        <MaybeLink to={topStudentsHref} enabled>
          <StatCard
            title="Students"
            value={studentsCount.toLocaleString()}
            exactAmount={studentsSubtitle}
            breakdown={[
              { label: 'Active students', value: studentsCount.toLocaleString() },
              { label: 'Rusticated (excluded)', value: rusticatedCount.toLocaleString() },
            ]}
            icon={Users}
            variant="primary"
          />
        </MaybeLink>
        <Link to={reportsHref} className="block transition-transform hover:-translate-y-0.5">
          <StatCard
            title="Total Due Fees"
            value={totalFeeCard.value}
            exactAmount={`${totalFeeCard.exact} · ${(globalStats.billedCount || 0).toLocaleString()} student${globalStats.billedCount === 1 ? '' : 's'}`}
            breakdown={[
              { label: '6-Year / Package', value: formatStudentAmount(globalStats.programFeeUsd || 0, 'USD') },
              ...totalFeeCard.breakdown,
            ]}
            icon={BookOpen}
            variant="info"
          />
        </Link>
      </div>

      {/* Row 2 — Received · Pending · Excess */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MaybeLink to={topFilterHref('paid')} enabled>
          <StatCard
            title="Received Fees"
            value={receivedFeeCard.value}
            exactAmount={receivedFeeCard.exact}
            breakdown={receivedFeeCard.breakdown}
            icon={Wallet}
            variant="success"
          />
        </MaybeLink>
        <MaybeLink to={topFilterHref('pending')} enabled>
          <StatCard
            title="Pending Fees"
            value={pendingFeeCard.value}
            exactAmount={pendingFeeCard.exact}
            breakdown={pendingFeeCard.breakdown}
            icon={Clock}
            variant="danger"
          />
        </MaybeLink>
        <MaybeLink to={topFilterHref('excess')} enabled>
          <StatCard
            title="Excess Fees"
            value={formatStudentAmount(excessUsd, 'USD')}
            exactAmount={`${excessCount.toLocaleString()} student${excessCount === 1 ? '' : 's'}`}
            breakdown={[
              { label: 'Amount', value: formatStudentAmount(excessUsd, 'USD') },
              { label: 'Students', value: excessCount.toLocaleString() },
            ]}
            icon={ArrowUpCircle}
            variant="info"
          />
        </MaybeLink>
      </div>

      <Card>
        <CardHeader className="gap-4 border-b pb-4">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Filter className="h-4 w-4 text-primary" />
                Section-wise snapshot
              </CardTitle>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">
                {sectionStats.totalStudents.toLocaleString()}
                {sectionScopeActive ? ` / ${globalStats.totalStudents.toLocaleString()}` : ''} students
              </Badge>
              {filtersActive && (
                <Button variant="ghost" size="sm" className="h-8 gap-1.5" onClick={resetFilters}>
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </Button>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground uppercase tracking-wider">University name</Label>
              {isTsmu ? (
                <p className="h-10 flex items-center rounded-md border bg-muted/40 px-3 text-sm font-medium">
                  {ISOLATED_UNIVERSITY.name}
                </p>
              ) : (
                <Select value={university} onValueChange={setUniversity}>
                  <SelectTrigger><SelectValue placeholder="Select university" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All universities (excluding Tver)</SelectItem>
                    {universityOptions.map((name) => (
                      <SelectItem key={name} value={name}>{name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground uppercase tracking-wider">Year of student</Label>
              <Select value={year} onValueChange={setYear}>
                <SelectTrigger><SelectValue placeholder="Select year" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All years</SelectItem>
                  {STUDY_YEARS.map((value) => (
                    <SelectItem key={value} value={String(value)}>{formatStudyYearLabel(value)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">{filterLabel}</p>
        </CardHeader>

        <CardContent className="pt-6 space-y-4">
          {sectionStats.totalStudents === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              No students match this university, session, and year selection.
            </div>
          ) : (
            <>
              {/* Stack 1 — totals + pending/paid selector */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <MaybeLink to={studentsHref()} enabled>
                  <StatCard
                    title="Students"
                    value={sectionStats.totalStudents.toLocaleString()}
                    subtitle={totalStudentSubtitle}
                    icon={Users}
                    variant="primary"
                  />
                </MaybeLink>
                <button
                  type="button"
                  onClick={() => setSectionFeeView('pending')}
                  className={cn(
                    'block w-full text-left rounded-xl transition-all',
                    sectionFeeView === 'pending'
                      ? 'ring-2 ring-red-500 ring-offset-2 ring-offset-background'
                      : 'hover:-translate-y-0.5',
                  )}
                >
                  <StatCard
                    title="Pending Fee"
                    fields={sectionPendingFields}
                    subtitle={
                      sectionFeeView === 'pending'
                        ? `${sectionStats.pendingCount.toLocaleString()} students · showing breakdown below`
                        : `${sectionStats.pendingCount.toLocaleString()} students · click to view pending breakdown`
                    }
                    icon={Clock}
                    variant="danger"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setSectionFeeView('paid')}
                  className={cn(
                    'block w-full text-left rounded-xl transition-all',
                    sectionFeeView === 'paid'
                      ? 'ring-2 ring-emerald-500 ring-offset-2 ring-offset-background'
                      : 'hover:-translate-y-0.5',
                  )}
                >
                  <StatCard
                    title="Received Fee"
                    fields={sectionPaidExcessFields}
                    subtitle={
                      sectionFeeView === 'paid'
                        ? `${sectionStats.paidCount.toLocaleString()} students · showing breakdown below`
                        : `${sectionStats.paidCount.toLocaleString()} students · click to view received breakdown`
                    }
                    icon={Wallet}
                    variant="success"
                  />
                </button>
              </div>

              {/* Stack 2 — category breakdown for selected pending/paid */}
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  {sectionFeeView === 'paid' ? 'Received fee breakdown' : 'Pending fee breakdown'}
                </p>
                <Badge variant="secondary" className="text-[10px]">
                  {sectionFeeView === 'paid' ? 'Received Fee' : 'Pending Fee'}
                </Badge>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {categoryCards.map((card) => (
                  <StatCard
                    key={card.title}
                    title={card.title}
                    value={card.value}
                    subtitle={sectionFeeView === 'paid' ? 'Received (USD)' : 'Outstanding (USD)'}
                    icon={card.icon}
                    variant={card.variant}
                  />
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
