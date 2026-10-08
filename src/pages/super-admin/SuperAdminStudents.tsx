import { Fragment, useState, useMemo, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { SearchInput } from '@/components/common/SearchInput'
import { Pagination } from '@/components/common/Pagination'
import { StudentExportButton } from '@/components/common/StudentExportButton'
import { StudentImportButtons } from '@/components/admin/StudentImportButtons'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { useStudentList } from '@/hooks/useStudentList'
import { useStudentStats } from '@/hooks/useStudentStats'
import { getInitials, getStudentYearLabel } from '@/utils/format'
import { formatStudentAmountUsd } from '@/utils/currencyConversion'
import { FEE_COLOR } from '@/utils/feeColors'
import { listStudentFees } from '@/utils/studentFees'
import { FeeSplitDetail, StudentNameFeeToggle } from '@/components/common/FeeSplitHint'
import { cn } from '@/utils/cn'
import { useApp } from '@/context/AppContext'
import { isAuditRole } from '@/utils/portal'
import { useUniversityPartition } from '@/hooks/useUniversityPartition'
import { ISOLATED_UNIVERSITY } from '@/utils/universityPartition'

const PAGE_SIZE = 30

export default function SuperAdminStudents() {
  const { role } = useApp()
  const readOnly = isAuditRole(role)
  const { isTsmu, listParams: partitionParams } = useUniversityPartition()
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [yearFilter, setYearFilter] = useState('all')
  const [branchFilter, setBranchFilter] = useState('all')
  const [searchParams, setSearchParams] = useSearchParams()
  const [quickFilter, setQuickFilter] = useState<'pending' | 'excess' | 'paid' | null>(null)

  const filterUniversity = searchParams.get('university')
  const filterSession = searchParams.get('session')
  const filterYear = searchParams.get('year')

  useEffect(() => {
    const filter = searchParams.get('filter')
    if (filter === 'pending') {
      setQuickFilter('pending')
    } else if (filter === 'excess') {
      setQuickFilter('excess')
    } else if (filter === 'paid') {
      setQuickFilter('paid')
    } else if (filter === 'overdue') {
      setQuickFilter('pending')
    } else {
      setQuickFilter(null)
    }
    if (filterYear) setYearFilter(filterYear)
  }, [searchParams, filterYear])

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 300)
    return () => window.clearTimeout(timer)
  }, [search])

  const [page, setPage] = useState(1)
  const [expandedFeeId, setExpandedFeeId] = useState<string | null>(null)
  const [sortField, setSortField] = useState<'name' | 'pendingFee'>('name')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')

  const listParams = {
    page,
    limit: PAGE_SIZE,
    q: debouncedSearch,
    university: isTsmu
      ? (partitionParams.university || ISOLATED_UNIVERSITY.code)
      : (filterUniversity || 'all'),
    excludeUniversity: isTsmu ? undefined : partitionParams.excludeUniversity,
    session: filterSession || 'all',
    year: yearFilter,
    branch: branchFilter,
    filter: quickFilter || undefined,
  }

  const { items, total, refresh } = useStudentList(listParams)
  const { stats } = useStudentStats(listParams)

  const branches = stats.branches

  const paginated = useMemo(() => {
    const result = [...items]
    result.sort((a, b) => {
      const cmp = sortField === 'name' ? a.name.localeCompare(b.name) : a.pendingFee - b.pendingFee
      return sortDir === 'asc' ? cmp : -cmp
    })
    return result
  }, [items, sortField, sortDir])

  const toggleSort = (field: typeof sortField) => {
    if (sortField === field) setSortDir((d) => d === 'asc' ? 'desc' : 'asc')
    else { setSortField(field); setSortDir('asc') }
  }

  const totalPages = Math.ceil(total / PAGE_SIZE) || 1

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Breadcrumb items={isTsmu
            ? [{ label: 'Tver State Medical' }, { label: 'Students' }]
            : [{ label: 'All Students' }]}
          />
          <h1 className="text-2xl font-bold mt-2">{isTsmu ? 'Tver Students' : 'All Students'}</h1>
          <p className="text-muted-foreground">
            {total.toLocaleString()} student records{readOnly ? ' · view only' : ''}
            {isTsmu ? ` · ${ISOLATED_UNIVERSITY.name}` : ' · excluding Tver'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!readOnly && <StudentImportButtons onImported={() => void refresh()} compact={false} />}
          <StudentExportButton
            params={{
              q: debouncedSearch,
              university: listParams.university,
              excludeUniversity: listParams.excludeUniversity,
              session: filterSession || 'all',
              year: yearFilter,
              branch: branchFilter,
              filter: quickFilter || undefined,
            }}
            filename={isTsmu ? 'tver-student-records.csv' : 'all-student-records.csv'}
          />
        </div>
      </div>
      <Card>
        <CardContent className="p-4 flex flex-wrap items-center gap-4">
          <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1) }} placeholder="Search name, SDM ID, branch, counsellor..." className="max-w-md" />

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                const isCur = quickFilter === 'pending'
                setSearchParams(isCur ? {} : { filter: 'pending' })
                setPage(1)
              }}
              className={[
                'inline-flex items-center gap-1.5 h-10 px-3.5 rounded-md border text-sm font-semibold transition-all duration-200 cursor-pointer shadow-sm',
                quickFilter === 'pending'
                  ? 'bg-amber-600 border-amber-600 text-white hover:bg-amber-700'
                  : 'bg-background border-slate-200 dark:border-slate-800 text-muted-foreground hover:bg-amber-50 hover:border-amber-200 hover:text-amber-600 dark:hover:bg-amber-950/20',
              ].join(' ')}
            >
              <span className={['h-2 w-2 rounded-full', quickFilter === 'pending' ? 'bg-white' : 'bg-amber-500'].join(' ')} />
              Pending Fee
            </button>

            <button
              onClick={() => {
                const isCur = quickFilter === 'excess'
                setSearchParams(isCur ? {} : { filter: 'excess' })
                setPage(1)
              }}
              className={[
                'inline-flex items-center gap-1.5 h-10 px-3.5 rounded-md border text-sm font-semibold transition-all duration-200 cursor-pointer shadow-sm',
                quickFilter === 'excess'
                  ? 'bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-700'
                  : 'bg-background border-slate-200 dark:border-slate-800 text-muted-foreground hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-600 dark:hover:bg-indigo-950/20',
              ].join(' ')}
            >
              <span className={['h-2 w-2 rounded-full', quickFilter === 'excess' ? 'bg-white' : 'bg-indigo-500'].join(' ')} />
              Excess Amount
            </button>
          </div>
          <select
            value={yearFilter}
            onChange={(e) => { setYearFilter(e.target.value); setPage(1) }}
            className="h-10 rounded-md border bg-background px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
          >
            <option value="all">All Years of Study</option>
            <option value="1">1st Year</option>
            <option value="2">2nd Year</option>
            <option value="3">3rd Year</option>
            <option value="4">4th Year</option>
            <option value="5">5th Year</option>
            <option value="6">6th Year</option>
          </select>

          {branches.length > 0 && (
            <select
              value={branchFilter}
              onChange={(e) => { setBranchFilter(e.target.value); setPage(1) }}
              className="h-10 rounded-md border bg-background px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="all">All Branches / Teams</option>
              {branches.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
          )}

          {(quickFilter || search || yearFilter !== 'all' || branchFilter !== 'all' || filterUniversity || filterSession) && (
            <button
              onClick={() => {
                setSearch('')
                setYearFilter('all')
                setBranchFilter('all')
                setSearchParams({})
                setPage(1)
              }}
              className="h-10 px-3 text-xs text-muted-foreground hover:text-rose-600 transition-colors font-medium underline underline-offset-4 cursor-pointer"
            >
              Clear all filters
            </button>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto max-h-[600px]">
            <Table>
              <TableHeader className="sticky top-0 bg-card z-10">
                <TableRow>
                  <TableHead className="cursor-pointer" onClick={() => toggleSort('name')}>
                    Student {sortField === 'name' && (sortDir === 'asc' ? '↑' : '↓')}
                    <div className="text-[10px] font-normal text-muted-foreground">Click name for T/M/O</div>
                  </TableHead>
                  <TableHead>SDM ID</TableHead>
                  <TableHead>University</TableHead>
                  <TableHead>Session</TableHead>
                  <TableHead>Year</TableHead>
                  <TableHead className={cn('text-right', FEE_COLOR.total)}>Total Due Fee</TableHead>
                  <TableHead className={cn('text-right cursor-pointer', FEE_COLOR.pending)} onClick={() => toggleSort('pendingFee')}>Pending {sortField === 'pendingFee' && (sortDir === 'asc' ? '↑' : '↓')}</TableHead>
                  <TableHead className={cn('text-right', FEE_COLOR.received)}>Received</TableHead>
                  <TableHead className={cn('text-right', FEE_COLOR.excess)}>Excess</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Active</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginated.map((s) => {
                  const fees = listStudentFees(s, { tsmu: isTsmu })
                  const { fixed, received, pendingUsd, pending, excess, formatAmount } = fees
                  const showFixed = isTsmu ? formatAmount(fixed) : formatStudentAmountUsd(fees.fixedUsd, 'USD')
                  const showPending = isTsmu
                    ? (pending > 0 ? formatAmount(pending) : '—')
                    : (pending > 0 ? formatStudentAmountUsd(pendingUsd, 'USD') : '—')
                  const showReceived = isTsmu ? formatAmount(received) : formatStudentAmountUsd(fees.receivedUsd, 'USD')
                  const showExcess = isTsmu
                    ? (excess > 0 ? formatAmount(excess) : '—')
                    : (fees.excessUsd > 0 ? formatStudentAmountUsd(fees.excessUsd, 'USD') : '—')
                  const expanded = expandedFeeId === s.id
                  return (
                  <Fragment key={s.id}>
                  <TableRow>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar className="h-8 w-8"><AvatarFallback className="text-xs bg-primary/10 text-primary">{getInitials(s.name)}</AvatarFallback></Avatar>
                        <StudentNameFeeToggle
                          name={s.name}
                          expanded={expanded}
                          onToggle={() => setExpandedFeeId(expanded ? null : s.id)}
                          className="whitespace-nowrap"
                        />
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-sm">{s.sdmId}</TableCell>
                    <TableCell className="text-sm max-w-[220px] truncate" title={s.university}>
                      {s.university}
                    </TableCell>
                    <TableCell>{s.session}</TableCell>
                    <TableCell>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 whitespace-nowrap">
                        {getStudentYearLabel(s)}
                      </span>
                    </TableCell>
                    <TableCell className={cn('text-right font-medium', FEE_COLOR.total)}>
                      {showFixed}
                    </TableCell>
                    <TableCell className={cn('text-right font-medium', FEE_COLOR.pending)}>
                      {showPending}
                    </TableCell>
                    <TableCell className={cn('text-right font-medium', FEE_COLOR.received)}>
                      {showReceived}
                    </TableCell>
                    <TableCell className={cn('text-right font-medium', FEE_COLOR.excess)}>
                      {showExcess}
                    </TableCell>
                    <TableCell><StatusBadge status={s.paymentStatus} /></TableCell>
                    <TableCell><Badge variant={s.status === 'active' ? 'success' : 'secondary'}>{s.status}</Badge></TableCell>
                  </TableRow>
                  {expanded && (
                    <TableRow className="bg-muted/30 hover:bg-muted/30">
                      <TableCell colSpan={11} className="py-2 pl-16">
                        <FeeSplitDetail student={s} />
                      </TableCell>
                    </TableRow>
                  )}
                  </Fragment>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} totalItems={total} pageSize={PAGE_SIZE} />
    </div>
  )
}
