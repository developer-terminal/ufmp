import { Fragment, useState, useMemo, useRef, useCallback, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Eye, Pencil, Trash2, IndianRupee, Plus, Filter, Users, CheckCircle2, Clock, AlertOctagon,
  MoreHorizontal, MoveHorizontal, ChevronDown, ChevronUp, Lock, Mail, MessageSquare, MessageCircle, Building2,
} from 'lucide-react'
import { SearchInput } from '@/components/common/SearchInput'
import { Pagination } from '@/components/common/Pagination'
import { StudentExportButton } from '@/components/common/StudentExportButton'
import { StudentImportButtons } from '@/components/admin/StudentImportButtons'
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
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useStudents } from '@/context/StudentContext'
import { useUniversities } from '@/context/UniversityContext'
import { useStudentList } from '@/hooks/useStudentList'
import { useStudentStats } from '@/hooks/useStudentStats'
import { useUniversityPartition } from '@/hooks/useUniversityPartition'
import { ISOLATED_UNIVERSITY, isIsolatedUniversityCode } from '@/utils/universityPartition'
import { useApp } from '@/context/AppContext'
import { apiRequest } from '@/utils/api'
import { getRecordEditState, mapEditRequest, notifyEditRequestsChanged } from '@/utils/editRequests'
import { getInitials, getStudentYearLabel } from '@/utils/format'
import { formatStudentAmountUsd } from '@/utils/currencyConversion'
import { SUPPORTED_CURRENCIES } from '@/utils/feeCalc'
import { listStudentFees } from '@/utils/studentFees'
import { FeeSplitDetail, StudentNameFeeToggle } from '@/components/common/FeeSplitHint'
import { isMongoObjectId, resolveStudentApiKey, studentRouteId } from '@/utils/studentId'
import type { Student, StudentEditRequest } from '@/types'
import { cn } from '@/utils/cn'
import { FEE_COLOR } from '@/utils/feeColors'

const PAGE_SIZE = 30
const NOTIFY_BATCH_LIMIT = 50
const REMINDER_COOLDOWN_MS = 24 * 60 * 60 * 1000

function isRecentlyNotified(student: Pick<Student, 'lastFeeReminderAt'>): boolean {
  if (!student.lastFeeReminderAt) return false
  const at = new Date(student.lastFeeReminderAt).getTime()
  if (Number.isNaN(at)) return false
  return Date.now() - at < REMINDER_COOLDOWN_MS
}

