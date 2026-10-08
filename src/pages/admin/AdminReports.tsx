import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft, Building2, Clock, Database, Equal, FileSpreadsheet, Filter, GraduationCap, Loader2,
  Receipt, Scale, Wallet,
} from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { ExportButtons } from '@/components/common/ExportButtons'
import { Pagination } from '@/components/common/Pagination'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/utils/cn'
import { FEE_COLOR } from '@/utils/feeColors'
import { useUniversities } from '@/context/UniversityContext'
import { useSessions } from '@/context/SessionContext'
import { useStudentStats } from '@/hooks/useStudentStats'
import { apiRequest } from '@/utils/api'
import { formatStudentAmount } from '@/utils/format'
import { convertToUsd } from '@/utils/currencyConversion'
import {
  getAcademicReferenceYear,
  getCurrentAdmissionSessionName,
  getEffectiveYearOfStudy,
  getLastYearAdmissionSessionName,
  getNowInIst,
  formatStudyYearLabel,
  studentMatchesAdmissionSession,
  uniqueAdmissionSessions,
} from '@/utils/academicYear'
import { SESSION_DURATION_YEARS, SESSIONS } from '@/constants'
import { studentListQuery, type StudentListResponse } from '@/types/studentList'
import type { FeeUpdateLog, Student } from '@/types'
import { ISOLATED_UNIVERSITY, isIsolatedUniversityCode } from '@/utils/universityPartition'
import { buildPassoutReportRows, PassoutStudentReportTable } from '@/components/admin/PassoutStudentReportTable'
import { MasterStudentReportTable } from '@/components/admin/MasterStudentReportTable'
import {
  buildMasterStudentRows,
  masterStudentExportRow,
  masterStudentHeaders,
  masterStudentMaxInstallments,
} from '@/utils/masterStudentReport'
import { feeSplitUsd } from '@/utils/feeAddOns'

type ReportId =
  | 'session-university'
  | 'pending-university'
  | 'university-fees'
  | 'university-comparison'
  | 'received-details'
  | 'passout-students'
  | 'master-student-data'

type CompareOp = 'gt' | 'eq' | 'lt'
type CompareField = 'pendingFee' | 'paidFee' | 'totalFee'

type ModeBucket = {
  studentIds: Set<string>
  amountUsd: number
  amountInr: number
  amountEur: number
}

function emptyModeBucket(): ModeBucket {
  return { studentIds: new Set(), amountUsd: 0, amountInr: 0, amountEur: 0 }
}

function normalizeReportPaymentMode(mode?: string | null): ReportPaymentMode {
  const raw = String(mode || '').trim().toLowerCase().replace(/\s+/g, '')
  if (raw === 'quick') return 'Quick'
  if (raw === 'meduhub') return 'Meduhub'
  if (raw === 'direct-u' || raw === 'directu') return 'Direct-U'
  if (raw === 'direct-i' || raw === 'directi') return 'Direct-I'
  if (raw === 'direct-e' || raw === 'directe') return 'Direct-E'
  if (raw === 'other') return 'Other'
  // Legacy / unknown modes roll into Other for this report
  return 'Other'
}

