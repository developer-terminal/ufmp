import { useState, useMemo, useRef, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { Eye, Pencil, Trash2, IndianRupee, Plus, Filter } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { SearchInput } from '@/components/common/SearchInput'
import { Pagination } from '@/components/common/Pagination'
import { ExportButtons } from '@/components/common/ExportButtons'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { deleteStudent } from '@/data/mockData'
import { getInitials } from '@/utils/format'
import { useApp } from '@/context/AppContext'
import { useStudents } from '@/context/StudentContext'
import { apiRequest } from '@/utils/api'
import { MoreHorizontal } from 'lucide-react'
import type { Student, YearFeeRecord } from '@/types'

const PAGE_SIZE = 30

// ─── Helpers ────────────────────────────────────────────────────────────────

function getYearFee(s: Student, academicYear: string): YearFeeRecord | undefined {
  return s.yearFees?.find(y => y.academicYear === academicYear)
}

function fmtNum(v: number | undefined | null): string | number {
  if (v === undefined || v === null) return ''
  return v
}

function statusColor(status: string) {
  if (status === 'Rusticated') return 'destructive' as const
  if (status === 'Studying') return 'default' as const
  return 'secondary' as const
}

/** Last installment exchange rate (₹ per $) */
function getRate(s: Student): number | null {
  const insts = (s.paymentHistory || []).filter((p: any) => p.rate && p.rate > 1)
  if (insts.length === 0) return null
  // Return the rate from the most recent (last) installment that has one
  return (insts[insts.length - 1] as any).rate
}

/** Total collected in INR across all installments */
function getTotalINR(s: Student): number {
  return (s.paymentHistory || []).reduce((sum, p: any) => {
    const amt = p.inrAmount ?? p.amount ?? 0
    return sum + (typeof amt === 'number' ? amt : 0)
  }, 0)
}

// ─── Export Builder ──────────────────────────────────────────────────────────

const EXPORT_HEADERS = [
  // Basic info
  'S.No.', 'Session', 'Year of Study', 'Branch', 'Counsellor', 'Contact',
  'Student Name', 'Admission Type', 'SDM ID', 'Mode', 'Currency',
  // 2022-23
  '22-23 Tuition Fixed', '22-23 Tuition Received', '22-23 Tuition Pending',
  '22-23 Hostel Fixed', '22-23 Hostel Received', '22-23 Hostel Pending',
  '22-23 Mess Fixed', '22-23 Mess Received', '22-23 Mess Pending',
  // 2023-24
  '23-24 Tuition Fixed', '23-24 Tuition Received', '23-24 Tuition Pending',
  '23-24 Combined Fixed', '23-24 Combined Received', '23-24 Combined Pending',
  // 2024-25
  '24-25 Tuition Fixed', '24-25 Tuition Received', '24-25 Tuition Pending',
  '24-25 Combined Fixed', '24-25 Combined Received', '24-25 Combined Pending',
  // 2025-26
  '25-26 Tuition Fixed', '25-26 Tuition Received', '25-26 Tuition Pending',
  '25-26 Combined Fixed', '25-26 Combined Received', '25-26 Combined Pending',
  // INR summary
  'Rate (₹/$)', 'Total Collected (INR)',
  // Installments 1–7
  'Inst 1 Date', 'Inst 1 Rate', 'Inst 1 Amount (INR)', 'Inst 1 USD', 'Inst 1 Mode', 'Inst 1 Retain By',
  'Inst 2 Date', 'Inst 2 Rate', 'Inst 2 Amount (INR)', 'Inst 2 USD', 'Inst 2 Mode', 'Inst 2 Retain By',
  'Inst 3 Date', 'Inst 3 Rate', 'Inst 3 Amount (INR)', 'Inst 3 USD', 'Inst 3 Mode', 'Inst 3 Retain By',
  'Inst 4 Date', 'Inst 4 Rate', 'Inst 4 Amount (INR)', 'Inst 4 USD', 'Inst 4 Mode', 'Inst 4 Retain By',
  'Inst 5 Date', 'Inst 5 Rate', 'Inst 5 Amount (INR)', 'Inst 5 USD', 'Inst 5 Mode', 'Inst 5 Retain By',
  'Inst 6 Date', 'Inst 6 Rate', 'Inst 6 Amount (INR)', 'Inst 6 USD', 'Inst 6 Mode', 'Inst 6 Retain By',
  'Inst 7 Date', 'Inst 7 Rate', 'Inst 7 Amount (INR)', 'Inst 7 USD', 'Inst 7 Mode', 'Inst 7 Retain By',
  // Misc
  'Paid in Univ (1st Sem)', 'Paid in Univ (2nd Sem)',
  'Status', 'Remark',
]

function buildExportRow(s: Student, idx: number): (string | number)[] {
  const y2223 = getYearFee(s, '2022-23')
  const y2324 = getYearFee(s, '2023-24')
  const y2425 = getYearFee(s, '2024-25')
  const y2526 = getYearFee(s, '2025-26')

  const insts = Array.from({ length: 7 }, (_, i) => {
    const inst = s.paymentHistory?.find((p: any) => p.installmentNo === i + 1)
    if (!inst) return ['', '', '', '', '', '']
    return [
      inst.date || '',
      (inst as any).rate || '',
      inst.inrAmount || inst.amount || '',
      (inst as any).amountUsd || '',
      inst.mode || '',
      (inst as any).retainBy || '',
    ]
  }).flat()

  const paidInUniv = s.paidInUniversity as any
  const piu1st = paidInUniv?.['1stSem'] ?? paidInUniv?.sem1 ?? ''
  const piu2nd = paidInUniv?.['2ndSem'] ?? paidInUniv?.sem2 ?? ''

  return [
    // Basic
    idx + 1,
    s.session || '',
    s.course || '',
    s.branch || s.branchName || '',
    s.counsellor || '',
    s.phone || s.contactNumber || '',
    s.name || '',
    s.admissionType || '',
    (s.sdmId || '').replace('rus-sdm-', ''),
    s.packageType || '',
    s.currency || 'USD',
    // 2022-23
    fmtNum(y2223?.tuitionFixed), fmtNum(y2223?.tuitionReceived), fmtNum(y2223?.tuitionPending),
    fmtNum(y2223?.hostelFixed), fmtNum(y2223?.hostelReceived), fmtNum(y2223?.hostelPending),
    fmtNum(y2223?.messFixed), fmtNum(y2223?.messReceived), fmtNum(y2223?.messPending),
    // 2023-24
    fmtNum(y2324?.tuitionFixed), fmtNum(y2324?.tuitionReceived), fmtNum(y2324?.tuitionPending),
    fmtNum(y2324?.combinedFixed), fmtNum(y2324?.combinedReceived), fmtNum(y2324?.combinedPending),
    // 2024-25
    fmtNum(y2425?.tuitionFixed), fmtNum(y2425?.tuitionReceived), fmtNum(y2425?.tuitionPending),
    fmtNum(y2425?.combinedFixed), fmtNum(y2425?.combinedReceived), fmtNum(y2425?.combinedPending),
    // 2025-26
    fmtNum(y2526?.tuitionFixed), fmtNum(y2526?.tuitionReceived), fmtNum(y2526?.tuitionPending),
    fmtNum(y2526?.combinedFixed), fmtNum(y2526?.combinedReceived), fmtNum(y2526?.combinedPending),
    // INR summary
    fmtNum(getRate(s)), fmtNum(getTotalINR(s)),
    // Installments
    ...insts,
    // Misc
    piu1st, piu2nd,
    s.status || '',
    s.remark || '',
  ]
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function AdminStudents() {
  const [search, setSearch] = useState('')
  const [yearFilter, setYearFilter] = useState('all')
  const [branchFilter, setBranchFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [quickFilter, setQuickFilter] = useState<'rusticated' | 'pending' | null>(null)
  const [page, setPage] = useState(1)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const { addToast, logActivity } = useApp()
  const { students, source, refreshStudents } = useStudents()

  const branches = useMemo(() => {
    const set = new Set<string>()
    students.forEach((s) => { if (s.branch) set.add(s.branch) })
    return Array.from(set).sort()
  }, [students])

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    return students.filter((s) => {
      const sdmDisplay = s.sdmId.replace('rus-sdm-', '')
      const matchesSearch =
        s.name.toLowerCase().includes(q) ||
        sdmDisplay.toLowerCase().includes(q) ||
        s.sdmId.toLowerCase().includes(q) ||
        (s.counsellor && s.counsellor.toLowerCase().includes(q)) ||
        (s.branch && s.branch.toLowerCase().includes(q))

      const matchesYear   = yearFilter   === 'all' || s.course   === yearFilter
      const matchesBranch = branchFilter === 'all' || s.branch   === branchFilter
      const matchesStatus = statusFilter === 'all' || s.status   === statusFilter
      const matchesQuick  =
        !quickFilter ||
        (quickFilter === 'rusticated' && s.status === 'Rusticated') ||
        (quickFilter === 'pending'    && s.pendingFee > 0)

      return matchesSearch && matchesYear && matchesBranch && matchesStatus && matchesQuick
    })
  }, [students, search, yearFilter, branchFilter, statusFilter, quickFilter])

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const handleDelete = async () => {
    if (deleteId) {
      const target = students.find(s => s.id === deleteId)
      try {
        if (source === 'api' && localStorage.getItem('feeflow-token')) {
          await apiRequest(`/api/students/${deleteId}`, { method: 'DELETE' })
        }
        deleteStudent(deleteId)
        await refreshStudents()
        await logActivity('DELETE_STUDENT', `Deleted student: ${target?.name || deleteId} (${target?.sdmId || ''})`)
        addToast({ title: 'Student deleted', description: 'Student record removed.', variant: 'success' })
      } catch {
        addToast({ title: 'Delete failed', description: 'Could not delete student from server.', variant: 'error' })
      }
      setDeleteId(null)
    }
  }

  // ── Drag-to-scroll ────────────────────────────────────────────────────────
  const tableRef = useRef<HTMLDivElement>(null)
  const dragState = useRef({ active: false, startX: 0, scrollLeft: 0 })

  const onMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    // Don't hijack clicks on interactive elements
    const tag = (e.target as HTMLElement).closest('button, a, select, input, [role="menuitem"]')
    if (tag) return
    const el = tableRef.current
    if (!el) return
    dragState.current = { active: true, startX: e.pageX - el.offsetLeft, scrollLeft: el.scrollLeft }
    el.style.cursor = 'grabbing'
    el.style.userSelect = 'none'
  }, [])

  const onMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragState.current.active) return
    const el = tableRef.current
    if (!el) return
    const x = e.pageX - el.offsetLeft
    const walk = (x - dragState.current.startX) * 1.2
    el.scrollLeft = dragState.current.scrollLeft - walk
  }, [])

  const onMouseUp = useCallback(() => {
    dragState.current.active = false
    const el = tableRef.current
    if (!el) return
    el.style.cursor = ''
    el.style.userSelect = ''
  }, [])

  return (
    <div className="space-y-6">
      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Breadcrumb items={[{ label: 'Students' }]} />
          <h1 className="text-2xl font-bold mt-2">Student Management</h1>
          <p className="text-muted-foreground">
            {filtered.length.toLocaleString()} of {students.length.toLocaleString()} student records · Mari State University
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportButtons
            data={filtered}
            allData={students}
            filename="mari-state-student-records"
            headers={EXPORT_HEADERS}
            transformRow={buildExportRow}
          />
          <Button asChild>
            <Link to="/admin/students/add"><Plus className="h-4 w-4 mr-2" /> Add Student</Link>
          </Button>
        </div>
      </div>

      {/* ── Filters ── */}
      <Card>
        <CardContent className="p-4 space-y-3">
          {/* Row 1: Search + Quick filter pills */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Filter className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <SearchInput
                value={search}
                onChange={(v) => { setSearch(v); setPage(1) }}
                placeholder="Search name, SDM ID, branch, counsellor…"
                className="max-w-sm pl-8"
              />
            </div>

            {/* Quick-filter pills */}
            <div className="flex items-center gap-2">
              <button
                id="quick-filter-rusticated"
                onClick={() => { setQuickFilter(quickFilter === 'rusticated' ? null : 'rusticated'); setPage(1) }}
                className={[
                  'inline-flex items-center gap-1.5 h-9 px-3 rounded-md border text-sm font-medium transition-colors',
                  quickFilter === 'rusticated'
                    ? 'bg-red-600 border-red-600 text-white shadow-sm'
                    : 'bg-background border-border text-muted-foreground hover:bg-red-50 hover:border-red-300 hover:text-red-700 dark:hover:bg-red-950/30',
                ].join(' ')}
              >
                <span className="h-2 w-2 rounded-full bg-current opacity-80" />
                Rusticated
              </button>

              <button
                id="quick-filter-pending-fee"
                onClick={() => { setQuickFilter(quickFilter === 'pending' ? null : 'pending'); setPage(1) }}
                className={[
                  'inline-flex items-center gap-1.5 h-9 px-3 rounded-md border text-sm font-medium transition-colors',
                  quickFilter === 'pending'
                    ? 'bg-orange-500 border-orange-500 text-white shadow-sm'
                    : 'bg-background border-border text-muted-foreground hover:bg-orange-50 hover:border-orange-300 hover:text-orange-700 dark:hover:bg-orange-950/30',
                ].join(' ')}
              >
                <span className="h-2 w-2 rounded-full bg-current opacity-80" />
                Pending Fee
              </button>

              {(quickFilter || search || yearFilter !== 'all' || statusFilter !== 'all' || branchFilter !== 'all') && (
                <button
                  onClick={() => { setSearch(''); setYearFilter('all'); setStatusFilter('all'); setBranchFilter('all'); setQuickFilter(null); setPage(1) }}
                  className="h-9 px-2 text-xs text-muted-foreground hover:text-foreground transition-colors underline underline-offset-2"
                >
                  Clear all
                </button>
              )}
            </div>
          </div>

          {/* Row 2: Dropdown filters */}
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={yearFilter}
              onChange={(e) => { setYearFilter(e.target.value); setPage(1) }}
              className="h-9 rounded-md border bg-background px-3 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="all">All Years</option>
              <option value="2nd Year">2nd Year</option>
              <option value="3rd Year">3rd Year</option>
              <option value="4th Year">4th Year</option>
              <option value="5th Year">5th Year</option>
              <option value="6th Year">6th Year</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
              className="h-9 rounded-md border bg-background px-3 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="all">All Status</option>
              <option value="Studying">Studying</option>
              <option value="Rusticated">Rusticated</option>
              <option value="Withdrawn">Withdrawn</option>
              <option value="Passed Out">Passed Out</option>
            </select>

            {branches.length > 0 && (
              <select
                value={branchFilter}
                onChange={(e) => { setBranchFilter(e.target.value); setPage(1) }}
                className="h-9 rounded-md border bg-background px-3 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="all">All Branches / Teams</option>
                {branches.map(b => <option key={b} value={b}>{b}</option>)}
              </select>
            )}

            {/* Live result count */}
            <span className="text-sm text-muted-foreground ml-auto">
              {filtered.length.toLocaleString()} result{filtered.length !== 1 ? 's' : ''}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* ── Table ── */}
      <Card>
        <CardContent className="p-0">
          {/* Bounded-height container: scrollbar always in viewport, drag to scroll horizontally */}
          <div
            ref={tableRef}
            className="overflow-x-auto overflow-y-auto cursor-grab active:cursor-grabbing"
            style={{ maxHeight: 'calc(100vh - 220px)', minHeight: '300px' }}
            onMouseDown={onMouseDown}
            onMouseMove={onMouseMove}
            onMouseUp={onMouseUp}
            onMouseLeave={onMouseUp}
          >
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-background">
                <TableRow className="bg-muted/40">
                  <TableHead className="w-12 text-center">#</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>SDM ID</TableHead>
                  <TableHead className="hidden sm:table-cell">Session</TableHead>
                  <TableHead className="hidden md:table-cell">Year</TableHead>
                  <TableHead className="hidden lg:table-cell">Branch / Counsellor</TableHead>
                  <TableHead className="hidden lg:table-cell">Mode</TableHead>
                  {/* 2024-25 */}
                  <TableHead className="text-center hidden xl:table-cell" colSpan={3}>
                    <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">2024-25</span>
                  </TableHead>
                  {/* 2025-26 */}
                  <TableHead className="text-center hidden xl:table-cell" colSpan={3}>
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">2025-26</span>
                  </TableHead>
                  {/* Rate + INR */}
                  <TableHead className="text-center hidden xl:table-cell" colSpan={2}>
                    <span className="text-xs font-semibold text-violet-600 dark:text-violet-400">INR</span>
                  </TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
                {/* Sub-header for fee columns */}
                <TableRow className="bg-muted/20 text-xs text-muted-foreground">
                  <TableHead />
                  <TableHead />
                  <TableHead />
                  <TableHead className="hidden sm:table-cell" />
                  <TableHead className="hidden md:table-cell" />
                  <TableHead className="hidden lg:table-cell" />
                  <TableHead className="hidden lg:table-cell" />
                  <TableHead className="hidden xl:table-cell text-right text-blue-600/70">Fixed</TableHead>
                  <TableHead className="hidden xl:table-cell text-right text-blue-600/70">Received</TableHead>
                  <TableHead className="hidden xl:table-cell text-right text-blue-600/70">Pending</TableHead>
                  <TableHead className="hidden xl:table-cell text-right text-emerald-600/70">Fixed</TableHead>
                  <TableHead className="hidden xl:table-cell text-right text-emerald-600/70">Received</TableHead>
                  <TableHead className="hidden xl:table-cell text-right text-emerald-600/70">Pending</TableHead>
                  <TableHead className="hidden xl:table-cell text-right text-violet-600/70">Rate (₹/$)</TableHead>
                  <TableHead className="hidden xl:table-cell text-right text-violet-600/70">Total INR</TableHead>
                  <TableHead />
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginated.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={17} className="h-32 text-center text-muted-foreground">
                      No students found matching your filters.
                    </TableCell>
                  </TableRow>
                )}
                {paginated.map((s, i) => {
                  const globalIdx = (page - 1) * PAGE_SIZE + i
                  const sdmDisplay = s.sdmId.replace('rus-sdm-', '')
                  const y2425 = getYearFee(s, '2024-25')
                  const y2526 = getYearFee(s, '2025-26')
                  const fixed2425 = y2425?.combinedFixed || y2425?.tuitionFixed || 0
                  const rec2425   = y2425?.combinedReceived || y2425?.tuitionReceived || 0
                  const pnd2425   = y2425?.combinedPending || y2425?.tuitionPending || 0
                  const fixed2526 = y2526?.combinedFixed || y2526?.tuitionFixed || 0
                  const rec2526   = y2526?.combinedReceived || y2526?.tuitionReceived || 0
                  const pnd2526   = y2526?.combinedPending || y2526?.tuitionPending || 0
                  const rate      = getRate(s)
                  const totalINR  = getTotalINR(s)

                  return (
                    <TableRow key={s.id} className="hover:bg-muted/30">
                      <TableCell className="text-center text-xs text-muted-foreground font-mono">
                        {globalIdx + 1}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Avatar className="h-8 w-8 shrink-0">
                            <AvatarFallback className="text-xs bg-primary/10 text-primary">
                              {getInitials(s.name)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="font-medium text-sm whitespace-nowrap">{s.name}</span>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs">{sdmDisplay}</TableCell>
                      <TableCell className="hidden sm:table-cell text-xs text-muted-foreground">{s.session}</TableCell>
                      <TableCell className="hidden md:table-cell">
                        <Badge variant="outline" className="text-xs whitespace-nowrap">{s.course}</Badge>
                      </TableCell>
                      <TableCell className="hidden lg:table-cell">
                        <div className="text-xs">
                          <div className="font-medium truncate max-w-[160px]">{s.branch || '—'}</div>
                          {s.counsellor && (
                            <div className="text-muted-foreground truncate max-w-[160px]">{s.counsellor}</div>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="hidden lg:table-cell text-xs text-muted-foreground">{s.packageType || '—'}</TableCell>

                      {/* 2024-25 fees */}
                      <TableCell className="hidden xl:table-cell text-right text-xs font-mono">
                        {fixed2425 ? `$${fixed2425.toLocaleString()}` : '—'}
                      </TableCell>
                      <TableCell className="hidden xl:table-cell text-right text-xs font-mono text-green-600 dark:text-green-400">
                        {rec2425 ? `$${rec2425.toLocaleString()}` : '—'}
                      </TableCell>
                      <TableCell className="hidden xl:table-cell text-right text-xs font-mono">
                        {pnd2425 > 0
                          ? <span className="text-orange-600 dark:text-orange-400">${pnd2425.toLocaleString()}</span>
                          : pnd2425 < 0
                          ? <span className="text-blue-500 text-[10px]">+${Math.abs(pnd2425).toLocaleString()}</span>
                          : <span className="text-green-600">✓</span>}
                      </TableCell>

                      {/* 2025-26 fees */}
                      <TableCell className="hidden xl:table-cell text-right text-xs font-mono">
                        {fixed2526 ? `$${fixed2526.toLocaleString()}` : '—'}
                      </TableCell>
                      <TableCell className="hidden xl:table-cell text-right text-xs font-mono text-green-600 dark:text-green-400">
                        {rec2526 ? `$${rec2526.toLocaleString()}` : '—'}
                      </TableCell>
                      <TableCell className="hidden xl:table-cell text-right text-xs font-mono">
                        {pnd2526 > 0
                          ? <span className="text-orange-600 dark:text-orange-400">${pnd2526.toLocaleString()}</span>
                          : pnd2526 < 0
                          ? <span className="text-blue-500 text-[10px]">+${Math.abs(pnd2526).toLocaleString()}</span>
                          : fixed2526
                          ? <span className="text-green-600">✓</span>
                          : '—'}
                      </TableCell>

                      {/* Rate & INR */}
                      <TableCell className="hidden xl:table-cell text-right text-xs font-mono text-violet-600 dark:text-violet-400">
                        {rate ? `₹${rate}` : '—'}
                      </TableCell>
                      <TableCell className="hidden xl:table-cell text-right text-xs font-mono text-violet-700 dark:text-violet-300">
                        {totalINR > 0 ? `₹${totalINR.toLocaleString('en-IN')}` : '—'}
                      </TableCell>

                      <TableCell>
                        <Badge variant={statusColor(s.status)} className="text-xs whitespace-nowrap">
                          {s.status || 'Studying'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem asChild>
                              <Link to={`/admin/students/${s.id}`}><Eye className="h-4 w-4 mr-2" /> View</Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild>
                              <Link to={`/admin/students/${s.id}/edit`}><Pencil className="h-4 w-4 mr-2" /> Edit</Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild>
                              <Link to={`/admin/students/${s.id}/fees`}><IndianRupee className="h-4 w-4 mr-2" /> Update Fee</Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setDeleteId(s.id)} className="text-destructive">
                              <Trash2 className="h-4 w-4 mr-2" /> Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} totalItems={filtered.length} pageSize={PAGE_SIZE} />

      {/* ── Delete Dialog ── */}
      <Dialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Student</DialogTitle>
            <DialogDescription>Are you sure? This action cannot be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