function reminderCooldownLabel(student: Pick<Student, 'lastFeeReminderAt'>): string {
  if (!student.lastFeeReminderAt) return ''
  const at = new Date(student.lastFeeReminderAt).getTime()
  const remainingMs = Math.max(0, REMINDER_COOLDOWN_MS - (Date.now() - at))
  const hours = Math.ceil(remainingMs / (60 * 60 * 1000))
  return hours <= 1 ? 'Notified · ~1h left' : `Notified · ${hours}h left`
}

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
  const { isTsmu, listParams: partitionParams } = useUniversityPartition()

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
    } else if (filter === 'overdue') {
      setQuickFilter('pending')
    } else {
      setQuickFilter(null)
    }
  }, [searchParams])

  const [page, setPage] = useState(1)
  const [expandedFeeId, setExpandedFeeId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [editRequests, setEditRequests] = useState<StudentEditRequest[]>([])
  const [requestingEditId, setRequestingEditId] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [selectAllMode, setSelectAllMode] = useState(false)
  const [selectAllCount, setSelectAllCount] = useState<number | null>(null)
  const [notifyOpen, setNotifyOpen] = useState(false)
  const [notifyEmail, setNotifyEmail] = useState(true)
  const [notifySms, setNotifySms] = useState(false)
  const [notifyWhatsapp, setNotifyWhatsapp] = useState(false)
  const [channelStatus, setChannelStatus] = useState<{ email?: { configured: boolean }; sms?: { configured: boolean }; whatsapp?: { configured: boolean } } | null>(null)
  const [notifyNote, setNotifyNote] = useState('')
  const [notifying, setNotifying] = useState(false)
  const { addToast, logActivity, currentUser, role } = useApp()
  const { cacheStudents } = useStudents()
  const { catalogUniversities: universities } = useUniversities()
  const [debouncedSearch, setDebouncedSearch] = useState('')

  const loadEditRequests = useCallback(async () => {
    try {
      const data = await apiRequest<Record<string, unknown>[]>('/api/edit-requests')
      setEditRequests((Array.isArray(data) ? data : []).map(mapEditRequest))
    } catch {
      setEditRequests([])
    }
  }, [])

  useEffect(() => {
    void loadEditRequests()
  }, [loadEditRequests])

  const getEditState = useCallback((student: Student) => {
    return getRecordEditState(editRequests, student, currentUser?.id, role)
  }, [editRequests, currentUser?.id, role])

  const handleRequestEdit = async (student: Student) => {
    setRequestingEditId(student.id)
    try {
      await apiRequest('/api/edit-requests', {
        method: 'POST',
        body: JSON.stringify({
          studentId: student.id,
          studentName: student.name,
          sdmId: student.sdmId,
        }),
      })
      await loadEditRequests()
      notifyEditRequestsChanged()
      addToast({
        title: 'Edit request sent',
        description: 'Super Admin must approve before you can edit this student.',
        variant: 'success',
      })
    } catch (err: any) {
      addToast({
        title: 'Request failed',
        description: err.message || 'Could not raise edit request.',
        variant: 'error',
      })
      await loadEditRequests()
    } finally {
      setRequestingEditId(null)
    }
  }

  const listParams = {
    page,
    limit: PAGE_SIZE,
    q: debouncedSearch,
    university: isTsmu ? (partitionParams.university || 'TSMU') : (filterUniversity || 'all'),
    excludeUniversity: isTsmu ? undefined : partitionParams.excludeUniversity,
    session: filterSession || 'all',
    year: yearFilter,
    branch: branchFilter,
    status: statusFilter,
    currency: currencyFilter,
    filter: quickFilter || undefined,
  }
  const { items: paginated, total, loading, error: loadError, refresh: refreshStudents } = useStudentList(listParams)
  const { stats: serverStats } = useStudentStats(listParams)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 300)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    cacheStudents(paginated)
  }, [paginated, cacheStudents])

  const branches = serverStats.branches

  const universityOptions = useMemo(() => {
    const names = Array.from(new Set([
      ...universities.filter((u) => u.status !== 'inactive').map((u) => u.name),
      ...serverStats.universities,
    ].filter(Boolean))).sort((a, b) => a.localeCompare(b))
    if (isTsmu) {
      return names.filter((name) => isIsolatedUniversityCode(name) || name.toLowerCase().includes('tver'))
    }
    return names.filter((name) => !isIsolatedUniversityCode(name))
  }, [universities, serverStats.universities, isTsmu])

  const setUniversityFilter = (value: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      if (value === 'all') next.delete('university')
      else next.set('university', value)
      return next
    })
    setPage(1)
    setSelectedIds(new Set())
    setSelectAllMode(false)
    setSelectAllCount(null)
  }

  const totalPages = Math.ceil(total / PAGE_SIZE) || 1
  const selectedCount = selectedIds.size
  const selectableOnPage = paginated.filter((s) => !isRecentlyNotified(s))
  const allFilteredSelected = selectableOnPage.length > 0 && selectableOnPage.every((s) => selectedIds.has(s.id))
  const pageSelected = selectableOnPage.length > 0 && selectableOnPage.every((s) => selectedIds.has(s.id))

  useEffect(() => {
    // Drop selections that no longer match current filter results
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev
      const allowed = new Set(paginated.map((s) => s.id))
      const next = new Set([...prev].filter((id) => allowed.has(id)))
      return next.size === prev.size ? prev : next
    })
  }, [paginated])

  const toggleOne = (id: string, checked: boolean) => {
    const student = paginated.find((s) => s.id === id)
    if (checked && student && isRecentlyNotified(student)) {
      addToast({
        title: 'Already notified',
        description: 'This student was reminded within the last 24 hours. Try again after the cooldown.',
        variant: 'warning',
      })
      return
    }
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (checked) {
        if (next.size >= NOTIFY_BATCH_LIMIT && !next.has(id)) {
          addToast({
            title: 'Selection limit',
            description: `You can select at most ${NOTIFY_BATCH_LIMIT} students to notify at a time.`,
            variant: 'warning',
          })
          return prev
        }
        next.add(id)
      } else {
        next.delete(id)
      }
      return next
    })
    if (!checked) {
      setSelectAllMode(false)
      setSelectAllCount(null)
    }
  }

  const togglePage = (checked: boolean) => {
    setSelectAllMode(false)
    setSelectAllCount(null)
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (!checked) {
        paginated.forEach((s) => next.delete(s.id))
        return next
      }
      for (const s of paginated) {
        if (isRecentlyNotified(s)) continue
        if (next.size >= NOTIFY_BATCH_LIMIT) break
        next.add(s.id)
      }
      if (next.size >= NOTIFY_BATCH_LIMIT) {
        addToast({
          title: 'Selection limit',
          description: `Selected up to ${NOTIFY_BATCH_LIMIT} students (skipping recently notified).`,
          variant: 'info',
        })
      }
      return next
    })
  }

  const selectAllFiltered = () => {
    setSelectAllMode(false)
    setSelectAllCount(null)
    const next = new Set<string>()
    for (const s of paginated) {
      if (isRecentlyNotified(s)) continue
      if (next.size >= NOTIFY_BATCH_LIMIT) break
      next.add(s.id)
    }
    setSelectedIds(next)
    if (paginated.filter((s) => !isRecentlyNotified(s)).length > NOTIFY_BATCH_LIMIT) {
      addToast({
        title: 'Selection limit',
        description: `Selected the first ${NOTIFY_BATCH_LIMIT} eligible students on this page.`,
        variant: 'info',
      })
    }
  }

  useEffect(() => {
    apiRequest<any>('/api/notify/channels').then(setChannelStatus).catch(() => {})
  }, [])

  const fetchSelectAllCount = useCallback(async () => {
    try {
      const result = await apiRequest<{ count: number }>('/api/students/notify-count', {
        method: 'POST',
        body: JSON.stringify({ filterParams: listParams }),
      })
      setSelectAllCount(Math.min(result.count, NOTIFY_BATCH_LIMIT))
    } catch { setSelectAllCount(null) }
  }, [listParams])

  const handleSelectAll = useCallback(() => {
    // Cap at 50 eligible (not in 24h cooldown) from current page + flag select-all for API
    const next = new Set<string>()
    for (const s of paginated) {
      if (isRecentlyNotified(s)) continue
      if (next.size >= NOTIFY_BATCH_LIMIT) break
      next.add(s.id)
    }
    setSelectedIds(next)
    setSelectAllMode(true)
    void fetchSelectAllCount()
    addToast({
      title: 'Batch capped at 50',
      description: 'Notify sends at most 50 students per batch and skips anyone reminded in the last 24 hours.',
      variant: 'info',
    })
  }, [paginated, fetchSelectAllCount, addToast])

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set())
    setSelectAllMode(false)
    setSelectAllCount(null)
  }, [])

  const selectedPendingCount = useMemo(
    () => paginated.filter((s) => selectedIds.has(s.id) && listStudentFees(s).pending > 0).length,
    [paginated, selectedIds],
  )

  const handleNotify = async () => {
    if (selectedCount === 0) return
    if (!notifyEmail && !notifySms && !notifyWhatsapp) {
      addToast({ title: 'Choose channel', description: 'Select Email, SMS, and/or WhatsApp.', variant: 'warning' })
      return
    }
    if (!selectAllMode && selectedCount > NOTIFY_BATCH_LIMIT) {
      addToast({
        title: 'Selection limit',
        description: `Select at most ${NOTIFY_BATCH_LIMIT} students.`,
        variant: 'warning',
      })
      return
    }
    setNotifying(true)
    try {
      const channels = [
        ...(notifyEmail ? ['email'] : []),
        ...(notifySms ? ['sms'] : []),
        ...(notifyWhatsapp ? ['whatsapp'] : []),
      ]
      const result = await apiRequest<{
        sent: number
        failed: number
        skipped: number
        matched: number
        cooldownSkipped?: number
        smtpConfigured?: boolean
        whatsappConfigured?: boolean
        smsConfigured?: boolean
        message?: string
      }>('/api/students/notify', {
        method: 'POST',
        body: JSON.stringify({
          ...(selectAllMode
            ? { selectAll: true, filterParams: listParams }
            : { studentIds: [...selectedIds] }),
          channels,
          note: notifyNote.trim() || undefined,
        }),
      })

      const cooldownNote = result.cooldownSkipped
        ? ` (${result.cooldownSkipped} skipped — already notified in 24h)`
        : ''
      addToast({
        title: 'Notify complete',
        description: result.message
          || `Matched ${result.matched}: ${result.sent} sent, ${result.failed} failed, ${result.skipped} skipped${cooldownNote}.`,
        variant: result.matched > 0 || result.sent > 0 ? 'success' : 'warning',
      })
      if (result.smtpConfigured === false && notifyEmail) {
        addToast({
          title: 'SMTP not configured',
          description: 'Set SMTP_* values in .env to send real emails.',
          variant: 'error',
        })
      }
      if (result.whatsappConfigured === false && notifyWhatsapp) {
        addToast({
          title: 'WhatsApp not configured',
          description: 'Set WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID in .env to send WhatsApp messages.',
          variant: 'error',
        })
      }
      setNotifyOpen(false)
      clearSelection()
      await refreshStudents()
    } catch (err: any) {
      addToast({
        title: 'Notify failed',
        description: err.message || 'Could not send notifications.',
        variant: 'error',
      })
    } finally {
      setNotifying(false)
    }
  }

  const stats = {
    total: serverStats.totalStudents,
    paid: serverStats.paidCount,
    pending: serverStats.pendingCount,
    rusticated: serverStats.rusticatedCount || 0,
  }

  const handleDelete = async () => {
    if (!deleteId) return
    const target = paginated.find((s) => s.id === deleteId)
    const apiKey = target && isMongoObjectId(target.id)
      ? target.id
      : target
        ? resolveStudentApiKey(target, deleteId)
        : deleteId
    try {
      await apiRequest(`/api/students/${encodeURIComponent(apiKey)}`, { method: 'DELETE' })
      await refreshStudents()
      await logActivity('DELETE_STUDENT', `Deleted student: ${target?.name || deleteId} (${target?.sdmId || ''})`)
      addToast({ title: 'Student deleted', description: 'Student record removed.', variant: 'success' })
    } catch (err: unknown) {
      addToast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Could not delete student from server.',
        variant: 'error',
      })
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
    setDebouncedSearch('')
    setYearFilter('all')
    setStatusFilter('all')
    setBranchFilter('all')
    setCurrencyFilter('all')
    setSearchParams({})
    setPage(1)
  }

  const applySearch = useCallback(() => {
    const next = search.trim()
    setPage(1)
    if (next === debouncedSearch) {
      void refreshStudents()
      return
    }
    setDebouncedSearch(next)
  }, [search, debouncedSearch, refreshStudents])

  return (
    <div className="flex flex-col gap-2.5 -mt-1">
      {/* Compact toolbar */}
      <div className="flex flex-wrap items-center gap-2 justify-between">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <h1 className="text-lg font-bold tracking-tight shrink-0">
            {isTsmu ? 'Tver Students' : 'Students'}
          </h1>
          <div className="flex items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 font-semibold">
              <Users className="h-3 w-3" /> {stats.total}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 font-semibold">
              <CheckCircle2 className="h-3 w-3" /> {stats.paid} received
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-red-500/10 text-red-700 dark:text-red-300 px-2 py-0.5 font-semibold">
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
          {selectedCount > 0 && (
            <div className="flex items-center gap-1.5 mr-1">
              <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
                {selectAllMode ? `Up to ${selectAllCount ?? NOTIFY_BATCH_LIMIT} with dues (max ${NOTIFY_BATCH_LIMIT})` : `${selectedCount}/${NOTIFY_BATCH_LIMIT} selected`}
              </span>
              <Button
                size="sm"
                className="h-8"
                onClick={() => setNotifyOpen(true)}
              >
                <Mail className="h-3.5 w-3.5 mr-1" /> Notify
              </Button>
              <Button size="sm" variant="ghost" className="h-8 px-2" onClick={clearSelection}>
                Clear
              </Button>
            </div>
          )}
          <StudentExportButton params={listParams} filename="student-records.csv" />
          <StudentImportButtons onImported={() => void refreshStudents()} />
          <Button asChild size="sm" className="h-8">
            <Link to={isTsmu ? `/admin/tsmu/students/add?university=${encodeURIComponent(ISOLATED_UNIVERSITY.name)}` : '/admin/students/add'}>
              <Plus className="h-3.5 w-3.5 mr-1" /> Add
            </Link>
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

      {/* University filter — narrow list before other filters (large total student count) */}
      <div className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
        <div className="flex items-center gap-2 shrink-0">
          <Building2 className="h-4 w-4 text-primary" />
          <Label className="text-xs font-semibold uppercase tracking-wider whitespace-nowrap">University</Label>
        </div>
        {isTsmu ? (
          <p className="text-sm font-medium py-1.5">{ISOLATED_UNIVERSITY.name}</p>
        ) : (
          <Select value={filterUniversity || 'all'} onValueChange={setUniversityFilter}>
            <SelectTrigger className="h-9 w-full sm:w-[min(420px,100%)] bg-background text-sm font-medium">
              <SelectValue placeholder="Select university" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All universities (excluding Tver)</SelectItem>
              {universityOptions.map((name) => (
                <SelectItem key={name} value={name}>{name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {!filterUniversity && !isTsmu ? (
          <p className="text-[11px] text-muted-foreground sm:ml-auto">
          </p>
        ) : (
          <p className="text-[11px] text-muted-foreground sm:ml-auto tabular-nums">
            Showing <span className="font-semibold text-foreground">{isTsmu ? ISOLATED_UNIVERSITY.name : filterUniversity}</span> · {total.toLocaleString()} students
          </p>
        )}
      </div>

      {/* Search + quick filters + toggle */}
      <div className="flex flex-col gap-2 rounded-lg border bg-card px-2.5 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <form
            className="flex flex-1 min-w-[240px] max-w-md items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              applySearch()
            }}
          >
            <SearchInput
              value={search}
              onChange={(v) => { setSearch(v); setPage(1) }}
              placeholder="Search by student name or SDM ID…"
              className="min-w-0 flex-1"
            />
            <Button type="submit" variant="default" size="sm" className="h-10 shrink-0 px-3">
              Search
            </Button>
          </form>

          <div className="flex flex-wrap items-center gap-1">
            {([
              { key: 'pending' as const, label: 'Pending', active: 'bg-amber-600 border-amber-600 text-white', idle: 'hover:bg-amber-50 hover:text-amber-700' },
              { key: 'excess' as const, label: 'Excess', active: 'bg-indigo-600 border-indigo-600 text-white', idle: 'hover:bg-indigo-50 hover:text-indigo-700' },
              { key: 'rusticated' as const, label: 'Rusticated', active: 'bg-rose-600 border-rose-600 text-white', idle: 'hover:bg-rose-50 hover:text-rose-700' },
              { key: 'paid' as const, label: 'Received', active: 'bg-emerald-600 border-emerald-600 text-white', idle: 'hover:bg-emerald-50 hover:text-emerald-700' },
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
            className="h-7 gap-1.5 px-2.5"
            onClick={() => setFiltersOpen((v) => !v)}
          >
            <Filter className="h-3.5 w-3.5" />
            Filters
            {filtersOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </Button>

          {hasActiveFilters && (
            <button type="button" onClick={clearFilters} className="text-[11px] text-muted-foreground underline underline-offset-2 hover:text-rose-600">
              Clear
            </button>
          )}

          <span className="text-[11px] text-muted-foreground ml-auto tabular-nums">
            {total} results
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
              <option value="1">1st Year</option>
              <option value="2">2nd Year</option>
              <option value="3">3rd Year</option>
              <option value="4">4th Year</option>
              <option value="5">5th Year</option>
              <option value="6">6th Year</option>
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
        {paginated.length > 0 && (
          <div className="flex items-center justify-between text-[11px] px-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="font-semibold text-indigo-600"
                onClick={() => (allFilteredSelected ? clearSelection() : selectAllFiltered())}
              >
                {allFilteredSelected ? 'Clear selection' : `Select this page (${paginated.length})`}
              </button>
              {allFilteredSelected && total > paginated.length && !selectAllMode && (
                <button type="button" className="font-semibold text-amber-600" onClick={handleSelectAll}>
                  All {total}
                </button>
              )}
            </div>
            {selectedCount > 0 && <span className="text-muted-foreground">{selectedCount} selected</span>}
          </div>
        )}
        {paginated.length === 0 ? (
          <Card><CardContent className="p-6 text-center text-sm text-muted-foreground">No students found.</CardContent></Card>
        ) : paginated.map((s) => {
          const sdmDisplay = s.sdmId.replace('rus-sdm-', '')
          const fees = listStudentFees(s, { tsmu: isTsmu })
          const { fixedUsd, receivedUsd, pendingUsd, pending, excessUsd, currency: cur, formatAmount, fixed, received, excess } = fees
          const money = (usd: number, native: number) => (isTsmu ? formatAmount(native) : formatStudentAmountUsd(usd, 'USD'))
          const recentlyNotified = isRecentlyNotified(s)
          const expanded = expandedFeeId === s.id
          return (
            <Card
              key={s.id}
              className={cn(
                selectedIds.has(s.id) && 'border-indigo-400',
                recentlyNotified && 'border-emerald-400 bg-emerald-50/80 dark:bg-emerald-950/30',
              )}
            >
              <CardContent className="p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <Checkbox
                      className="mt-1"
                      checked={selectedIds.has(s.id)}
                      disabled={recentlyNotified && !selectedIds.has(s.id)}
                      onCheckedChange={(v) => toggleOne(s.id, v === true)}
                      aria-label={`Select ${s.name}`}
                    />
                    <div className="min-w-0">
                      <StudentNameFeeToggle
                        name={s.name}
                        expanded={expanded}
                        onToggle={() => setExpandedFeeId(expanded ? null : s.id)}
                        className="text-sm"
                      />
                      <div className="text-[10px] font-mono text-muted-foreground">
                        ID: {sdmDisplay} · {cur}{cur !== 'USD' ? ' → USD' : ''}
                      </div>
                      {recentlyNotified && (
                        <Badge variant="success" className="mt-1 text-[9px] px-1.5 py-0">{reminderCooldownLabel(s)}</Badge>
                      )}
                    </div>
                  </div>
                  <Badge className="text-[10px] shrink-0">{s.status || 'Studying'}</Badge>
                </div>
                <div className="grid grid-cols-4 gap-1.5 text-center text-[11px]">
                  <div className="rounded bg-blue-500/5 p-1.5">
                    <div className={FEE_COLOR.total}>Total Due</div>
                    <div className={cn('font-bold', FEE_COLOR.total)}>{money(fixedUsd, fixed)}</div>
                  </div>
                  <div className="rounded bg-red-500/5 p-1.5">
                    <div className={FEE_COLOR.pending}>Pend</div>
                    <div className={cn('font-bold', FEE_COLOR.pending)}>{pending > 0 ? money(pendingUsd, pending) : '—'}</div>
                  </div>
                  <div className="rounded bg-emerald-500/5 p-1.5">
                    <div className={FEE_COLOR.received}>Recv</div>
                    <div className={cn('font-bold', FEE_COLOR.received)}>{money(receivedUsd, received)}</div>
                  </div>
                  <div className="rounded bg-sky-500/5 p-1.5"><div className={FEE_COLOR.excess}>Excess</div><div className={cn('font-bold', FEE_COLOR.excess)}>{excessUsd > 0 || excess > 0 ? money(excessUsd, excess) : '—'}</div></div>
                </div>
                {expanded && <FeeSplitDetail student={s} />}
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
          <div className="flex items-center gap-2">
            {paginated.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="font-semibold text-indigo-600 hover:underline"
                  onClick={() => (allFilteredSelected ? clearSelection() : selectAllFiltered())}
                >
                  {allFilteredSelected ? 'Clear selection' : `Select this page (${paginated.length})`}
                </button>
                {allFilteredSelected && total > paginated.length && !selectAllMode && (
                  <button
                    type="button"
                    className="font-semibold text-amber-600 hover:underline"
                    onClick={handleSelectAll}
                  >
                    Select all matching (max {NOTIFY_BATCH_LIMIT})
                  </button>
                )}
                {selectAllMode && (
                  <span className="text-emerald-600 font-semibold">
                    All matching capped at {selectAllCount ?? NOTIFY_BATCH_LIMIT} (skips 24h cooldown)
                  </span>
                )}
              </div>
            )}
            <span className="tabular-nums">{total} students</span>
          </div>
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
                  <TableHead className="w-10 text-center text-xs h-9" data-no-drag>
                    <Checkbox
                      checked={pageSelected}
                      onCheckedChange={(v) => togglePage(v === true)}
                      aria-label="Select page"
                    />
                  </TableHead>
                  <TableHead className="w-10 text-center text-xs h-9">#</TableHead>
                  <TableHead className="text-xs h-9 sticky left-0 z-[2] bg-background/95 min-w-[180px]">
                    Student
                    <div className="text-[10px] font-normal text-muted-foreground">Click name for T/M/O</div>
                  </TableHead>
                  <TableHead className="text-xs h-9 whitespace-nowrap">Session</TableHead>
                  <TableHead className="text-xs h-9 whitespace-nowrap">Year</TableHead>
                  <TableHead className="text-xs h-9 whitespace-nowrap">Branch / Counselor</TableHead>
                  <TableHead className="text-xs h-9">Mode</TableHead>
                  <TableHead className={cn('text-xs h-9 text-right', FEE_COLOR.total)}>Total Due</TableHead>
                  <TableHead className={cn('text-xs h-9 text-right', FEE_COLOR.pending)}>Pending</TableHead>
                  <TableHead className={cn('text-xs h-9 text-right', FEE_COLOR.received)}>Received</TableHead>
                  <TableHead className={cn('text-xs h-9 text-right', FEE_COLOR.excess)}>Excess</TableHead>
                  <TableHead className="text-xs h-9">Status</TableHead>
                  <TableHead className="w-10 h-9" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginated.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={13} className="h-28 text-center text-muted-foreground text-sm">
                      No students found matching your filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  paginated.map((s, i) => {
                    const globalIdx = (page - 1) * PAGE_SIZE + i
                    const sdmDisplay = s.sdmId.replace('rus-sdm-', '')
                    const fees = listStudentFees(s, { tsmu: isTsmu })
                    const { fixed, fixedUsd, receivedUsd, pendingUsd, pending, excessUsd, received, excess, formatAmount } = fees
                    const money = (usd: number, native: number) => (isTsmu ? formatAmount(native) : formatStudentAmountUsd(usd, 'USD'))
                    const recentlyNotified = isRecentlyNotified(s)
                    const expanded = expandedFeeId === s.id

                    return (
                      <Fragment key={s.id}>
                      <TableRow
                        className={cn(
                          'hover:bg-muted/40',
                          recentlyNotified && 'bg-emerald-50/90 hover:bg-emerald-50 dark:bg-emerald-950/25 dark:hover:bg-emerald-950/40',
                          selectedIds.has(s.id) && !recentlyNotified && 'bg-indigo-50/50 dark:bg-indigo-950/20',
                        )}
                      >
                        <TableCell className="text-center py-1.5" data-no-drag>
                          <Checkbox
                            checked={selectedIds.has(s.id)}
                            disabled={recentlyNotified && !selectedIds.has(s.id)}
                            onCheckedChange={(v) => toggleOne(s.id, v === true)}
                            aria-label={`Select ${s.name}`}
                          />
                        </TableCell>
                        <TableCell className="text-center text-[11px] text-muted-foreground font-mono py-1.5">
                          {globalIdx + 1}
                        </TableCell>
                        <TableCell className={cn(
                          'py-1.5 sticky left-0 z-[1] min-w-[180px]',
                          recentlyNotified
                            ? 'bg-emerald-50/95 dark:bg-emerald-950/40'
                            : 'bg-background/95 group-hover:bg-muted/40',
                        )}>
                          <div className="flex items-center gap-2">
                            <Avatar className="h-7 w-7 shrink-0">
                              <AvatarFallback className="text-[10px] bg-indigo-50 text-indigo-600 font-bold">
                                {getInitials(s.name)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <StudentNameFeeToggle
                                name={s.name}
                                expanded={expanded}
                                onToggle={() => setExpandedFeeId(expanded ? null : s.id)}
                                className="text-xs"
                              />
                              <span className="font-mono text-[10px] text-muted-foreground">{sdmDisplay}</span>
                              {recentlyNotified && (
                                <div className="text-[9px] font-semibold text-emerald-700 dark:text-emerald-400">
                                  {reminderCooldownLabel(s)}
                                </div>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-xs whitespace-nowrap py-1.5 text-muted-foreground">{s.session}</TableCell>
                        <TableCell className="py-1.5">
                          <span className="text-[10px] font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 px-1.5 py-0.5 rounded">
                            {getStudentYearLabel(s)}
                          </span>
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
                        <TableCell className={cn('text-right text-xs font-mono font-semibold py-1.5 whitespace-nowrap', FEE_COLOR.total)}>
                          {money(fixedUsd, fixed)}
                        </TableCell>
                        <TableCell className="text-right text-xs font-mono font-semibold py-1.5 whitespace-nowrap">
                          {pending > 0 ? (
                            <div className={FEE_COLOR.pending}>{money(pendingUsd, pending)}</div>
                          ) : fixed ? (
                            <span className={FEE_COLOR.received} title="Fully received">✓</span>
                          ) : '—'}
                        </TableCell>
                        <TableCell className={cn('text-right text-xs font-mono font-semibold py-1.5 whitespace-nowrap', FEE_COLOR.received)}>
                          {money(receivedUsd, received)}
                        </TableCell>
                        <TableCell className={cn('text-right text-xs font-mono font-semibold py-1.5 whitespace-nowrap', FEE_COLOR.excess)}>
                          {excessUsd > 0 || excess > 0 ? money(excessUsd, excess) : '—'}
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
                            <DropdownMenuContent align="end" className="w-48">
                              <DropdownMenuItem asChild>
                                <Link to={`/admin/students/${studentRouteId(s)}`}><Eye className="h-4 w-4 mr-2" /> View</Link>
                              </DropdownMenuItem>
                              {getEditState(s) === 'approved' ? (
                                <DropdownMenuItem asChild>
                                  <Link to={`/admin/students/${studentRouteId(s)}/edit`}>
                                    <Pencil className="h-4 w-4 mr-2" /> Edit
                                  </Link>
                                </DropdownMenuItem>
                              ) : getEditState(s) === 'pending' ? (
                                <DropdownMenuItem disabled className="opacity-60 cursor-not-allowed">
                                  <Lock className="h-4 w-4 mr-2" /> Edit Requested
                                </DropdownMenuItem>
                              ) : (
                                <DropdownMenuItem
                                  disabled={requestingEditId === s.id}
                                  onClick={() => void handleRequestEdit(s)}
                                  className="text-amber-700 dark:text-amber-400"
                                >
                                  <Lock className="h-4 w-4 mr-2" /> Request Edit
                                </DropdownMenuItem>
                              )}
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
                      {expanded && (
                        <TableRow className="bg-muted/30 hover:bg-muted/30">
                          <TableCell colSpan={13} className="py-2 pl-16">
                            <FeeSplitDetail student={s} />
                          </TableCell>
                        </TableRow>
                      )}
                      </Fragment>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <div className="py-1">
        <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} totalItems={total} pageSize={PAGE_SIZE} />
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

      <Dialog open={notifyOpen} onOpenChange={setNotifyOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mail className="h-5 w-5 text-indigo-500" />
              Notify Selected Students
            </DialogTitle>
            <DialogDescription>
              Send pending-fee reminders to {selectedCount} selected student{selectedCount === 1 ? '' : 's'}
              {selectedPendingCount < selectedCount ? ` (${selectedPendingCount} with pending dues)` : ''}.
              Max {NOTIFY_BATCH_LIMIT} per batch. Students reminded in the last 24 hours are skipped and shown in green.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="space-y-2">
              <Label>Channels</Label>
              <div className="flex flex-wrap gap-4">
                <label className="inline-flex items-center gap-2 text-sm">
                  <Checkbox checked={notifyEmail} onCheckedChange={(v) => setNotifyEmail(v === true)} />
                  <Mail className="h-4 w-4" /> Email
                  {channelStatus?.email && !channelStatus.email.configured && (
                    <span className="text-[10px] text-amber-600 font-semibold">Not configured</span>
                  )}
                </label>
                <label className={`inline-flex items-center gap-2 text-sm ${channelStatus?.sms?.configured ? '' : 'text-muted-foreground'}`}>
                  <Checkbox
                    checked={notifySms}
                    onCheckedChange={(v) => setNotifySms(v === true)}
                    disabled={!channelStatus?.sms?.configured}
                  />
                  <MessageSquare className="h-4 w-4" /> SMS
                  {!channelStatus?.sms?.configured && (
                    <span className="text-[10px] uppercase tracking-wide text-amber-600">Not configured</span>
                  )}
                </label>
                <label className="inline-flex items-center gap-2 text-sm">
                  <Checkbox checked={notifyWhatsapp} onCheckedChange={(v) => setNotifyWhatsapp(v === true)} />
                  <MessageCircle className="h-4 w-4 text-emerald-600" /> WhatsApp
                  {channelStatus?.whatsapp && !channelStatus.whatsapp.configured && (
                    <span className="text-[10px] text-amber-600 font-semibold">Not configured</span>
                  )}
                </label>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Optional note</Label>
              <Textarea
                value={notifyNote}
                onChange={(e) => setNotifyNote(e.target.value)}
                placeholder="e.g. Please clear dues before month end."
                rows={3}
                maxLength={500}
              />
            </div>

            <div className="rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground space-y-1">
              <p>Each message includes student name, SDM ID, year of study, and pending fee amount.</p>
              <p>Email requires SMTP settings in <code>.env</code> (<code>SMTP_HOST</code>, <code>SMTP_USER</code>, <code>SMTP_PASS</code>, <code>SMTP_FROM</code>).</p>
              <p>WhatsApp is sent to the student’s phone. Set <code>WHATSAPP_TOKEN</code> and <code>WHATSAPP_PHONE_NUMBER_ID</code> in <code>.env</code> to send.</p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setNotifyOpen(false)} disabled={notifying}>Cancel</Button>
            <Button onClick={() => void handleNotify()} disabled={notifying || selectedCount === 0}>
              {notifying ? 'Sending…' : `Send to ${selectedCount}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
