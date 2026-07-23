import { useState, useMemo, useRef, useCallback, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Eye, Pencil, Trash2, IndianRupee, Plus, Filter, Users, CheckCircle2, Clock, AlertOctagon,
  MoreHorizontal, MoveHorizontal, ChevronDown, ChevronUp,
} from 'lucide-react'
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
import { useStudents } from '@/context/StudentContext'
import { useApp } from '@/context/AppContext'
import { apiRequest } from '@/utils/api'
import { getInitials, getYearLabel, formatStudentAmount } from '@/utils/format'
import { calculateFees, normalizeCurrency, SUPPORTED_CURRENCIES } from '@/utils/feeCalc'
import { resolveStudentApiKey, studentRouteId } from '@/utils/studentId'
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

/** Always derive Pending = Fixed − Received; prefer installment sum when ledger exists */
function listFees(s: Student) {
  const cur = normalizeCurrency(s.currency)
  const hist = (s.paymentHistory || []).filter((p: any) => !p.status || p.status === 'success')
  const fromInst = hist.reduce((sum: number, p: any) => {
    if (cur === 'INR') return sum + Number(p.inrAmount || p.amount || 0)
    return sum + Number(p.amountUsd || p.amount || 0)
  }, 0)
  const received = hist.length > 0 ? fromInst : (s.paidFee || 0)
  const fees = calculateFees(s.totalFee, received)
  return { ...fees, currency: cur }
}

/** Last installment exchange rate (₹ per $) — used for export only */
function getRate(s: Student): number | null {
  const insts = (s.paymentHistory || []).filter((p: any) => p.rate && p.rate > 1)
  if (insts.length === 0) return null
  return (insts[insts.length - 1] as any).rate
}

