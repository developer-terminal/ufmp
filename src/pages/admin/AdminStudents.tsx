import { useState, useMemo, useRef, useCallback, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Eye, Pencil, Trash2, IndianRupee, Plus, Filter, Users, CheckCircle2, Clock, AlertOctagon, MoreHorizontal } from 'lucide-react'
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
import { getInitials, getYearLabel } from '@/utils/format'
import { useApp } from '@/context/AppContext'
import { useStudents } from '@/context/StudentContext'
import { apiRequest } from '@/utils/api'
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
  const [searchParams, setSearchParams] = useSearchParams()
  const [quickFilter, setQuickFilter] = useState<'rusticated' | 'pending' | 'excess' | 'paid' | null>(null)
  
  const filterUniversity = searchParams.get('university')
  const filterSession = searchParams.get('session')

  useEffect(() => {
    const filter = searchParams.get('filter')
    if (filter === 'pending') {
      setQuickFilter('pending')
    } else if (filter === 'excess') {
      setQuickFilter('excess')
    } else if (filter === 'rusticated') {
      setQuickFilter('rusticated')
    } else if (filter === 'paid') {
      setQuickFilter('paid')
    } else {
      setQuickFilter(null)
    }
  }, [searchParams])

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
        (quickFilter === 'pending'    && s.pendingFee > 0) ||
        (quickFilter === 'excess'     && s.pendingFee < 0) ||
        (quickFilter === 'paid'       && s.pendingFee <= 0 && s.totalFee > 0)

      const matchesUni = !filterUniversity || s.university === filterUniversity
      const matchesSes = !filterSession || s.session === filterSession

      return matchesSearch && matchesYear && matchesBranch && matchesStatus && matchesQuick && matchesUni && matchesSes
    })
  }, [students, search, yearFilter, branchFilter, statusFilter, quickFilter, filterUniversity, filterSession])

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const stats = useMemo(() => {
    const total = filtered.length
    const paid = filtered.filter(s => s.pendingFee <= 0 && s.totalFee > 0).length
    const pending = filtered.filter(s => s.pendingFee > 0).length
    const rusticated = filtered.filter(s => s.status === 'Rusticated').length
    return { total, paid, pending, rusticated }
  }, [filtered])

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
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-5">
        <div>
          <Breadcrumb items={[{ label: 'Students' }]} />
          <h1 className="text-3xl font-black mt-2 tracking-tight text-slate-900 dark:text-white">Student Management</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Mari State University roster · Manage billing, fixed packages, and installment receipts
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <ExportButtons
            data={filtered}
            allData={students}
            filename="mari-state-student-records"
            headers={EXPORT_HEADERS}
            transformRow={buildExportRow}
          />
          <Button asChild className="shadow-md bg-indigo-600 hover:bg-indigo-700 text-white font-semibold transition-all duration-200">
            <Link to="/admin/students/add"><Plus className="h-4.5 w-4.5 mr-2 stroke-[2.5]" /> Add Student</Link>
          </Button>
        </div>
      </div>

      {/* ── Stats Overview Banner ── */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <Card className="bg-gradient-to-br from-indigo-500/5 to-indigo-500/10 border-indigo-500/10 dark:border-indigo-500/20 shadow-sm relative overflow-hidden group">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider"> Roster Size</p>
              <h3 className="text-2xl font-black mt-1 text-slate-800 dark:text-slate-150">{stats.total}</h3>
            </div>
            <div className="h-10 w-10 rounded-lg bg-indigo-500/10 dark:bg-indigo-400/10 flex items-center justify-center text-indigo-600 dark:text-indigo-400 group-hover:scale-110 transition-transform duration-200"><Users className="h-5 w-5" /></div>
          </CardContent>
        </Card>
        
        <Card className="bg-gradient-to-br from-emerald-500/5 to-emerald-500/10 border-emerald-500/10 dark:border-emerald-500/20 shadow-sm relative overflow-hidden group">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">Fully Paid</p>
              <h3 className="text-2xl font-black mt-1 text-slate-800 dark:text-slate-150">{stats.paid}</h3>
            </div>
            <div className="h-10 w-10 rounded-lg bg-emerald-500/10 dark:bg-emerald-400/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition-transform duration-200"><CheckCircle2 className="h-5 w-5" /></div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-amber-500/5 to-amber-500/10 border-amber-500/10 dark:border-amber-500/20 shadow-sm relative overflow-hidden group">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">Dues Pending</p>
              <h3 className="text-2xl font-black mt-1 text-slate-800 dark:text-slate-150">{stats.pending}</h3>
            </div>
            <div className="h-10 w-10 rounded-lg bg-amber-500/10 dark:bg-amber-400/10 flex items-center justify-center text-amber-600 dark:text-amber-400 group-hover:scale-110 transition-transform duration-200"><Clock className="h-5 w-5" /></div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-rose-500/5 to-rose-500/10 border-rose-500/10 dark:border-rose-500/20 shadow-sm relative overflow-hidden group">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider">Rusticated</p>
              <h3 className="text-2xl font-black mt-1 text-slate-800 dark:text-slate-150">{stats.rusticated}</h3>
            </div>
            <div className="h-10 w-10 rounded-lg bg-rose-500/10 dark:bg-rose-400/10 flex items-center justify-center text-rose-600 dark:text-rose-400 group-hover:scale-110 transition-transform duration-200"><AlertOctagon className="h-5 w-5" /></div>
          </CardContent>
        </Card>
      </div>

      {/* ── Filters Card ── */}
      <Card className="border border-slate-100 dark:border-slate-800/80 shadow-sm">
        <CardContent className="p-5 space-y-4">
          {/* Row 1: Search + Quick filter pills */}
          <div className="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center">
            <div className="relative flex-1 w-full max-w-md">
              <Filter className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <SearchInput
                value={search}
                onChange={(v) => { setSearch(v); setPage(1) }}
                placeholder="Search by name, SDM ID, branch, counselor..."
                className="w-full pl-9 h-10 bg-muted/30 focus:bg-background transition-all duration-200 border-slate-200 dark:border-slate-800"
              />
            </div>

            {/* Quick-filter pills */}
            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
              <button
                id="quick-filter-rusticated"
                onClick={() => {
                  const isCur = quickFilter === 'rusticated'
                  setSearchParams(isCur ? {} : { filter: 'rusticated' })
                  setPage(1)
                }}
                className={[
                  'inline-flex items-center gap-1.5 h-10 px-4 rounded-md border text-sm font-semibold transition-all duration-200 cursor-pointer shadow-sm',
                  quickFilter === 'rusticated'
                    ? 'bg-rose-600 border-rose-600 text-white hover:bg-rose-700'
                    : 'bg-background border-slate-200 dark:border-slate-800 text-muted-foreground hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 dark:hover:bg-rose-950/20',
                ].join(' ')}
              >
                <span className={['h-2 w-2 rounded-full', quickFilter === 'rusticated' ? 'bg-white' : 'bg-rose-500'].join(' ')} />
                Rusticated
              </button>

              <button
                id="quick-filter-pending-fee"
                onClick={() => {
                  const isCur = quickFilter === 'pending'
                  setSearchParams(isCur ? {} : { filter: 'pending' })
                  setPage(1)
                }}
                className={[
                  'inline-flex items-center gap-1.5 h-10 px-4 rounded-md border text-sm font-semibold transition-all duration-200 cursor-pointer shadow-sm',
                  quickFilter === 'pending'
                    ? 'bg-amber-600 border-amber-600 text-white hover:bg-amber-700'
                    : 'bg-background border-slate-200 dark:border-slate-800 text-muted-foreground hover:bg-amber-50 hover:border-amber-200 hover:text-amber-600 dark:hover:bg-amber-950/20',
                ].join(' ')}
              >
                <span className={['h-2 w-2 rounded-full', quickFilter === 'pending' ? 'bg-white' : 'bg-amber-500'].join(' ')} />
                Pending Fee
              </button>

              <button
                id="quick-filter-excess-amount"
                onClick={() => {
                  const isCur = quickFilter === 'excess'
                  setSearchParams(isCur ? {} : { filter: 'excess' })
                  setPage(1)
                }}
                className={[
                  'inline-flex items-center gap-1.5 h-10 px-4 rounded-md border text-sm font-semibold transition-all duration-200 cursor-pointer shadow-sm',
                  quickFilter === 'excess'
                    ? 'bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-700'
                    : 'bg-background border-slate-200 dark:border-slate-800 text-muted-foreground hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-600 dark:hover:bg-indigo-950/20',
                ].join(' ')}
              >
                <span className={['h-2 w-2 rounded-full', quickFilter === 'excess' ? 'bg-white' : 'bg-indigo-500'].join(' ')} />
                Excess Amount
              </button>

              {(quickFilter || search || yearFilter !== 'all' || statusFilter !== 'all' || branchFilter !== 'all' || filterUniversity || filterSession) && (
                <button
                  onClick={() => {
                    setSearch('')
                    setYearFilter('all')
                    setStatusFilter('all')
                    setBranchFilter('all')
                    setSearchParams({})
                    setPage(1)
                  }}
                  className="h-10 px-3 text-xs text-muted-foreground hover:text-rose-600 transition-colors font-medium underline underline-offset-4 cursor-pointer"
                >
                  Clear all filters
                </button>
              )}
            </div>
          </div>

          {/* Row 2: Dropdown filters */}
          <div className="flex flex-wrap items-center gap-3 border-t pt-4 border-slate-100 dark:border-slate-800/60">
            <div className="flex flex-wrap gap-2.5 items-center w-full md:w-auto">
              <select
                value={yearFilter}
                onChange={(e) => { setYearFilter(e.target.value); setPage(1) }}
                className="h-10 rounded-md border border-slate-200 dark:border-slate-800 bg-background px-3 text-sm font-medium shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition-all duration-200 w-full sm:w-40 cursor-pointer"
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
                className="h-10 rounded-md border border-slate-200 dark:border-slate-800 bg-background px-3 text-sm font-medium shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition-all duration-200 w-full sm:w-40 cursor-pointer"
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
                  className="h-10 rounded-md border border-slate-200 dark:border-slate-800 bg-background px-3 text-sm font-medium shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition-all duration-200 w-full sm:w-56 cursor-pointer"
                >
                  <option value="all">All Branches / Teams</option>
                  {branches.map(b => <option key={b} value={b}>{b}</option>)}
                </select>
              )}
            </div>

            {/* Live result count */}
            <span className="text-xs font-semibold text-muted-foreground ml-auto bg-muted/65 px-2.5 py-1 rounded-md border">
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
              <TableHeader className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm border-b">
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableHead className="w-12 text-center font-bold text-slate-800 dark:text-slate-200">#</TableHead>
                  <TableHead className="font-bold text-slate-800 dark:text-slate-200">Student Details</TableHead>
                  <TableHead className="hidden sm:table-cell font-bold text-slate-800 dark:text-slate-200">Session</TableHead>
                  <TableHead className="hidden sm:table-cell font-bold text-slate-800 dark:text-slate-200">Year</TableHead>
                  <TableHead className="hidden md:table-cell font-bold text-slate-800 dark:text-slate-200">Course</TableHead>
                  <TableHead className="hidden lg:table-cell font-bold text-slate-800 dark:text-slate-200">Branch / Counselor</TableHead>
                  <TableHead className="hidden lg:table-cell font-bold text-slate-800 dark:text-slate-200">Mode</TableHead>
                  {/* USD Fees */}
                  <TableHead className="text-center hidden xl:table-cell font-bold" colSpan={3}>
                    <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">Fee Details (USD)</span>
                  </TableHead>
                  {/* Rate + INR */}
                  <TableHead className="text-center hidden xl:table-cell font-bold" colSpan={2}>
                    <span className="text-xs font-bold text-violet-600 dark:text-violet-400">INR Rates</span>
                  </TableHead>
                  <TableHead className="font-bold text-slate-800 dark:text-slate-200">Status</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
                {/* Sub-header for fee columns */}
                <TableRow className="bg-muted/20 text-xs text-muted-foreground hover:bg-muted/20 border-b">
                  <TableHead />
                  <TableHead />
                  <TableHead className="hidden sm:table-cell" />
                  <TableHead className="hidden sm:table-cell" />
                  <TableHead className="hidden md:table-cell" />
                  <TableHead className="hidden lg:table-cell" />
                  <TableHead className="hidden lg:table-cell" />
                  <TableHead className="hidden xl:table-cell text-right font-semibold text-indigo-600/70">Fixed Package</TableHead>
                  <TableHead className="hidden xl:table-cell text-right font-semibold text-indigo-600/70">Total Received</TableHead>
                  <TableHead className="hidden xl:table-cell text-right font-semibold text-indigo-600/70">Dues Pending</TableHead>
                  <TableHead className="hidden xl:table-cell text-right font-semibold text-violet-600/70">Rate (₹/$)</TableHead>
                  <TableHead className="hidden xl:table-cell text-right font-semibold text-violet-600/70">Total INR</TableHead>
                  <TableHead />
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginated.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={13} className="h-36 text-center text-muted-foreground font-medium">
                      No students found matching your filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  paginated.map((s, i) => {
                    const globalIdx = (page - 1) * PAGE_SIZE + i
                    const sdmDisplay = s.sdmId.replace('rus-sdm-', '')
                    const rate      = getRate(s)
                    const totalINR  = getTotalINR(s)

                    return (
                      <TableRow key={s.id} className="hover:bg-indigo-50/15 dark:hover:bg-slate-800/10 transition-colors duration-150 border-b border-slate-100 dark:border-slate-800/50">
                        <TableCell className="text-center text-xs text-muted-foreground/80 font-mono font-semibold">
                          {globalIdx + 1}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <Avatar className="h-9 w-9 shrink-0 shadow-sm border border-slate-200 dark:border-slate-800">
                              <AvatarFallback className="text-xs bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-400 font-bold">
                                {getInitials(s.name)}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <Link
                                to={`/admin/students/${s.id}`}
                                className="font-bold text-sm text-slate-800 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap block"
                              >
                                {s.name}
                              </Link>
                              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-muted-foreground mt-0.5 bg-muted/60 px-1.5 py-0.5 rounded border border-border/60">
                                ID: {sdmDisplay}
                              </span>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell text-xs text-slate-600 dark:text-slate-400 font-medium whitespace-nowrap">{s.session}</TableCell>
                        <TableCell className="hidden sm:table-cell">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 whitespace-nowrap">
                            {getYearLabel(s.session)}
                          </span>
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          <Badge variant="secondary" className="text-xs font-semibold px-2 py-0.5 bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {s.course}
                          </Badge>
                        </TableCell>
                        <TableCell className="hidden lg:table-cell">
                          <div className="text-xs">
                            <div className="font-bold text-slate-700 dark:text-slate-300 truncate max-w-[160px]">{s.branch || '—'}</div>
                            {s.counsellor && (
                              <div className="text-muted-foreground truncate max-w-[160px] mt-0.5">{s.counsellor}</div>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="hidden lg:table-cell">
                          <Badge variant="outline" className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0">
                            {s.packageType === 'one-time' ? 'Package' : 'Yearly'}
                          </Badge>
                        </TableCell>

                        {/* Simple Fee Details (USD) */}
                        <TableCell className="hidden xl:table-cell text-right text-xs font-bold font-mono text-slate-800 dark:text-slate-100">
                          {s.totalFee ? `$${s.totalFee.toLocaleString()}` : '—'}
                        </TableCell>
                        <TableCell className="hidden xl:table-cell text-right text-xs font-bold font-mono text-emerald-600 dark:text-emerald-400">
                          {s.paidFee ? (
                            <span className="bg-emerald-500/5 dark:bg-emerald-400/10 px-2 py-1 rounded border border-emerald-500/10">
                              {`$${s.paidFee.toLocaleString()}`}
                            </span>
                          ) : '—'}
                        </TableCell>
                        <TableCell className="hidden xl:table-cell text-right text-xs font-bold font-mono">
                          {s.pendingFee > 0 ? (
                            <span className="bg-amber-500/5 dark:bg-amber-400/10 text-amber-600 dark:text-amber-400 px-2 py-1 rounded border border-amber-500/10">
                              {`$${s.pendingFee.toLocaleString()}`}
                            </span>
                          ) : s.pendingFee < 0 ? (
                            <span className="bg-indigo-500/5 dark:bg-indigo-400/10 text-indigo-600 dark:text-indigo-400 px-2 py-1 rounded border border-indigo-500/10">
                              {`-$${Math.abs(s.pendingFee).toLocaleString()}`}
                            </span>
                          ) : s.totalFee ? (
                            <span className="inline-flex items-center justify-center h-5 w-5 bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 rounded-full font-bold text-[10px]" title="Fully Cleared">
                              ✓
                            </span>
                          ) : '—'}
                        </TableCell>

                        {/* Rate & INR */}
                        <TableCell className="hidden xl:table-cell text-right text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {rate ? `₹${rate.toFixed(2)}` : '—'}
                        </TableCell>
                        <TableCell className="hidden xl:table-cell text-right text-xs font-bold font-mono text-violet-600 dark:text-violet-400">
                          {totalINR > 0 ? (
                            <span className="bg-violet-500/5 dark:bg-violet-400/10 px-2 py-1 rounded border border-violet-500/10">
                              {`₹${totalINR.toLocaleString('en-IN')}`}
                            </span>
                          ) : '—'}
                        </TableCell>

                        <TableCell>
                          <Badge
                            className={[
                              'text-xs font-bold px-2.5 py-0.5 rounded-full border-0',
                              s.status === 'Rusticated' ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400' :
                              s.status === 'Withdrawn' ? 'bg-slate-500/10 text-slate-600 dark:text-slate-400' :
                              s.status === 'Passed Out' ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400' :
                              'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            ].join(' ')}
                          >
                            {s.status || 'Studying'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-slate-100 dark:hover:bg-slate-800"><MoreHorizontal className="h-4 w-4 text-muted-foreground" /></Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-40 border border-slate-100 dark:border-slate-800/80 shadow-md">
                              <DropdownMenuItem asChild className="cursor-pointer">
                                <Link to={`/admin/students/${s.id}`}><Eye className="h-4 w-4 mr-2" /> View Details</Link>
                              </DropdownMenuItem>
                              <DropdownMenuItem asChild className="cursor-pointer">
                                <Link to={`/admin/students/${s.id}/edit`}><Pencil className="h-4 w-4 mr-2" /> Edit Details</Link>
                              </DropdownMenuItem>
                              <DropdownMenuItem asChild className="cursor-pointer">
                                <Link to={`/admin/students/${s.id}/fees`}><IndianRupee className="h-4 w-4 mr-2" /> Update Fee</Link>
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => setDeleteId(s.id)} className="text-destructive cursor-pointer">
                                <Trash2 className="h-4 w-4 mr-2" /> Delete Record
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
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
