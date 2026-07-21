import { useState, useMemo, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { SearchInput } from '@/components/common/SearchInput'
import { Pagination } from '@/components/common/Pagination'
import { ExportButtons } from '@/components/common/ExportButtons'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { useStudents } from '@/context/StudentContext'
import { formatCurrency, getInitials, getYearLabel } from '@/utils/format'

const PAGE_SIZE = 30

export default function SuperAdminStudents() {
  const { students } = useStudents()
  const [search, setSearch] = useState('')
  const [yearFilter, setYearFilter] = useState('all')
  const [branchFilter, setBranchFilter] = useState('all')
  const [searchParams, setSearchParams] = useSearchParams()
  const [quickFilter, setQuickFilter] = useState<'pending' | 'excess' | 'paid' | null>(null)

  const filterUniversity = searchParams.get('university')
  const filterSession = searchParams.get('session')

  useEffect(() => {
    const filter = searchParams.get('filter')
    if (filter === 'pending') {
      setQuickFilter('pending')
    } else if (filter === 'excess') {
      setQuickFilter('excess')
    } else if (filter === 'paid') {
      setQuickFilter('paid')
    } else {
      setQuickFilter(null)
    }
  }, [searchParams])

  const [page, setPage] = useState(1)
  const [sortField, setSortField] = useState<'name' | 'pendingFee'>('name')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')

  const branches = useMemo(() => {
    const set = new Set<string>()
    students.forEach((s) => { if (s.branch) set.add(s.branch) })
    return Array.from(set).sort()
  }, [students])

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    let result = students.filter((s) => {
      const matchesSearch =
        s.name.toLowerCase().includes(q) ||
        s.sdmId.toLowerCase().includes(q) ||
        s.university.toLowerCase().includes(q) ||
        (s.counsellor && s.counsellor.toLowerCase().includes(q)) ||
        (s.branch && s.branch.toLowerCase().includes(q))

      const matchesYear = yearFilter === 'all' || s.course === yearFilter
      const matchesBranch = branchFilter === 'all' || s.branch === branchFilter
      const matchesQuick =
        !quickFilter ||
        (quickFilter === 'pending' && s.pendingFee > 0) ||
        (quickFilter === 'excess' && s.pendingFee < 0) ||
        (quickFilter === 'paid' && s.pendingFee <= 0 && s.totalFee > 0)

      const matchesUni = !filterUniversity || s.university === filterUniversity
      const matchesSes = !filterSession || s.session === filterSession

      return matchesSearch && matchesYear && matchesBranch && matchesQuick && matchesUni && matchesSes
    })
    result.sort((a, b) => {
      const cmp = sortField === 'name' ? a.name.localeCompare(b.name) : a.pendingFee - b.pendingFee
      return sortDir === 'asc' ? cmp : -cmp
    })
    return result
  }, [students, search, yearFilter, branchFilter, sortField, sortDir, quickFilter, filterUniversity, filterSession])

  const toggleSort = (field: typeof sortField) => {
    if (sortField === field) setSortDir((d) => d === 'asc' ? 'desc' : 'asc')
    else { setSortField(field); setSortDir('asc') }
  }

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const exportHeaders = [
    'S.No.', 'Session', 'Course (Year)', 'Branch', 'Counsellor', 'Contact', 'Student Name', 'Admission Type', 'SDM ID', 'Mode', 'Currency',
    'Total Package ($)', 'Paid Collection ($)', 'Paid Collection (INR)', 'Pending Dues ($)', 'Pending Dues (INR)',
    'Inst 1 Date', 'Inst 1 Rate', 'Inst 1 Amount ($)', 'Inst 1 Mode', 'Inst 1 Retain By',
    'Inst 2 Date', 'Inst 2 Rate', 'Inst 2 Amount ($)', 'Inst 2 Mode', 'Inst 2 Retain By',
    'Inst 3 Date', 'Inst 3 Rate', 'Inst 3 Amount ($)', 'Inst 3 Mode', 'Inst 3 Retain By',
    'Status', 'Remark'
  ]

  const formatExportRow = (s: typeof students[0], idx: number) => {
    const inst1 = s.paymentHistory?.[0] || {} as any
    const inst2 = s.paymentHistory?.[1] || {} as any
    const inst3 = s.paymentHistory?.[2] || {} as any
    return [
      idx + 1,
      s.session || '',
      s.course || '',
      s.branch || s.branchName || '',
      s.counsellor || '',
      s.phone || '',
      s.name || '',
      s.admissionType || 'Fresh',
      s.sdmId || '',
      s.packageType || 'Per Year',
      s.currency || 'USD',
      s.totalFee || 0,
      s.paidFee || 0,
      Math.round((s.paidFee || 0) * 85.5 * 100) / 100,
      s.pendingFee || 0,
      Math.round((s.pendingFee || 0) * 85.5 * 100) / 100,
      inst1.date || '', inst1.exchangeRate || '', inst1.amount || '', inst1.mode || '', inst1.retainBy || '',
      inst2.date || '', inst2.exchangeRate || '', inst2.amount || '', inst2.mode || '', inst2.retainBy || '',
      inst3.date || '', inst3.exchangeRate || '', inst3.amount || '', inst3.mode || '', inst3.retainBy || '',
      s.status || 'Studying',
      s.remark || ''
    ]
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Breadcrumb items={[{ label: 'All Students' }]} />
          <h1 className="text-2xl font-bold mt-2">All Students</h1>
          <p className="text-muted-foreground">{filtered.length.toLocaleString()} real student records</p>
        </div>
        <ExportButtons
          data={filtered}
          allData={students}
          filename="all-mari-state-student-records"
          headers={exportHeaders}
          transformRow={(s, i) => formatExportRow(s, i)}
        />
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
            <option value="2nd Year">2nd Year</option>
            <option value="3rd Year">3rd Year</option>
            <option value="4th Year">4th Year</option>
            <option value="5th Year">5th Year</option>
            <option value="6th Year">6th Year</option>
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
                  <TableHead className="cursor-pointer" onClick={() => toggleSort('name')}>Student {sortField === 'name' && (sortDir === 'asc' ? '↑' : '↓')}</TableHead>
                  <TableHead>SDM ID</TableHead>
                  <TableHead>University</TableHead>
                  <TableHead>Session</TableHead>
                  <TableHead>Year</TableHead>
                  <TableHead className="text-right">Total Fee</TableHead>
                  <TableHead className="text-right cursor-pointer" onClick={() => toggleSort('pendingFee')}>Pending {sortField === 'pendingFee' && (sortDir === 'asc' ? '↑' : '↓')}</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Active</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginated.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar className="h-8 w-8"><AvatarFallback className="text-xs bg-primary/10 text-primary">{getInitials(s.name)}</AvatarFallback></Avatar>
                        <span className="font-medium whitespace-nowrap">{s.name}</span>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-sm">{s.sdmId}</TableCell>
                    <TableCell className="text-sm max-w-[140px] truncate">{s.university.split(' ').slice(-2).join(' ')}</TableCell>
                    <TableCell>{s.session}</TableCell>
                    <TableCell>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 whitespace-nowrap">
                        {getYearLabel(s.session)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">{formatCurrency(s.totalFee)}</TableCell>
                    <TableCell className="text-right font-medium">{formatCurrency(s.pendingFee)}</TableCell>
                    <TableCell><StatusBadge status={s.paymentStatus} /></TableCell>
                    <TableCell><Badge variant={s.status === 'active' ? 'success' : 'secondary'}>{s.status}</Badge></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} totalItems={filtered.length} pageSize={PAGE_SIZE} />
    </div>
  )
}