/** Total collected in INR across all installments — export only */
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
  const [currencyFilter, setCurrencyFilter] = useState('all')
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
  const { students, refreshStudents, loadError, loading } = useStudents()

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
      const matchesCurrency = currencyFilter === 'all' || normalizeCurrency(s.currency) === currencyFilter
      const matchesQuick  =
        !quickFilter ||
        (quickFilter === 'rusticated' && s.status === 'Rusticated') ||
        (quickFilter === 'pending'    && listFees(s).pending > 0) ||
        (quickFilter === 'excess'     && listFees(s).pending < 0) ||
        (quickFilter === 'paid'       && listFees(s).pending <= 0 && listFees(s).fixed > 0)

      const matchesUni = !filterUniversity || s.university === filterUniversity
      const matchesSes = !filterSession || s.session === filterSession

      return matchesSearch && matchesYear && matchesBranch && matchesStatus && matchesCurrency && matchesQuick && matchesUni && matchesSes
    })
  }, [students, search, yearFilter, branchFilter, statusFilter, currencyFilter, quickFilter, filterUniversity, filterSession])

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const stats = useMemo(() => {
    const total = filtered.length
    const paid = filtered.filter(s => listFees(s).pending <= 0 && listFees(s).fixed > 0).length
    const pending = filtered.filter(s => listFees(s).pending > 0).length
    const rusticated = filtered.filter(s => s.status === 'Rusticated').length
    return { total, paid, pending, rusticated }
  }, [filtered])

  const handleDelete = async () => {
    if (!deleteId) return
    const target = students.find((s) => s.id === deleteId)
    const apiKey = target ? resolveStudentApiKey(target, deleteId) : deleteId
    try {
      await apiRequest(`/api/students/${encodeURIComponent(apiKey)}`, { method: 'DELETE' })
      await refreshStudents()
      await logActivity('DELETE_STUDENT', `Deleted student: ${target?.name || deleteId} (${target?.sdmId || ''})`)
      addToast({ title: 'Student deleted', description: 'Student record removed.', variant: 'success' })
    } catch {
      addToast({ title: 'Delete failed', description: 'Could not delete student from server.', variant: 'error' })
    }
    setDeleteId(null)
  }

  const [filtersOpen, setFiltersOpen] = useState(false)

  // ── Drag-to-scroll (hold mouse and slide left/right) ──────────────────────
  const tableRef = useRef<HTMLDivElement>(null)
  const dragState = useRef({ active: false, startX: 0, scrollLeft: 0, moved: false })

  const onMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    const tag = (e.target as HTMLElement).closest('button, a, select, input, [role="menuitem"], [data-no-drag]')
    if (tag) return
    const el = tableRef.current
    if (!el) return
    dragState.current = {
      active: true,
      startX: e.clientX,
      scrollLeft: el.scrollLeft,
      moved: false,
    }
    el.style.cursor = 'grabbing'
    el.style.userSelect = 'none'
  }, [])

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!dragState.current.active) return
      const el = tableRef.current
      if (!el) return
      const dx = e.clientX - dragState.current.startX
      if (Math.abs(dx) > 3) dragState.current.moved = true
      el.scrollLeft = dragState.current.scrollLeft - dx
    }
    const onUp = () => {
      if (!dragState.current.active) return
      dragState.current.active = false
      const el = tableRef.current
      if (el) {
        el.style.cursor = ''
        el.style.userSelect = ''
      }
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [])

  const hasActiveFilters =
    !!quickFilter ||
    !!search ||
    yearFilter !== 'all' ||
    statusFilter !== 'all' ||
    branchFilter !== 'all' ||
    currencyFilter !== 'all' ||
    !!filterUniversity ||
    !!filterSession

  const clearFilters = () => {
    setSearch('')
    setYearFilter('all')
    setStatusFilter('all')
    setBranchFilter('all')
    setCurrencyFilter('all')
    setSearchParams({})
    setPage(1)
  }

  return (
    <div className="flex flex-col gap-2.5 -mt-1">
      {/* Compact toolbar */}
      <div className="flex flex-wrap items-center gap-2 justify-between">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <h1 className="text-lg font-bold tracking-tight shrink-0">Students</h1>
          <div className="flex items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 font-semibold">
              <Users className="h-3 w-3" /> {stats.total}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 font-semibold">
              <CheckCircle2 className="h-3 w-3" /> {stats.paid} paid
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-300 px-2 py-0.5 font-semibold">
              <Clock className="h-3 w-3" /> {stats.pending} due
            </span>
            {stats.rusticated > 0 && (
              <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/10 text-rose-700 dark:text-rose-300 px-2 py-0.5 font-semibold">
                <AlertOctagon className="h-3 w-3" /> {stats.rusticated}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ExportButtons
            data={filtered}
            allData={students}
            filename="mari-state-student-records"
            headers={EXPORT_HEADERS}
            transformRow={buildExportRow}
          />
          <Button asChild size="sm" className="h-8">
            <Link to="/admin/students/add"><Plus className="h-3.5 w-3.5 mr-1" /> Add</Link>
          </Button>
        </div>
      </div>

      {loadError && (
        <div className="rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 px-3 py-2 text-xs flex items-center justify-between gap-2">
          <span className="text-amber-900 dark:text-amber-200">{loadError}</span>
          <Button variant="outline" size="sm" className="h-7" onClick={() => void refreshStudents()} disabled={loading}>
            Retry
          </Button>
        </div>
      )}

      {/* Search + quick filters + toggle */}
      <div className="flex flex-col gap-2 rounded-lg border bg-card px-2.5 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px] max-w-sm">
            <Filter className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <SearchInput
              value={search}
              onChange={(v) => { setSearch(v); setPage(1) }}
              placeholder="Search name, SDM, branch…"
              className="w-full pl-8 h-8 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {([
              { key: 'pending' as const, label: 'Pending', active: 'bg-amber-600 border-amber-600 text-white', idle: 'hover:bg-amber-50 hover:text-amber-700' },
              { key: 'excess' as const, label: 'Excess', active: 'bg-indigo-600 border-indigo-600 text-white', idle: 'hover:bg-indigo-50 hover:text-indigo-700' },
              { key: 'rusticated' as const, label: 'Rusticated', active: 'bg-rose-600 border-rose-600 text-white', idle: 'hover:bg-rose-50 hover:text-rose-700' },
              { key: 'paid' as const, label: 'Paid', active: 'bg-emerald-600 border-emerald-600 text-white', idle: 'hover:bg-emerald-50 hover:text-emerald-700' },
            ]).map((pill) => {
              const active = quickFilter === pill.key
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => {
                    const isCur = quickFilter === pill.key
                    setSearchParams(isCur ? {} : { filter: pill.key })
                    setPage(1)
                  }}
                  className={[
                    'h-7 px-2.5 rounded-md border text-[11px] font-semibold transition-colors',
                    active ? pill.active : `bg-background text-muted-foreground ${pill.idle}`,
                  ].join(' ')}
                >
                  {pill.label}
                </button>
              )
            })}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1"
            onClick={() => setFiltersOpen((v) => !v)}
          >
            Filters
            {filtersOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </Button>

          {hasActiveFilters && (
            <button type="button" onClick={clearFilters} className="text-[11px] text-muted-foreground underline underline-offset-2 hover:text-rose-600">
              Clear
            </button>
          )}

          <span className="text-[11px] text-muted-foreground ml-auto tabular-nums">
            {filtered.length} results
          </span>
        </div>

        {filtersOpen && (
          <div className="flex flex-wrap gap-2 border-t pt-2">
            <select
              value={yearFilter}
              onChange={(e) => { setYearFilter(e.target.value); setPage(1) }}
              className="h-8 rounded-md border bg-background px-2 text-xs"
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
              className="h-8 rounded-md border bg-background px-2 text-xs"
            >
              <option value="all">All Status</option>
              <option value="Studying">Studying</option>
              <option value="Rusticated">Rusticated</option>
              <option value="Withdrawn">Withdrawn</option>
              <option value="Passed Out">Passed Out</option>
            </select>
            <select
              value={currencyFilter}
              onChange={(e) => { setCurrencyFilter(e.target.value); setPage(1) }}
              className="h-8 rounded-md border bg-background px-2 text-xs"
            >
              <option value="all">All Currencies</option>
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            {branches.length > 0 && (
              <select
                value={branchFilter}
                onChange={(e) => { setBranchFilter(e.target.value); setPage(1) }}
                className="h-8 rounded-md border bg-background px-2 text-xs max-w-[200px]"
              >
                <option value="all">All Branches</option>
                {branches.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            )}
          </div>
        )}
      </div>

      {/* Mobile cards */}
      <div className="md:hidden space-y-2">
        {paginated.length === 0 ? (
          <Card><CardContent className="p-6 text-center text-sm text-muted-foreground">No students found.</CardContent></Card>
        ) : paginated.map((s) => {
          const sdmDisplay = s.sdmId.replace('rus-sdm-', '')
          const { fixed, received, pending, currency: cur } = listFees(s)
          return (
            <Card key={s.id}>
              <CardContent className="p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link to={`/admin/students/${studentRouteId(s)}`} className="font-semibold text-sm truncate block">{s.name}</Link>
                    <div className="text-[10px] font-mono text-muted-foreground">ID: {sdmDisplay} · {cur}</div>
                  </div>
                  <Badge className="text-[10px] shrink-0">{s.status || 'Studying'}</Badge>
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
                  <div className="rounded bg-muted/40 p-1.5"><div className="text-muted-foreground">Fixed</div><div className="font-bold">{formatStudentAmount(fixed, cur)}</div></div>
                  <div className="rounded bg-emerald-500/5 p-1.5"><div className="text-muted-foreground">Recv</div><div className="font-bold text-emerald-600">{formatStudentAmount(received, cur)}</div></div>
                  <div className="rounded bg-amber-500/5 p-1.5"><div className="text-muted-foreground">Pend</div><div className={`font-bold ${pending < 0 ? 'text-blue-600' : 'text-amber-600'}`}>{formatStudentAmount(pending, cur)}</div></div>
                </div>
                <div className="flex gap-2">
                  <Button asChild variant="outline" size="sm" className="flex-1 h-9"><Link to={`/admin/students/${studentRouteId(s)}`}>View</Link></Button>
                  <Button asChild size="sm" className="flex-1 h-9"><Link to={`/admin/students/${studentRouteId(s)}/fees`}>Fees</Link></Button>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Desktop table — drag horizontally */}
      <Card className="hidden md:flex md:flex-col overflow-hidden flex-1 min-h-0">
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b bg-muted/30 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <MoveHorizontal className="h-3.5 w-3.5" />
            Hold left mouse button and drag to scroll the list left / right
          </span>
          <span className="tabular-nums">{filtered.length} students</span>
        </div>
        <CardContent className="p-0 flex-1 min-h-0">
          <div
            ref={tableRef}
            className="overflow-x-auto overflow-y-auto cursor-grab select-none"
            style={{ height: 'calc(100vh - 210px)', minHeight: '320px' }}
            onMouseDown={onMouseDown}
          >
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm border-b shadow-sm">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-10 text-center text-xs h-9">#</TableHead>
                  <TableHead className="text-xs h-9 sticky left-0 z-[2] bg-background/95 min-w-[180px]">Student</TableHead>
                  <TableHead className="text-xs h-9 whitespace-nowrap">Session</TableHead>
                  <TableHead className="text-xs h-9 whitespace-nowrap">Year</TableHead>
                  <TableHead className="text-xs h-9 whitespace-nowrap">Course</TableHead>
                  <TableHead className="text-xs h-9 whitespace-nowrap">Branch / Counselor</TableHead>
                  <TableHead className="text-xs h-9">Mode</TableHead>
                  <TableHead className="text-xs h-9 text-right text-indigo-600">Fixed</TableHead>
                  <TableHead className="text-xs h-9 text-right text-indigo-600">Received</TableHead>
                  <TableHead className="text-xs h-9 text-right text-indigo-600">Pending</TableHead>
                  <TableHead className="text-xs h-9">Status</TableHead>
                  <TableHead className="w-10 h-9" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginated.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={12} className="h-28 text-center text-muted-foreground text-sm">
                      No students found matching your filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  paginated.map((s, i) => {
                    const globalIdx = (page - 1) * PAGE_SIZE + i
                    const sdmDisplay = s.sdmId.replace('rus-sdm-', '')
                    const { fixed, received, pending, currency: cur } = listFees(s)

                    return (
                      <TableRow key={s.id} className="h-11 hover:bg-muted/40">
                        <TableCell className="text-center text-[11px] text-muted-foreground font-mono py-1.5">
                          {globalIdx + 1}
                        </TableCell>
                        <TableCell className="py-1.5 sticky left-0 z-[1] bg-background/95 group-hover:bg-muted/40 min-w-[180px]">
                          <div className="flex items-center gap-2">
                            <Avatar className="h-7 w-7 shrink-0">
                              <AvatarFallback className="text-[10px] bg-indigo-50 text-indigo-600 font-bold">
                                {getInitials(s.name)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <Link
                                to={`/admin/students/${studentRouteId(s)}`}
                                className="font-semibold text-xs hover:text-primary truncate block"
                                data-no-drag
                              >
                                {s.name}
                              </Link>
                              <span className="font-mono text-[10px] text-muted-foreground">{sdmDisplay}</span>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-xs whitespace-nowrap py-1.5 text-muted-foreground">{s.session}</TableCell>
                        <TableCell className="py-1.5">
                          <span className="text-[10px] font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 px-1.5 py-0.5 rounded">
                            {getYearLabel(s.session)}
                          </span>
                        </TableCell>
                        <TableCell className="py-1.5">
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0">{s.course}</Badge>
                        </TableCell>
                        <TableCell className="py-1.5 text-xs max-w-[140px]">
                          <div className="font-medium truncate">{s.branch || '—'}</div>
                          {s.counsellor && <div className="text-[10px] text-muted-foreground truncate">{s.counsellor}</div>}
                        </TableCell>
                        <TableCell className="py-1.5">
                          <span className="text-[10px] uppercase font-bold tracking-wide text-muted-foreground">
                            {s.packageType === 'one-time' ? 'Package' : 'Yearly'}
                          </span>
                        </TableCell>
                        <TableCell className="text-right text-xs font-mono font-semibold py-1.5 whitespace-nowrap">
                          {formatStudentAmount(fixed, cur)}
                        </TableCell>
                        <TableCell className="text-right text-xs font-mono font-semibold text-emerald-600 py-1.5 whitespace-nowrap">
                          {formatStudentAmount(received, cur)}
                        </TableCell>
                        <TableCell className="text-right text-xs font-mono font-semibold py-1.5 whitespace-nowrap">
                          {pending > 0 ? (
                            <span className="text-amber-600">{formatStudentAmount(pending, cur)}</span>
                          ) : pending < 0 ? (
                            <span className="text-blue-600">{formatStudentAmount(pending, cur)}</span>
                          ) : fixed ? (
                            <span className="text-emerald-600" title="Fully paid">✓</span>
                          ) : '—'}
                        </TableCell>
                        <TableCell className="py-1.5">
                          <Badge
                            className={[
                              'text-[10px] font-bold px-2 py-0 border-0',
                              s.status === 'Rusticated' ? 'bg-rose-500/10 text-rose-600' :
                              s.status === 'Withdrawn' ? 'bg-slate-500/10 text-slate-600' :
                              s.status === 'Passed Out' ? 'bg-blue-500/10 text-blue-600' :
                              'bg-emerald-500/10 text-emerald-600',
                            ].join(' ')}
                          >
                            {s.status || 'Studying'}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-1.5" data-no-drag>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8">
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-40">
                              <DropdownMenuItem asChild>
                                <Link to={`/admin/students/${studentRouteId(s)}`}><Eye className="h-4 w-4 mr-2" /> View</Link>
                              </DropdownMenuItem>
                              <DropdownMenuItem asChild>
                                <Link to={`/admin/students/${studentRouteId(s)}/edit`}><Pencil className="h-4 w-4 mr-2" /> Edit</Link>
                              </DropdownMenuItem>
                              <DropdownMenuItem asChild>
                                <Link to={`/admin/students/${studentRouteId(s)}/fees`}><IndianRupee className="h-4 w-4 mr-2" /> Fees</Link>
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => setDeleteId(s.id)} className="text-destructive">
                                <Trash2 className="h-4 w-4 mr-2" /> Delete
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

      <div className="py-1">
        <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} totalItems={filtered.length} pageSize={PAGE_SIZE} />
      </div>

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