function formatEur(amount: number): string {
  return new Intl.NumberFormat('en-EU', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(amount || 0)
}

/** USD only in reports (INR remains on Fee Update). */
function formatUsdCell(usd: number): string {
  return formatStudentAmount(usd || 0, 'USD')
}

function formatUsdExportWithCount(usd: number, count: number): string {
  return `${formatUsdCell(usd)} (${count} Student${count === 1 ? '' : 's'})`
}

function ReportAmountCell({
  usd,
  count,
  amountClassName,
}: {
  usd: number
  count: number
  amountClassName?: string
}) {
  return (
    <div>
      <div className={`whitespace-nowrap ${amountClassName || ''}`}>{formatUsdCell(usd)}</div>
      <div className="text-[11px] italic text-muted-foreground whitespace-nowrap">
        ({count} Student{count === 1 ? '' : 's'})
      </div>
    </div>
  )
}

function formatModeCountAmount(mode: ReportPaymentMode, bucket: ModeBucket): string {
  const count = bucket.studentIds.size
  let amountLabel = ''
  if (mode === 'Direct-E') {
    amountLabel = formatEur(bucket.amountEur || bucket.amountUsd)
  } else {
    amountLabel = formatUsdCell(bucket.amountUsd)
  }
  return `${count} Students | ${amountLabel}`
}

const REPORT_CARDS: Array<{
  id: ReportId
  title: string
  description: string
  icon: typeof Building2
}> = [
  {
    id: 'university-fees',
    title: 'University-Wise Fees',
    description: 'Per university and session: total due, pending, and received in USD with student counts.',
    icon: Wallet,
  },
  {
    id: 'session-university',
    title: 'Batch-Wise Report (Current vs Last)',
    description: 'University rows with last-year batch pending vs current batch (pending + current fee), in USD.',
    icon: Building2,
  },
  {
    id: 'pending-university',
    title: 'Pending Yearly vs Package',
    description: 'Per university pending: Per Year vs One Time packages, with student counts and totals.',
    icon: Clock,
  },
  {
    id: 'university-comparison',
    title: 'Pending Fee (>, =, or < )',
    description: 'University rows for students matching a fee amount rule, with due, pending, and received breakdown in USD.',
    icon: Scale,
  },
  {
    id: 'received-details',
    title: 'Mode Payment Type',
    description: 'University-wise received amounts by payment mode (Quick, Meduhub, Direct-U/I/E, Other).',
    icon: Receipt,
  },
  {
    id: 'passout-students',
    title: 'Passout Student',
    description: 'Graduated students (6th year fees complete or manually marked). Full payment history and fee updates.',
    icon: GraduationCap,
  },
  {
    id: 'master-student-data',
    title: 'Master Student Data',
    description: 'University-wise and session-wide student fee ledger: hostel room, tuition/mess/admin due · pending · received, installments. Export Excel/CSV.',
    icon: Database,
  },
]

const REPORT_PAYMENT_MODES = ['Quick', 'Meduhub', 'Direct-U', 'Direct-I', 'Direct-E', 'Other'] as const
type ReportPaymentMode = (typeof REPORT_PAYMENT_MODES)[number]

const REPORT_PAYMENT_MODE_HEADERS: Record<ReportPaymentMode, string> = {
  Quick: 'Quick',
  Meduhub: 'Meduhub',
  'Direct-U': 'Direct - U',
  'Direct-I': 'Direct - I',
  'Direct-E': 'Direct - E',
  Other: 'Other',
}

const PAGE_SIZE = 30
const FETCH_PAGE_SIZE = 100
const MAX_FETCH_PAGES = 50
const STUDY_YEARS = [1, 2, 3, 4, 5, 6]

async function fetchAllStudents(params: {
  university?: string
  session?: string
  filter?: string
  includeLedger?: boolean
  excludeUniversity?: string
}): Promise<Student[]> {
  const all: Student[] = []
  for (let page = 1; page <= MAX_FETCH_PAGES; page += 1) {
    const qs = studentListQuery({
      page,
      limit: FETCH_PAGE_SIZE,
      university: params.university,
      excludeUniversity: params.excludeUniversity,
      session: params.session,
      filter: params.filter,
      includeLedger: params.includeLedger,
    })
    const data = await apiRequest<StudentListResponse>(`/api/students${qs}`)
    const items = Array.isArray(data.items) ? data.items : []
    all.push(...items)
    if (all.length >= (Number(data.total) || 0) || items.length === 0) break
  }
  return all
}

function matchesCompare(value: number, op: CompareOp, target: number) {
  if (op === 'gt') return value > target
  if (op === 'lt') return value < target
  return value === target
}

function opLabel(op: CompareOp) {
  if (op === 'gt') return 'Greater than'
  if (op === 'lt') return 'Less than'
  return 'Equal to'
}

function compareFieldLabel(field: CompareField): string {
  if (field === 'pendingFee') return 'Pending Fee'
  if (field === 'paidFee') return 'Received Fee'
  return 'Total Due Fee'
}

function sessionStartYear(session?: string | null): number | null {
  const match = String(session || '').match(/^(\d{4})/)
  return match ? Number(match[1]) : null
}

function addUsd(total: number, amount: number, currency?: string | null): number {
  if (!amount) return total
  return total + convertToUsd(amount, currency)
}

/** USD received on one installment. amountUsd from the mapper is preferred. */
function installmentReceivedUsd(inst: Record<string, unknown>, currency?: string | null): number {
  const amountUsd = Number(inst.amountUsd ?? 0)
  if (amountUsd > 0) return amountUsd
  const amount = Number(inst.amount ?? 0)
  if (amount > 0) return convertToUsd(amount, currency)
  const inrAmount = Number(inst.inrAmount ?? inst.amountInr ?? 0)
  if (inrAmount > 0) return convertToUsd(inrAmount, 'INR')
  return 0
}

function studentReceivedUsd(student: Pick<Student, 'paidFee' | 'currency' | 'tuitionReceived' | 'messReceived' | 'otacReceived' | 'yearFees'>): number {
  const split = feeSplitUsd(student)
  return split.tuitionReceivedUsd + split.messReceivedUsd + split.otacReceivedUsd
}

function isOneTimePackage(student: Pick<Student, 'packageType'>): boolean {
  const raw = String(student.packageType || '').toLowerCase().trim()
  return raw.includes('one') || raw === 'package'
}

export default function AdminReports() {
  const { catalogUniversities: universities } = useUniversities()
  const { sessions } = useSessions()
  const [selectedReport, setSelectedReport] = useState<ReportId | null>(null)

  const [university, setUniversity] = useState('all')
  const [session, setSession] = useState('all')
  const [compareField, setCompareField] = useState<CompareField>('pendingFee')
  const [compareOp, setCompareOp] = useState<CompareOp>('gt')
  const [compareAmount, setCompareAmount] = useState('0')
  const [compareReportSession, setCompareReportSession] = useState('all')
  const [compareReportYear, setCompareReportYear] = useState('all')
  const [page, setPage] = useState(1)

  const [students, setStudents] = useState<Student[]>([])
  const [feeUpdateLogs, setFeeUpdateLogs] = useState<FeeUpdateLog[]>([])
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)

  const { stats, loading: statsLoading } = useStudentStats({
    university,
    session,
    excludeUniversity: ISOLATED_UNIVERSITY.code,
  })

  const selectedMeta = REPORT_CARDS.find((card) => card.id === selectedReport)

  const universityOptions = useMemo(() => {
    const names = new Set<string>([
      ...universities.filter((u) => u.status !== 'inactive').map((u) => u.name),
      ...stats.universities,
    ])
    return Array.from(names)
      .filter((name) => Boolean(name) && !isIsolatedUniversityCode(name))
      .sort((a, b) => a.localeCompare(b))
  }, [universities, stats.universities])

  const sessionOptions = useMemo(() => {
    return uniqueAdmissionSessions(
      sessions.map((s) => s.name),
      SESSIONS.map((s) => s.name),
      stats.sessions,
    )
  }, [sessions, stats.sessions])

  const istNow = useMemo(() => getNowInIst(), [])
  const currentBatchSession = useMemo(
    () => getCurrentAdmissionSessionName(istNow, SESSION_DURATION_YEARS),
    [istNow],
  )
  const lastYearBatchSession = useMemo(
    () => getLastYearAdmissionSessionName(istNow, SESSION_DURATION_YEARS),
    [istNow],
  )
  const currentBatchStart = useMemo(() => getAcademicReferenceYear(istNow), [istNow])
  const lastYearBatchStart = currentBatchStart - 1

  const lastYearColumnHeader = `${lastYearBatchSession} (Last Year Batch)`
  const currentBatchColumnHeader = `${currentBatchSession} (Current Batch)`

  const loadStudentReports = useCallback(async () => {
    if (!selectedReport) return
    if (
      selectedReport !== 'pending-university'
      && selectedReport !== 'university-comparison'
      && selectedReport !== 'session-university'
      && selectedReport !== 'university-fees'
      && selectedReport !== 'received-details'
      && selectedReport !== 'passout-students'
      && selectedReport !== 'master-student-data'
    ) return

    setLoadingDetail(true)
    setDetailError(null)
    try {
      const rows = await fetchAllStudents({
        university,
        excludeUniversity: ISOLATED_UNIVERSITY.code,
        session: selectedReport === 'session-university' || selectedReport === 'university-comparison'
          ? 'all'
          : session,
        filter: selectedReport === 'pending-university'
          ? 'pending'
          : selectedReport === 'passout-students'
            ? 'passed-out'
            : undefined,
        includeLedger: selectedReport === 'received-details'
          || selectedReport === 'passout-students'
          || selectedReport === 'master-student-data',
      })
      setStudents(rows)
      if (selectedReport === 'passout-students') {
        const rawLogs = await apiRequest<Array<Record<string, unknown>>>('/api/fee-update-logs')
        setFeeUpdateLogs(rawLogs.map((log) => ({
          id: String(log._id || log.id || ''),
          studentId: String(log.studentId || ''),
          studentName: String(log.studentName || ''),
          sdmId: String(log.sdmId || ''),
          adminId: log.adminId ? String(log.adminId) : undefined,
          adminEmail: log.adminEmail ? String(log.adminEmail) : undefined,
          adminName: log.adminName ? String(log.adminName) : undefined,
          timestamp: String(log.createdAt || log.timestamp || ''),
          previousValues: log.previousValues as FeeUpdateLog['previousValues'],
          newValues: log.newValues as FeeUpdateLog['newValues'],
          delta: log.delta as FeeUpdateLog['delta'],
          installmentChanges: log.installmentChanges as FeeUpdateLog['installmentChanges'],
        })))
      } else {
        setFeeUpdateLogs([])
      }
    } catch (err: any) {
      setStudents([])
      setDetailError(err?.message || 'Could not load report data.')
    } finally {
      setLoadingDetail(false)
    }
  }, [selectedReport, university, session])

  useEffect(() => {
    setPage(1)
  }, [selectedReport, university, session, compareField, compareOp, compareAmount, compareReportSession, compareReportYear])

  useEffect(() => {
    void loadStudentReports()
  }, [loadStudentReports])

  const sessionUniversityRows = useMemo(() => {
    const byUniversity = new Map<string, {
      university: string
      lastYearPendingUsd: number
      currentYearFeeUsd: number
    }>()

    const ensure = (name: string) => {
      const key = name || 'Unknown'
      let row = byUniversity.get(key)
      if (!row) {
        row = {
          university: key,
          lastYearPendingUsd: 0,
          currentYearFeeUsd: 0,
        }
        byUniversity.set(key, row)
      }
      return row
    }

    for (const student of students) {
      if (university !== 'all' && student.university !== university) continue
      const start = sessionStartYear(student.session)
      if (start == null) continue
      const row = ensure(student.university || 'Unknown')

      if (start === lastYearBatchStart) {
        row.lastYearPendingUsd = addUsd(
          row.lastYearPendingUsd,
          Math.max(0, Number(student.pendingFee || 0)),
          student.currency,
        )
      }
      if (start === currentBatchStart) {
        row.currentYearFeeUsd = addUsd(
          row.currentYearFeeUsd,
          Math.max(0, Number(student.totalFee || 0)),
          student.currency,
        )
      }
    }

    return Array.from(byUniversity.values())
      .map((row) => {
        const currentBatchUsd = row.lastYearPendingUsd + row.currentYearFeeUsd
        return {
          university: row.university,
          lastYearPendingLabel: formatUsdCell(row.lastYearPendingUsd),
          currentBatchLabel: formatUsdCell(currentBatchUsd),
          lastYearPendingUsd: row.lastYearPendingUsd,
          currentBatchUsd,
        }
      })
      .filter((row) => row.lastYearPendingUsd !== 0 || row.currentBatchUsd !== 0)
      .sort((a, b) => a.university.localeCompare(b.university))
  }, [students, university, lastYearBatchStart, currentBatchStart])

  const universityFeeRows = useMemo(() => {
    const aggregateAllSessions = session === 'all'
    const byKey = new Map<string, {
      university: string
      session: string
      totalStudents: number
      paidCount: number
      pendingCount: number
      dueUsd: number
      receivedUsd: number
      pendingUsd: number
      messDueUsd: number
      messReceivedUsd: number
      messPendingUsd: number
      otacDueUsd: number
      otacReceivedUsd: number
      otacPendingUsd: number
    }>()

    const ensure = (name: string, sessionName: string) => {
      const universityName = name || 'Unknown'
      const sessionLabel = aggregateAllSessions ? 'All Sessions' : (sessionName || session || '—')
      const key = aggregateAllSessions ? universityName : `${universityName}::${sessionLabel}`
      let row = byKey.get(key)
      if (!row) {
        row = {
          university: universityName,
          session: sessionLabel,
          totalStudents: 0,
          paidCount: 0,
          pendingCount: 0,
          dueUsd: 0,
          receivedUsd: 0,
          pendingUsd: 0,
          messDueUsd: 0,
          messReceivedUsd: 0,
          messPendingUsd: 0,
          otacDueUsd: 0,
          otacReceivedUsd: 0,
          otacPendingUsd: 0,
        }
        byKey.set(key, row)
      }
      return row
    }

    for (const student of students) {
      if (university !== 'all' && student.university !== university) continue
      if (session !== 'all' && !studentMatchesAdmissionSession(student, session)) continue

      const row = ensure(
        student.university || 'Unknown',
        aggregateAllSessions ? '' : (student.session || '—'),
      )
      const split = feeSplitUsd(student)
      const dueUsd = split.tuitionDueUsd + split.messDueUsd + split.otacDueUsd
      const receivedUsd = split.tuitionReceivedUsd + split.messReceivedUsd + split.otacReceivedUsd
      const pendingFee = Number(student.pendingFee || 0)
      const pendingUsd = pendingFee > 0 ? convertToUsd(pendingFee, student.currency) : 0

      row.totalStudents += 1
      row.dueUsd += dueUsd
      row.receivedUsd += receivedUsd
      row.messDueUsd += split.messDueUsd
      row.messReceivedUsd += split.messReceivedUsd
      row.otacDueUsd += split.otacDueUsd
      row.otacReceivedUsd += split.otacReceivedUsd
      if (pendingFee > 0 && split.messPendingUsd > 0) row.messPendingUsd += split.messPendingUsd
      if (pendingFee > 0 && split.otacPendingUsd > 0) row.otacPendingUsd += split.otacPendingUsd

      if (receivedUsd > 0) {
        row.paidCount += 1
      }
      if (pendingUsd > 0) {
        row.pendingCount += 1
        row.pendingUsd += pendingUsd
      }
    }

    return Array.from(byKey.values())
      .map((row) => ({
        university: row.university,
        session: row.session,
        dueUsd: row.dueUsd,
        dueCount: row.totalStudents,
        receivedUsd: row.receivedUsd,
        receivedCount: row.paidCount,
        pendingUsd: row.pendingUsd,
        pendingCount: row.pendingCount,
        messDueUsd: row.messDueUsd,
        messReceivedUsd: row.messReceivedUsd,
        messPendingUsd: row.messPendingUsd,
        otacDueUsd: row.otacDueUsd,
        otacReceivedUsd: row.otacReceivedUsd,
        otacPendingUsd: row.otacPendingUsd,
        totalStudents: row.totalStudents,
      }))
      .filter((row) => row.totalStudents > 0)
      .sort((a, b) => a.university.localeCompare(b.university))
  }, [students, university, session])

  const pendingRows = useMemo(() => {
    const byUniversitySession = new Map<string, {
      university: string
      session: string
      perYearPendingUsd: number
      oneTimePendingUsd: number
      messPendingUsd: number
      otacPendingUsd: number
    }>()

    const ensure = (name: string, sessionName: string) => {
      const universityName = name || 'Unknown'
      const sessionLabel = sessionName || '—'
      const key = `${universityName}::${sessionLabel}`
      let row = byUniversitySession.get(key)
      if (!row) {
        row = {
          university: universityName,
          session: sessionLabel,
          perYearPendingUsd: 0,
          oneTimePendingUsd: 0,
          messPendingUsd: 0,
          otacPendingUsd: 0,
        }
        byUniversitySession.set(key, row)
      }
      return row
    }

    for (const student of students) {
      if (university !== 'all' && student.university !== university) continue
      if (session !== 'all' && !studentMatchesAdmissionSession(student, session)) continue
      const pending = Number(student.pendingFee || 0)
      if (pending <= 0) continue

      const row = ensure(student.university || 'Unknown', student.session || '—')
      const split = feeSplitUsd(student)
      if (split.messPendingUsd > 0) row.messPendingUsd += split.messPendingUsd
      if (split.otacPendingUsd > 0) row.otacPendingUsd += split.otacPendingUsd

      if (isOneTimePackage(student)) {
        row.oneTimePendingUsd = addUsd(row.oneTimePendingUsd, pending, student.currency)
      } else {
        row.perYearPendingUsd = addUsd(row.perYearPendingUsd, pending, student.currency)
      }
    }

    return Array.from(byUniversitySession.values())
      .map((row) => {
        const totalUsd = row.perYearPendingUsd + row.oneTimePendingUsd
        return {
          university: row.university,
          session: row.session,
          perYearLabel: formatUsdCell(row.perYearPendingUsd),
          oneTimeLabel: formatUsdCell(row.oneTimePendingUsd),
          messPendingLabel: formatUsdCell(row.messPendingUsd),
          otacPendingLabel: formatUsdCell(row.otacPendingUsd),
          totalLabel: formatUsdCell(totalUsd),
          totalUsd,
        }
      })
      .filter((row) => row.totalUsd > 0)
      .sort((a, b) => {
        const byUni = a.university.localeCompare(b.university)
        if (byUni !== 0) return byUni
        return b.session.localeCompare(a.session)
      })
  }, [students, university, session])

  const comparisonRows = useMemo(() => {
    const target = Number(compareAmount)
    const amount = Number.isFinite(target) ? target : 0
    const byUniversity = new Map<string, {
      university: string
      totalCount: number
      billedCount: number
      dueAmountUsd: number
      pendingCount: number
      pendingAmountUsd: number
      paidCount: number
      collectedAmountUsd: number
      messPendingUsd: number
      otacPendingUsd: number
      messReceivedUsd: number
      otacReceivedUsd: number
    }>()

    for (const student of students) {
      if (university !== 'all' && student.university !== university) continue
      if (compareReportSession !== 'all' && !studentMatchesAdmissionSession(student, compareReportSession)) continue
      if (compareReportYear !== 'all' && getEffectiveYearOfStudy(student) !== Number(compareReportYear)) continue

      const compareValue = convertToUsd(Number(student[compareField] || 0), student.currency)
      if (!matchesCompare(compareValue, compareOp, amount)) continue

      const uniName = student.university || 'Unknown'
      let row = byUniversity.get(uniName)
      if (!row) {
        row = {
          university: uniName,
          totalCount: 0,
          billedCount: 0,
          dueAmountUsd: 0,
          pendingCount: 0,
          pendingAmountUsd: 0,
          paidCount: 0,
          collectedAmountUsd: 0,
          messPendingUsd: 0,
          otacPendingUsd: 0,
          messReceivedUsd: 0,
          otacReceivedUsd: 0,
        }
        byUniversity.set(uniName, row)
      }

      row.totalCount += 1
      const split = feeSplitUsd(student)
      const dueUsd = split.tuitionDueUsd + split.messDueUsd + split.otacDueUsd
      const receivedUsd = split.tuitionReceivedUsd + split.messReceivedUsd + split.otacReceivedUsd
      const pendingFee = Number(student.pendingFee || 0)
      const pendingUsd = pendingFee > 0 ? convertToUsd(pendingFee, student.currency) : 0
      if (pendingFee > 0 && split.messPendingUsd > 0) row.messPendingUsd += split.messPendingUsd
      if (pendingFee > 0 && split.otacPendingUsd > 0) row.otacPendingUsd += split.otacPendingUsd
      row.messReceivedUsd += split.messReceivedUsd
      row.otacReceivedUsd += split.otacReceivedUsd

      if (dueUsd > 0) {
        row.billedCount += 1
        row.dueAmountUsd += dueUsd
      }

      if (pendingUsd > 0) {
        row.pendingCount += 1
        row.pendingAmountUsd += pendingUsd
      }
      row.collectedAmountUsd += receivedUsd
      if (receivedUsd > 0) {
        row.paidCount += 1
      }
    }

    return Array.from(byUniversity.values())
      .filter((row) => row.totalCount > 0)
      .sort((a, b) => a.university.localeCompare(b.university))
  }, [students, university, compareReportSession, compareReportYear, compareField, compareOp, compareAmount])

  const comparisonSummary = useMemo(() => {
    let totalCount = 0
    let billedCount = 0
    let dueAmountUsd = 0
    let pendingCount = 0
    let pendingAmountUsd = 0
    let paidCount = 0
    let collectedAmountUsd = 0

    for (const row of comparisonRows) {
      totalCount += row.totalCount
      billedCount += row.billedCount
      dueAmountUsd += row.dueAmountUsd
      pendingCount += row.pendingCount
      pendingAmountUsd += row.pendingAmountUsd
      paidCount += row.paidCount
      collectedAmountUsd += row.collectedAmountUsd
    }

    return {
      totalCount,
      billedCount,
      dueAmountUsd,
      pendingCount,
      pendingAmountUsd,
      pendingAmountLabel: formatUsdCell(pendingAmountUsd),
      paidCount,
      collectedAmountUsd,
      collectedAmountLabel: formatUsdCell(collectedAmountUsd),
    }
  }, [comparisonRows])

  const comparisonExportLeadingRows = useMemo((): Array<Array<string | number | boolean>> => {
    if (selectedReport !== 'university-comparison') return []
    return [
      ['Report Summary'],
      ['Matching Students', comparisonSummary.totalCount],
      ['Total Due Fee', formatUsdExportWithCount(comparisonSummary.dueAmountUsd, comparisonSummary.billedCount)],
      ['Pending Amount', formatUsdExportWithCount(comparisonSummary.pendingAmountUsd, comparisonSummary.pendingCount)],
      ['Received Amount', formatUsdExportWithCount(comparisonSummary.collectedAmountUsd, comparisonSummary.paidCount)],
      ['Filter', `${compareFieldLabel(compareField)} ${opLabel(compareOp).toLowerCase()} ${compareAmount || '0'}`],
      ['Session', compareReportSession === 'all' ? 'All Sessions' : compareReportSession],
      ['Study', compareReportYear === 'all' ? 'All Years' : formatStudyYearLabel(Number(compareReportYear))],
    ]
  }, [selectedReport, comparisonSummary, compareField, compareOp, compareAmount, compareReportSession, compareReportYear])

  const receivedRows = useMemo(() => {
    type UniModes = Record<ReportPaymentMode, ModeBucket>
    const byUniversity = new Map<string, UniModes>()

    const ensure = (name: string): UniModes => {
      const key = name || 'Unknown'
      let row = byUniversity.get(key)
      if (!row) {
        row = {
          Quick: emptyModeBucket(),
          Meduhub: emptyModeBucket(),
          'Direct-U': emptyModeBucket(),
          'Direct-I': emptyModeBucket(),
          'Direct-E': emptyModeBucket(),
          Other: emptyModeBucket(),
        }
        byUniversity.set(key, row)
      }
      return row
    }

    for (const student of students) {
      if (university !== 'all' && student.university !== university) continue
      if (session !== 'all' && !studentMatchesAdmissionSession(student, session)) continue

      const uniName = student.university || 'Unknown'
      const studentKey = String(student.id || student.sdmId || `${uniName}-${student.name}`)
      const paidUsd = studentReceivedUsd(student)
      const ledger = (student.paymentHistory?.length
        ? student.paymentHistory
        : (student as { installments?: Array<Record<string, unknown>> }).installments) as Array<Record<string, unknown>> | undefined

      const modeUsd: Record<ReportPaymentMode, number> = {
        Quick: 0,
        Meduhub: 0,
        'Direct-U': 0,
        'Direct-I': 0,
        'Direct-E': 0,
        Other: 0,
      }
      let directEur = 0

      if (Array.isArray(ledger)) {
        for (const inst of ledger) {
          const status = String(inst.status || 'success').toLowerCase()
          if (status === 'failed') continue
          const mode = normalizeReportPaymentMode(String(inst.mode || ''))
          if (mode === 'Direct-E') {
            directEur += Number(inst.amount || inst.amountUsd || 0)
          } else {
            modeUsd[mode] += installmentReceivedUsd(inst, student.currency)
          }
        }
      }

      const ledgerUsd = REPORT_PAYMENT_MODES
        .filter((mode) => mode !== 'Direct-E')
        .reduce((sum, mode) => sum + modeUsd[mode], 0)

      // Sheet Received is the university-report source of truth. Scale mode
      // amounts to it so INR-as-USD installment rows (common on KSU) don't
      // under-report by ~USD_TO_INR.
      if (paidUsd > 0 && ledgerUsd > 0) {
        const factor = paidUsd / ledgerUsd
        for (const mode of REPORT_PAYMENT_MODES) {
          if (mode === 'Direct-E') continue
          modeUsd[mode] *= factor
        }
      } else if (paidUsd > 0 && ledgerUsd <= 0 && directEur <= 0) {
        modeUsd.Other = paidUsd
      }

      const hasAny = directEur > 0 || REPORT_PAYMENT_MODES.some((mode) => modeUsd[mode] > 0)
      if (!hasAny) continue

      const row = ensure(uniName)
      for (const mode of REPORT_PAYMENT_MODES) {
        if (mode === 'Direct-E') {
          if (directEur <= 0) continue
          row[mode].studentIds.add(studentKey)
          row[mode].amountEur += directEur
          continue
        }
        if (modeUsd[mode] <= 0) continue
        row[mode].studentIds.add(studentKey)
        row[mode].amountUsd += modeUsd[mode]
      }
    }

    return Array.from(byUniversity.entries())
      .map(([uni, modes]) => {
        const usdTotal = REPORT_PAYMENT_MODES
          .filter((mode) => mode !== 'Direct-E')
          .reduce((sum, mode) => sum + modes[mode].amountUsd, 0)
        const studentIds = new Set<string>()
        REPORT_PAYMENT_MODES.forEach((mode) => {
          modes[mode].studentIds.forEach((id) => studentIds.add(id))
        })
        const labels = Object.fromEntries(
          REPORT_PAYMENT_MODES.map((mode) => [mode, formatModeCountAmount(mode, modes[mode])]),
        ) as Record<ReportPaymentMode, string>
        return {
          university: uni,
          ...labels,
          total: formatModeCountAmount('Quick', {
            studentIds,
            amountUsd: usdTotal,
            amountInr: 0,
            amountEur: 0,
          }),
          hasAny: studentIds.size > 0,
        }
      })
      .filter((row) => row.hasAny)
      .sort((a, b) => a.university.localeCompare(b.university))
  }, [students, university, session])

  const passoutRows = useMemo(() => buildPassoutReportRows(students), [students])

  const masterStudentRows = useMemo(() => {
    return buildMasterStudentRows(students.filter((student) => {
      if (university !== 'all' && student.university !== university) return false
      if (session !== 'all' && !studentMatchesAdmissionSession(student, session)) return false
      return true
    }))
  }, [students, university, session])

  const masterStudentInstCount = useMemo(
    () => masterStudentMaxInstallments(masterStudentRows),
    [masterStudentRows],
  )

  const feeLogsByStudent = useMemo(() => {
    const map = new Map<string, FeeUpdateLog[]>()
    for (const log of feeUpdateLogs) {
      const key = String(log.studentId || '')
      if (!key) continue
      const list = map.get(key) || []
      list.push(log)
      map.set(key, list)
    }
    for (const list of map.values()) {
      list.sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)))
    }
    return map
  }, [feeUpdateLogs])

  const activeRows = useMemo(() => {
    if (selectedReport === 'session-university') return sessionUniversityRows
    if (selectedReport === 'university-fees') return universityFeeRows
    if (selectedReport === 'pending-university') return pendingRows
    if (selectedReport === 'university-comparison') return comparisonRows
    if (selectedReport === 'received-details') return receivedRows
    if (selectedReport === 'passout-students') return passoutRows
    if (selectedReport === 'master-student-data') return masterStudentRows
    return []
  }, [
    selectedReport,
    sessionUniversityRows,
    universityFeeRows,
    pendingRows,
    comparisonRows,
    receivedRows,
    passoutRows,
    masterStudentRows,
  ])

  const totalPages = Math.max(1, Math.ceil(activeRows.length / PAGE_SIZE))
  const paginatedRows = useMemo(
    () => activeRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [activeRows, page],
  )

  const exportConfig = useMemo(() => {
    switch (selectedReport) {
      case 'session-university':
        return {
          filename: 'session-wise-university-report',
          headers: ['Session', lastYearColumnHeader, currentBatchColumnHeader],
          transformRow: (row: (typeof sessionUniversityRows)[number]) => [
            row.university,
            row.lastYearPendingLabel,
            row.currentBatchLabel,
          ],
        }
      case 'pending-university':
        return {
          filename: 'pending-list-university-wise',
          headers: [
            'University Names',
            'Session',
            'Per Year',
            'One Time',
            'Total',
            'Mess Pending',
            'Admin Pending',
          ],
          transformRow: (row: (typeof pendingRows)[number]) => [
            row.university,
            row.session,
            row.perYearLabel,
            row.oneTimeLabel,
            row.totalLabel,
            row.messPendingLabel,
            row.otacPendingLabel,
          ],
        }
      case 'university-fees':
        return {
          filename: 'university-wise-fees',
          headers: ['Universities Names', 'Session', 'Total Due Fee', 'Mess Due', 'Admin Due', 'Pending Amount', 'Mess Pending', 'Admin Pending', 'Received Amount', 'Mess Received', 'Admin Received'],
          transformRow: (row: (typeof universityFeeRows)[number]) => [
            row.university,
            row.session,
            formatUsdExportWithCount(row.dueUsd, row.dueCount),
            formatUsdCell(row.messDueUsd),
            formatUsdCell(row.otacDueUsd),
            formatUsdExportWithCount(row.pendingUsd, row.pendingCount),
            formatUsdCell(row.messPendingUsd),
            formatUsdCell(row.otacPendingUsd),
            formatUsdExportWithCount(row.receivedUsd, row.receivedCount),
            formatUsdCell(row.messReceivedUsd),
            formatUsdCell(row.otacReceivedUsd),
          ],
        }
      case 'university-comparison':
        return {
          filename: `university-wise-${compareField}-${compareOp}-${compareAmount || '0'}`,
          headers: [
            'University Name',
            'Session',
            'Study',
            'Total Due Fee',
            'Pending Amount',
            'Received Amount',
            'Mess Pending',
            'Admin Pending',
            'Mess Received',
            'Admin Received',
          ],
          transformRow: (row: (typeof comparisonRows)[number]) => [
            row.university,
            compareReportSession === 'all' ? 'All Sessions' : compareReportSession,
            compareReportYear === 'all' ? 'All Years' : formatStudyYearLabel(Number(compareReportYear)),
            formatUsdExportWithCount(row.dueAmountUsd, row.billedCount),
            formatUsdExportWithCount(row.pendingAmountUsd, row.pendingCount),
            formatUsdExportWithCount(row.collectedAmountUsd, row.paidCount),
            formatUsdCell(row.messPendingUsd),
            formatUsdCell(row.otacPendingUsd),
            formatUsdCell(row.messReceivedUsd),
            formatUsdCell(row.otacReceivedUsd),
          ],
        }
      case 'received-details':
        return {
          filename: 'received-details-report',
          headers: [
            'University Name',
            REPORT_PAYMENT_MODE_HEADERS.Quick,
            REPORT_PAYMENT_MODE_HEADERS.Meduhub,
            REPORT_PAYMENT_MODE_HEADERS['Direct-U'],
            REPORT_PAYMENT_MODE_HEADERS['Direct-I'],
            REPORT_PAYMENT_MODE_HEADERS['Direct-E'],
            REPORT_PAYMENT_MODE_HEADERS.Other,
            'Total Received',
          ],
          transformRow: (row: (typeof receivedRows)[number]) => [
            row.university,
            row.Quick,
            row.Meduhub,
            row['Direct-U'],
            row['Direct-I'],
            row['Direct-E'],
            row.Other,
            row.total,
          ],
        }
      case 'passout-students':
        return {
          filename: 'passout-students-report',
          headers: [
            'Student',
            'SDM ID',
            'University',
            'Session',
            'Year',
            'Total Due (USD)',
            'Pending (USD)',
            'Total Received (USD)',
            'Mess Pending (USD)',
            'Admin Pending (USD)',
            'Mess Received (USD)',
            'Admin Received (USD)',
            'Passout Date',
            'Reason',
            'Marked By',
          ],
          transformRow: (row: (typeof passoutRows)[number]) => {
            const split = feeSplitUsd(row.student)
            return [
              row.name,
              row.sdmId,
              row.university,
              row.session,
              row.yearLabel,
              formatUsdCell(convertToUsd(Number(row.student.totalFee || 0), row.student.currency)),
              formatUsdCell(Math.max(0, convertToUsd(Number(row.student.pendingFee || 0), row.student.currency))),
              formatUsdCell(row.totalPaidUsd),
              formatUsdCell(split.messPendingUsd),
              formatUsdCell(split.otacPendingUsd),
              formatUsdCell(split.messReceivedUsd),
              formatUsdCell(split.otacReceivedUsd),
              row.passoutDate,
              row.reasonLabel,
              row.markedBy,
            ]
          },
        }
      case 'master-student-data':
        return {
          filename: 'master-student-data',
          headers: masterStudentHeaders(masterStudentInstCount),
          transformRow: (row: (typeof masterStudentRows)[number]) =>
            masterStudentExportRow(row, masterStudentInstCount),
        }
      default:
        return { filename: 'report', headers: [] as string[], transformRow: () => [] as Array<string | number> }
    }
  }, [selectedReport, compareField, compareOp, compareAmount, compareReportSession, compareReportYear, lastYearColumnHeader, currentBatchColumnHeader, sessionUniversityRows, pendingRows, universityFeeRows, receivedRows, comparisonRows, passoutRows, masterStudentRows, masterStudentInstCount])

  const busy = statsLoading || loadingDetail

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <Breadcrumb
            items={
              selectedReport
                ? [{ label: 'Report Generation' }, { label: selectedMeta?.title || 'Report' }]
                : [{ label: 'Report Generation' }]
            }
          />
          <h1 className="text-2xl font-bold mt-2">
            {selectedReport ? selectedMeta?.title : 'Report Generation'}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {selectedReport
              ? 'Preview below, then export to CSV or Excel.'
              : 'Select a report card to view and export.'}
          </p>
        </div>
        {selectedReport && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setSelectedReport(null)}>
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              All Reports
            </Button>
            <ExportButtons
              data={activeRows}
              filename={exportConfig.filename}
              headers={exportConfig.headers}
              transformRow={exportConfig.transformRow as (item: any) => Array<string | number | boolean>}
              leadingRows={comparisonExportLeadingRows}
            />
          </div>
        )}
      </div>

      {!selectedReport && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {REPORT_CARDS.map((card) => {
            const Icon = card.icon
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => setSelectedReport(card.id)}
                className={cn(
                  'text-left rounded-xl border bg-card p-5 transition-all',
                  'hover:border-primary/40 hover:shadow-md hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-2 min-w-0">
                    <p className="font-semibold leading-snug">{card.title}</p>
                    <p className="text-sm text-muted-foreground">{card.description}</p>
                  </div>
                  <div className="rounded-xl bg-primary/10 text-primary p-3 shrink-0">
                    <Icon className="h-5 w-5" />
                  </div>
                </div>
                <div className="mt-4 flex items-center gap-1.5 text-xs font-medium text-primary">
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Open Report
                </div>
              </button>
            )
          })}
        </div>
      )}

      {selectedReport && (
        <>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Filter className="h-4 w-4" />
                Report Filters
              </CardTitle>
              <CardDescription>
                Narrow the selected report, then export the full result set.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                  <Label>University</Label>
                  <Select value={university} onValueChange={setUniversity}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Universities</SelectItem>
                      {universityOptions.map((name) => (
                        <SelectItem key={name} value={name}>{name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {selectedReport !== 'received-details'
                  && selectedReport !== 'session-university'
                  && selectedReport !== 'university-comparison' && (
                  <div className="space-y-1.5">
                    <Label>Session</Label>
                    <Select value={session} onValueChange={setSession}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Sessions</SelectItem>
                        {sessionOptions.map((name) => (
                          <SelectItem key={name} value={name}>{name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {selectedReport === 'session-university' && (
                  <div className="sm:col-span-2 lg:col-span-3 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground space-y-1">
                    <p>
                      <span className="font-medium text-foreground">{lastYearColumnHeader}</span>
                      {' — '}last year batch pending fees
                    </p>
                    <p>
                      <span className="font-medium text-foreground">{currentBatchColumnHeader}</span>
                      {' — '}last year pending fee + current year fee
                    </p>
                  </div>
                )}

                {selectedReport === 'pending-university' && (
                  <div className="sm:col-span-2 lg:col-span-3 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground space-y-1">
                    <p><span className="font-medium text-foreground">Session</span> — academic session for each university row</p>
                    <p><span className="font-medium text-foreground">Per Year</span> — pending amount (USD) for yearly package students</p>
                    <p><span className="font-medium text-foreground">One Time</span> — pending amount (USD) for one-time package students</p>
                    <p><span className="font-medium text-foreground">Total</span> — sum of both pending amounts (USD)</p>
                  </div>
                )}

                {selectedReport === 'university-fees' && (
                  <div className="sm:col-span-2 lg:col-span-3 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground space-y-1">
                    <p><span className="font-medium text-foreground">Session</span> — All Sessions sums every session per university; a specific session shows that session only</p>
                    <p><span className="font-medium text-foreground">Total Due Fee</span> — USD due amount with total student count below</p>
                    <p><span className="font-medium text-foreground">Pending Amount</span> — USD pending amount with pending student count below</p>
                    <p><span className="font-medium text-foreground">Received Amount</span> — USD received amount with received student count below</p>
                  </div>
                )}

                {selectedReport === 'received-details' && (
                  <div className="sm:col-span-2 lg:col-span-3 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground space-y-1">
                    <p>Each mode cell shows <span className="font-medium text-foreground">student count | amount received</span> in USD, matching the university Received total.</p>
                    <p>Direct - U / Direct - I / Other amounts shown in USD · Direct - E = EURO</p>
                  </div>
                )}

                {selectedReport === 'university-comparison' && (
                  <div className="sm:col-span-2 lg:col-span-3 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground space-y-1">
                    <p>
                      One row per university for students where{' '}
                      <span className="font-medium text-foreground">{compareFieldLabel(compareField)}</span>{' '}
                      is {opLabel(compareOp).toLowerCase()} {compareAmount || '0'}.
                    </p>
                    <p>Use Session and Study in the table to narrow totals. Amounts are shown in USD.</p>
                  </div>
                )}

                {selectedReport === 'master-student-data' && (
                  <div className="sm:col-span-2 lg:col-span-3 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground space-y-1">
                    <p>
                      Filter by <span className="font-medium text-foreground">University</span> and{' '}
                      <span className="font-medium text-foreground">Session</span>, then export CSV or Excel.
                    </p>
                    <p>
                      Each instalment column shows <span className="font-medium text-foreground">amount, conversion rate, and mode</span>.
                      Extra columns expand automatically up to the last instalment in this result set.
                    </p>
                    <p>
                      After <span className="font-medium text-foreground">Hostel Room</span>, fee columns are
                      Tuition / Mess / Admin Due + Total Due Fees, then Pending, then Received (USD).
                      <span className="font-medium text-foreground"> Payment Mode</span> and{' '}
                      <span className="font-medium text-foreground">Retain By / Office</span> list distinct values from instalments.
                    </p>
                  </div>
                )}

                {selectedReport === 'university-comparison' && (
                  <>
                    <div className="space-y-1.5">
                      <Label>Fee Field</Label>
                      <Select value={compareField} onValueChange={(v) => setCompareField(v as CompareField)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="pendingFee">Pending Fee</SelectItem>
                          <SelectItem value="paidFee">Received Fee</SelectItem>
                          <SelectItem value="totalFee">Total Due Fee</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Condition</Label>
                      <Select value={compareOp} onValueChange={(v) => setCompareOp(v as CompareOp)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="gt">Greater than</SelectItem>
                          <SelectItem value="eq">Equal to</SelectItem>
                          <SelectItem value="lt">Less than</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Amount</Label>
                      <Input
                        type="number"
                        min={0}
                        value={compareAmount}
                        onChange={(e) => setCompareAmount(e.target.value)}
                        placeholder="Enter amount"
                      />
                    </div>
                  </>
                )}
              </div>

              {selectedReport === 'university-comparison' && (
                <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                  <Equal className="h-3.5 w-3.5" />
                  {compareFieldLabel(compareField)} {opLabel(compareOp).toLowerCase()} {compareAmount || '0'}
                  {' · '}
                  {comparisonSummary.totalCount.toLocaleString()} matching student{comparisonSummary.totalCount === 1 ? '' : 's'}
                </p>
              )}
            </CardContent>
          </Card>

          {selectedReport === 'university-comparison' && !busy && comparisonRows.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs uppercase tracking-wider text-muted-foreground font-medium">Matching Students</p>
                  <p className="text-2xl font-bold mt-1">{comparisonSummary.totalCount.toLocaleString()}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className={cn('text-xs uppercase tracking-wider font-medium', FEE_COLOR.total)}>Total Due Fee</p>
                  <ReportAmountCell
                    usd={comparisonSummary.dueAmountUsd}
                    count={comparisonSummary.billedCount}
                    amountClassName={cn('text-sm font-semibold mt-1.5 leading-snug', FEE_COLOR.total)}
                  />
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className={cn('text-xs uppercase tracking-wider font-medium', FEE_COLOR.pending)}>Pending Amount</p>
                  <ReportAmountCell
                    usd={comparisonSummary.pendingAmountUsd}
                    count={comparisonSummary.pendingCount}
                    amountClassName={cn('text-sm font-semibold mt-1.5 leading-snug', FEE_COLOR.pending)}
                  />
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className={cn('text-xs uppercase tracking-wider font-medium', FEE_COLOR.received)}>Received Amount</p>
                  <ReportAmountCell
                    usd={comparisonSummary.collectedAmountUsd}
                    count={comparisonSummary.paidCount}
                    amountClassName={cn('text-sm font-semibold mt-1.5 leading-snug', FEE_COLOR.received)}
                  />
                </CardContent>
              </Card>
            </div>
          )}

          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base">{selectedMeta?.title}</CardTitle>
                <p className="text-xs text-muted-foreground mt-1">
                  {busy ? 'Loading…' : `${activeRows.length.toLocaleString()} record${activeRows.length === 1 ? '' : 's'}`}
                </p>
              </div>
              <Badge variant="outline">{activeRows.length.toLocaleString()} rows</Badge>
            </CardHeader>
            <CardContent className="p-0">
              {busy ? (
                <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Building Report…
                </div>
              ) : detailError ? (
                <div className="py-16 text-center text-sm text-destructive">{detailError}</div>
              ) : activeRows.length === 0 ? (
                <div className="py-16 text-center text-sm text-muted-foreground">
                  No records match this report and filter selection.
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    {selectedReport === 'passout-students' ? (
                      <PassoutStudentReportTable
                        rows={paginatedRows as typeof passoutRows}
                        feeLogsByStudent={feeLogsByStudent}
                      />
                    ) : selectedReport === 'master-student-data' ? (
                      <MasterStudentReportTable
                        rows={paginatedRows as typeof masterStudentRows}
                        maxInstallments={masterStudentInstCount}
                      />
                    ) : (
                    <Table>
                      <TableHeader>
                        {selectedReport === 'session-university' && (
                          <TableRow>
                            <TableHead>Session</TableHead>
                            <TableHead>
                              <div className="font-semibold">{lastYearColumnHeader}</div>
                              <div className="text-[11px] font-normal text-muted-foreground mt-0.5">
                                Last year pending fees
                              </div>
                            </TableHead>
                            <TableHead>
                              <div className="font-semibold">{currentBatchColumnHeader}</div>
                              <div className="text-[11px] font-normal text-muted-foreground mt-0.5">
                                Last year pending + current year fee
                              </div>
                            </TableHead>
                          </TableRow>
                        )}
                        {selectedReport === 'university-fees' && (
                          <TableRow>
                            <TableHead>University Names</TableHead>
                            <TableHead>Session</TableHead>
                            <TableHead className={FEE_COLOR.total}>Total Due Fee</TableHead>
                            <TableHead className={FEE_COLOR.total}>Mess Due</TableHead>
                            <TableHead className={FEE_COLOR.total}>Admin Due</TableHead>
                            <TableHead className={FEE_COLOR.pending}>Pending Amount</TableHead>
                            <TableHead className={FEE_COLOR.pending}>Mess Pending</TableHead>
                            <TableHead className={FEE_COLOR.pending}>Admin Pending</TableHead>
                            <TableHead className={FEE_COLOR.received}>Received Amount</TableHead>
                            <TableHead className={FEE_COLOR.received}>Mess Received</TableHead>
                            <TableHead className={FEE_COLOR.received}>Admin Received</TableHead>
                          </TableRow>
                        )}
                        {selectedReport === 'pending-university' && (
                          <TableRow>
                            <TableHead>
                              <div className="font-semibold">University Names</div>
                            </TableHead>
                            <TableHead>
                              <div className="font-semibold">Session</div>
                            </TableHead>
                            <TableHead>
                              <div className="font-semibold">Per Year</div>
                              <div className="text-[11px] font-normal text-muted-foreground mt-0.5">
                                Pending amount (yearly package)
                              </div>
                            </TableHead>
                            <TableHead>
                              <div className="font-semibold">One Time</div>
                              <div className="text-[11px] font-normal text-muted-foreground mt-0.5">
                                Pending amount (one-time package)
                              </div>
                            </TableHead>
                            <TableHead>
                              <div className="font-semibold">Total</div>
                              <div className="text-[11px] font-normal text-muted-foreground mt-0.5">
                                Total pending amount
                              </div>
                            </TableHead>
                            <TableHead className={FEE_COLOR.pending}>Mess Pending</TableHead>
                            <TableHead className={FEE_COLOR.pending}>Admin Pending</TableHead>
                          </TableRow>
                        )}
                        {selectedReport === 'university-comparison' && (
                          <TableRow className="bg-slate-50/50 dark:bg-slate-900/30">
                            <TableHead className="font-semibold text-slate-700 dark:text-slate-300">University Name</TableHead>
                            <TableHead className="font-semibold text-slate-700 dark:text-slate-300">Session</TableHead>
                            <TableHead className="font-semibold text-slate-700 dark:text-slate-300 text-center">Study</TableHead>
                            <TableHead className={cn('font-semibold text-center', FEE_COLOR.total)}>Total Due Fee</TableHead>
                            <TableHead className={cn('font-semibold text-center', FEE_COLOR.pending)}>Pending Amount</TableHead>
                            <TableHead className={cn('font-semibold', FEE_COLOR.received)}>Received Amount</TableHead>
                          </TableRow>
                        )}
                        {selectedReport === 'received-details' && (
                          <TableRow>
                            <TableHead>University Name</TableHead>
                            {REPORT_PAYMENT_MODES.map((mode) => (
                              <TableHead key={mode}>{REPORT_PAYMENT_MODE_HEADERS[mode]}</TableHead>
                            ))}
                            <TableHead className={cn('font-semibold', FEE_COLOR.received)}>Total Received</TableHead>
                          </TableRow>
                        )}
                      </TableHeader>
                      <TableBody>
                        {selectedReport === 'session-university' && (paginatedRows as typeof sessionUniversityRows).map((row) => (
                          <TableRow key={row.university}>
                            <TableCell className="font-medium">{row.university}</TableCell>
                            <TableCell className="whitespace-nowrap text-red-700 dark:text-red-400">
                              {row.lastYearPendingLabel}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-emerald-700 dark:text-emerald-400">
                              {row.currentBatchLabel}
                            </TableCell>
                          </TableRow>
                        ))}

                        {selectedReport === 'university-fees' && (paginatedRows as typeof universityFeeRows).map((row) => (
                          <TableRow key={`${row.university}-${row.session}`}>
                            <TableCell className="font-medium">{row.university}</TableCell>
                            <TableCell className="whitespace-nowrap text-muted-foreground">{row.session}</TableCell>
                            <TableCell>
                              <ReportAmountCell usd={row.dueUsd} count={row.dueCount} />
                            </TableCell>
                            <TableCell className="whitespace-nowrap">{formatUsdCell(row.messDueUsd)}</TableCell>
                            <TableCell className="whitespace-nowrap">{formatUsdCell(row.otacDueUsd)}</TableCell>
                            <TableCell>
                              <ReportAmountCell
                                usd={row.pendingUsd}
                                count={row.pendingCount}
                                amountClassName="text-red-700 dark:text-red-400"
                              />
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-red-700 dark:text-red-400">{formatUsdCell(row.messPendingUsd)}</TableCell>
                            <TableCell className="whitespace-nowrap text-red-700 dark:text-red-400">{formatUsdCell(row.otacPendingUsd)}</TableCell>
                            <TableCell>
                              <ReportAmountCell
                                usd={row.receivedUsd}
                                count={row.receivedCount}
                                amountClassName="text-emerald-700 dark:text-emerald-400"
                              />
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-emerald-700 dark:text-emerald-400">{formatUsdCell(row.messReceivedUsd)}</TableCell>
                            <TableCell className="whitespace-nowrap text-emerald-700 dark:text-emerald-400">{formatUsdCell(row.otacReceivedUsd)}</TableCell>
                          </TableRow>
                        ))}

                        {selectedReport === 'pending-university' && (paginatedRows as typeof pendingRows).map((row) => (
                          <TableRow key={`${row.university}-${row.session}`}>
                            <TableCell className="font-medium">{row.university}</TableCell>
                            <TableCell className="whitespace-nowrap text-muted-foreground">{row.session}</TableCell>
                            <TableCell className="whitespace-nowrap text-red-700 dark:text-red-400">
                              {row.perYearLabel}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-sky-700 dark:text-sky-400">
                              {row.oneTimeLabel}
                            </TableCell>
                            <TableCell className="whitespace-nowrap font-medium">
                              {row.totalLabel}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-red-700 dark:text-red-400">
                              {row.messPendingLabel}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-red-700 dark:text-red-400">
                              {row.otacPendingLabel}
                            </TableCell>
                          </TableRow>
                        ))}

                        {selectedReport === 'university-comparison' &&
                          (paginatedRows as typeof comparisonRows).map((row) => (
                            <TableRow key={row.university} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/10">
                              <TableCell className="font-semibold text-slate-800 dark:text-slate-200">{row.university}</TableCell>
                              <TableCell className="whitespace-nowrap">
                                <Select
                                  value={compareReportSession}
                                  onValueChange={setCompareReportSession}
                                >
                                  <SelectTrigger
                                    className={cn(
                                      'h-auto w-auto min-w-0 border-0 bg-slate-100 px-2.5 py-1 text-xs font-bold shadow-none',
                                      'rounded-full text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700',
                                      'focus:ring-0 focus:ring-offset-0 [&>svg]:h-3 [&>svg]:w-3 [&>svg]:opacity-70',
                                    )}
                                  >
                                    <SelectValue>
                                      {compareReportSession === 'all' ? 'All Sessions' : compareReportSession}
                                    </SelectValue>
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="all">All Sessions</SelectItem>
                                    {sessionOptions.map((name) => (
                                      <SelectItem key={name} value={name}>{name}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </TableCell>
                              <TableCell className="text-center">
                                <Select
                                  value={compareReportYear}
                                  onValueChange={setCompareReportYear}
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
                                      {compareReportYear === 'all' ? 'All Years' : formatStudyYearLabel(Number(compareReportYear))}
                                    </SelectValue>
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="all">All Years</SelectItem>
                                    {STUDY_YEARS.map((value) => (
                                      <SelectItem key={value} value={String(value)}>{formatStudyYearLabel(value)}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </TableCell>
                              <TableCell>
                                <ReportAmountCell
                                  usd={row.dueAmountUsd}
                                  count={row.billedCount}
                                />
                              </TableCell>
                              <TableCell>
                                <ReportAmountCell
                                  usd={row.pendingAmountUsd}
                                  count={row.pendingCount}
                                  amountClassName="text-red-700 dark:text-red-400"
                                />
                              </TableCell>
                              <TableCell>
                                <ReportAmountCell
                                  usd={row.collectedAmountUsd}
                                  count={row.paidCount}
                                  amountClassName="text-emerald-700 dark:text-emerald-400"
                                />
                              </TableCell>
                            </TableRow>
                          ))}

                        {selectedReport === 'received-details' && (paginatedRows as typeof receivedRows).map((row) => (
                          <TableRow key={row.university}>
                            <TableCell className="font-medium whitespace-nowrap">{row.university}</TableCell>
                            {REPORT_PAYMENT_MODES.map((mode) => (
                              <TableCell key={mode} className="text-xs whitespace-nowrap">
                                {row[mode]}
                              </TableCell>
                            ))}
                            <TableCell className={cn('text-xs whitespace-nowrap font-medium', FEE_COLOR.received)}>
                              {row.total}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    )}
                  </div>
                  {totalPages > 1 && (
                    <div className="p-4 border-t">
                      <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
