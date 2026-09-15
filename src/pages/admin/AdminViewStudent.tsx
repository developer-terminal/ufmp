import { useEffect, useState } from 'react'
import { useParams, Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Pencil,
  User,
  Building,
  Receipt,
  Calendar,
  CreditCard,
  Shield,
  AlertTriangle,
  FileImage,
  Loader2,
  Lock,
  GraduationCap,
  AlertOctagon,
} from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { SecureFileLink } from '@/components/common/SecureFileLink'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { useStudents } from '@/context/StudentContext'
import { useApp } from '@/context/AppContext'
import { studentRouteId, resolveStudentApiKey } from '@/utils/studentId'
import {
  formatCurrency,
  formatUSD,
  formatDate,
  getInitials,
  maskPassport,
  displayText,
  DEFAULT_EXCHANGE_RATE,
  formatStudentAmount,
  getStudentYearLabel,
} from '@/utils/format'
import { StatusBadge } from '@/components/common/StatusBadge'
import { apiRequest } from '@/utils/api'
import { normalizeCurrency } from '@/utils/feeCalc'
import { formatStudentAmountUsd, convertToUsd } from '@/utils/currencyConversion'
import { listStudentFees } from '@/utils/studentFees'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Student, YearFeeRecord } from '@/types'
import { appliedToLabel, retainByLabel } from '@/utils/feeAddOns'

function fmtFee(v: number | undefined | null, allowNegative = false): string {
  if (v === undefined || v === null) return '—'
  if (!allowNegative && v === 0) return '$0'
  if (v < 0) return `+$${Math.abs(v).toLocaleString()}`
  return formatUSD(v)
}

function feeColor(v: number | undefined | null, type: 'paid' | 'pending') {
  if (type === 'pending' && v != null && v < 0) return 'text-blue-600'
  if (type === 'paid') return 'text-emerald-600'
  return 'text-amber-600'
}

function YearFeeCell({
  value,
  type,
  currency,
}: {
  value?: number
  type: 'paid' | 'pending' | 'fixed'
  currency: string
}) {
  const usd = convertToUsd(Number(value || 0), currency)
  const color = type === 'fixed' ? '' : feeColor(value, type === 'paid' ? 'paid' : 'pending')
  return (
    <span className={`font-semibold text-sm ${color}`}>
      {fmtFee(usd, type === 'pending')}
    </span>
  )
}

export default function AdminViewStudent() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { getStudentById, refreshStudents } = useStudents()
  const { addToast, role } = useApp()
  const isUniversityView = role === 'university'
  const studentsBase = isUniversityView ? '/university/students' : '/admin/students'
  const contextStudent = id ? getStudentById(id) : undefined
  const [liveStudent, setLiveStudent] = useState<Student | null>(null)
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [editState, setEditState] = useState<'locked' | 'pending' | 'approved'>('locked')
  const [requestingEdit, setRequestingEdit] = useState(false)
  const [yearDialogOpen, setYearDialogOpen] = useState(false)
  const [manualYear, setManualYear] = useState('1')
  const [yearReason, setYearReason] = useState('Failed / backlog — hold in current year')
  const [savingYear, setSavingYear] = useState(false)
  const [markingPassout, setMarkingPassout] = useState(false)
  const [markingStatus, setMarkingStatus] = useState<string | null>(null)
  const defaultTab = searchParams.get('tab') || 'profile'

  const student = liveStudent || contextStudent

  useEffect(() => {
    if (!student || isUniversityView) return
    const ids = new Set([student.id, studentRouteId(student)].filter(Boolean))
    apiRequest<Record<string, unknown>[]>('/api/edit-requests')
      .then((data) => {
        const rows = (Array.isArray(data) ? data : []).map((doc) => ({
          studentId: String(doc.studentId || ''),
          status: String(doc.status || ''),
          requestType: String(doc.requestType || 'student-edit'),
        }))
        const forStudent = rows.filter((r) => ids.has(r.studentId) && r.requestType !== 'fee-totals')
        if (forStudent.some((r) => r.status === 'approved')) setEditState('approved')
        else if (forStudent.some((r) => r.status === 'pending')) setEditState('pending')
        else setEditState('locked')
      })
      .catch(() => setEditState('locked'))
  }, [student?.id, student?.sdmId, isUniversityView])

  const handleRequestEdit = async () => {
    if (!student) return
    setRequestingEdit(true)
    try {
      await apiRequest('/api/edit-requests', {
        method: 'POST',
        body: JSON.stringify({
          studentId: student.id,
          studentName: student.name,
          sdmId: student.sdmId,
        }),
      })
      setEditState('pending')
      addToast({
        title: 'Edit request sent',
        description: 'Super Admin must approve before you can edit this student.',
        variant: 'success',
      })
    } catch (err: any) {
      addToast({ title: 'Request failed', description: err.message || 'Could not raise edit request.', variant: 'error' })
    } finally {
      setRequestingEdit(false)
    }
  }

  const openYearDialog = () => {
    if (!student) return
    setManualYear(String(student.currentYearOfStudy || student.enrollmentYearOfStudy || 1))
    setYearReason(student.yearManualReason || 'Failed / backlog — hold in current year')
    setYearDialogOpen(true)
  }

  const handleMarkPassout = async () => {
    if (!student) return
    const confirmed = window.confirm(
      `Mark ${student.name} as Passed Out?\n\nTheir full record (payments and fee updates) will appear in Reports → Passout Student, and they will leave the active student list.`,
    )
    if (!confirmed) return
    setMarkingPassout(true)
    try {
      const updated = await apiRequest<Student>(
        `/api/students/${encodeURIComponent(resolveStudentApiKey(student, student.id))}/passout`,
        { method: 'PATCH' },
      )
      setLiveStudent(updated)
      await refreshStudents()
      addToast({
        title: 'Marked as Passed Out',
        description: 'Student moved to the Passout Student report.',
        variant: 'success',
      })
    } catch (err: any) {
      addToast({
        title: 'Passout failed',
        description: err?.message || 'Could not mark student as passout.',
        variant: 'error',
      })
    } finally {
      setMarkingPassout(false)
    }
  }

  const handleMarkStatus = async (status: 'Rusticated' | 'Studying') => {
    if (!student) return
    const messages: Record<typeof status, string> = {
      Rusticated: `Mark ${student.name} as Rusticated?\n\nThey will be excluded from the dashboard total student count.`,
      Studying: `Restore ${student.name} to Studying?\n\nThey will be included in the dashboard total student count again.`,
    }
    const confirmed = window.confirm(messages[status])
    if (!confirmed) return
    setMarkingStatus(status)
    try {
      const updated = await apiRequest<Student>(
        `/api/students/${encodeURIComponent(resolveStudentApiKey(student, student.id))}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        },
      )
      setLiveStudent(updated)
      await refreshStudents()
      addToast({
        title: `Marked as ${status}`,
        description: `${student.name} is now ${status}.`,
        variant: 'success',
      })
    } catch (err: any) {
      addToast({
        title: 'Status update failed',
        description: err?.message || 'Could not update student status.',
        variant: 'error',
      })
    } finally {
      setMarkingStatus(null)
    }
  }

  const saveManualYear = async () => {
    if (!student) return
    const confirmed = window.confirm(
      `ALERT: You are manually changing ${student.name}'s year of study.\n\n` +
      `This is intended for FAIL / BACKLOG cases and will STOP automatic +1 advancement after 10 August until you resume auto year.\n\n` +
      `If the new year is higher than the current year, university fee for that year will be added to Fixed and Pending.\n\n` +
      `Continue?`,
    )
    if (!confirmed) return

    setSavingYear(true)
    try {
      const apiKey = resolveStudentApiKey(student, id)
      const updated = await apiRequest<Student>(`/api/students/${encodeURIComponent(apiKey)}/year`, {
        method: 'PATCH',
        body: JSON.stringify({
          year: Number(manualYear),
          reason: yearReason.trim() || 'Manual year adjustment (fail/back)',
          sdmId: student.sdmId,
        }),
      })
      setLiveStudent(updated)
      await refreshStudents()
      setYearDialogOpen(false)
      addToast({
        title: 'Year updated',
        description: `${student.name} set to ${getStudentYearLabel(updated)}. Auto progression is frozen.`,
        variant: 'success',
      })
    } catch (err: any) {
      addToast({ title: 'Year update failed', description: err.message || 'Could not update year.', variant: 'error' })
    } finally {
      setSavingYear(false)
    }
  }

  const resumeAutoYear = async () => {
    if (!student) return
    const confirmed = window.confirm(
      `Resume automatic year progression for ${student.name}?\n\n` +
      `Their year will follow the Aug 10 rollover rule again.`,
    )
    if (!confirmed) return

    setSavingYear(true)
    try {
      const apiKey = resolveStudentApiKey(student, id)
      const updated = await apiRequest<Student>(`/api/students/${encodeURIComponent(apiKey)}/year`, {
        method: 'PATCH',
        body: JSON.stringify({ clearOverride: true, sdmId: student.sdmId }),
      })
      setLiveStudent(updated)
      await refreshStudents()
      addToast({
        title: 'Auto year resumed',
        description: `${student.name} is now on ${getStudentYearLabel(updated)}.`,
        variant: 'success',
      })
    } catch (err: any) {
      addToast({ title: 'Failed', description: err.message || 'Could not resume auto year.', variant: 'error' })
    } finally {
      setSavingYear(false)
    }
  }

  useEffect(() => {
    if (!id) {
      setLoading(false)
      return
    }
    const token = localStorage.getItem('feeflow-token')
    if (!token) {
      setLoading(false)
      setFetchError('Not authenticated')
      return
    }

    const apiKey = contextStudent
      ? resolveStudentApiKey(contextStudent, id)
      : id.replace(/^rus-sdm-/i, '')

    setLoading(true)
    setFetchError(null)
    apiRequest<Student>(`/api/students/${encodeURIComponent(apiKey)}`)
      .then((data) => {
        setLiveStudent(data)
        void refreshStudents()
      })
      .catch((err: Error) => {
        setFetchError(err.message || 'Student not found')
        if (!contextStudent) setLiveStudent(null)
      })
      .finally(() => setLoading(false))
  }, [id, contextStudent?.id, contextStudent?.sdmId])

  if (loading && !student) {
    return (
      <div className="flex items-center justify-center p-16 text-muted-foreground gap-2">
        <Loader2 className="h-5 w-5 animate-spin" />
        Loading student…
      </div>
    )
  }

  if (!student) {
    return (
      <div className="space-y-6">
        <Breadcrumb items={[{ label: 'Students', href: studentsBase }, { label: 'View Student' }]} />
        <Card className="flex flex-col items-center justify-center p-12 text-center">
          <AlertTriangle className="h-12 w-12 text-destructive mb-4" />
          <h2 className="text-xl font-semibold">Student Not Found</h2>
          <p className="text-muted-foreground mt-1 max-w-md">
            {fetchError || `We couldn't find a student with ID "${id}". The record may have been merged after a data re-import — open the student from the list using their SDM ID.`}
          </p>
          <Button className="mt-4" onClick={() => navigate(studentsBase)}>
            Back to Student List
          </Button>
        </Card>
      </div>
    )
  }

  const currency = normalizeCurrency(student.currency)
  const fees = listStudentFees(student)
  const paidPercentage = fees.fixedUsd > 0
    ? Math.min(100, Math.round((fees.receivedUsd / fees.fixedUsd) * 100))
    : 0
  const proofs = (student.paymentHistory || []).filter((p) => p.receiptUrl)
  const yearFees = (student.yearFees || []) as YearFeeRecord[]

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" asChild>
            <Link to={studentsBase}><ArrowLeft className="h-4 w-4" /></Link>
          </Button>
          <div>
            <Breadcrumb items={[{ label: 'Students', href: studentsBase }, { label: student.name }]} />
            <h1 className="text-2xl font-bold mt-1">Student Details</h1>
          </div>
        </div>
        {isUniversityView ? (
          <Badge variant="secondary" className="w-fit">View only</Badge>
        ) : (
          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" onClick={openYearDialog}>
              <GraduationCap className="h-4 w-4 mr-2" /> Change Year
            </Button>
            {student.status !== 'Passed Out' ? (
              <>
                {student.status !== 'Rusticated' ? (
                  <Button
                    variant="outline"
                    className="border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    disabled={markingStatus != null}
                    onClick={() => void handleMarkStatus('Rusticated')}
                  >
                    <AlertOctagon className="h-4 w-4 mr-2" />
                    {markingStatus === 'Rusticated' ? 'Marking…' : 'Mark Rusticated'}
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    disabled={markingStatus != null}
                    onClick={() => void handleMarkStatus('Studying')}
                  >
                    <GraduationCap className="h-4 w-4 mr-2" />
                    {markingStatus === 'Studying' ? 'Restoring…' : 'Mark Studying'}
                  </Button>
                )}
                {student.status !== 'Rusticated' && student.status !== 'Withdrawn' ? (
                  <Button
                    variant="outline"
                    disabled={markingPassout}
                    onClick={() => void handleMarkPassout()}
                  >
                    <GraduationCap className="h-4 w-4 mr-2" />
                    {markingPassout ? 'Marking…' : 'Mark Passout'}
                  </Button>
                ) : null}
              </>
            ) : null}
            <Button variant="outline" asChild>
              <Link to={`/admin/students/${studentRouteId(student)}/fees`}><CreditCard className="h-4 w-4 mr-2" /> Update Fee</Link>
            </Button>
            {editState === 'approved' ? (
              <Button asChild>
                <Link to={`/admin/students/${studentRouteId(student)}/edit`}><Pencil className="h-4 w-4 mr-2" /> Edit Student</Link>
              </Button>
            ) : (
              <Button
                variant="secondary"
                disabled={editState === 'pending' || requestingEdit}
                onClick={() => void handleRequestEdit()}
              >
                <Lock className="h-4 w-4 mr-2" />
                {editState === 'pending' ? 'Edit Requested' : 'Request Edit'}
              </Button>
            )}
          </div>
        )}
      </div>

      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <Avatar className="h-16 w-16">
                <AvatarFallback className="text-xl bg-primary/10 text-primary">{getInitials(student.name)}</AvatarFallback>
              </Avatar>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xl font-bold">{student.name}</h2>
                  <Badge variant={
                    student.status === 'Passed Out' ? 'default'
                      : student.status === 'Rusticated' ? 'destructive'
                        : student.status === 'Withdrawn' ? 'secondary'
                          : student.status === 'active' || student.status === 'Studying' ? 'success'
                            : 'secondary'
                  }>
                    {student.status}
                  </Badge>
                  {student.passedOutAt && (
                    <Badge variant="outline" className="text-[10px]">
                      Passout {formatDate(student.passedOutAt)}
                      {student.passoutReason === 'auto' ? ' · Auto' : ' · Manual'}
                    </Badge>
                  )}
                  <StatusBadge status={student.paymentStatus} />
                  <Badge variant="outline">{currency}</Badge>
                </div>
                <p className="text-sm font-mono text-muted-foreground mt-0.5">{student.sdmId}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Year: <span className="font-semibold text-foreground">{getStudentYearLabel(student)}</span>
                  {student.yearManualOverride ? (
                    <Badge className="ml-2 bg-amber-500/15 text-amber-700 dark:text-amber-400 border-0 text-[10px]">Manual Hold</Badge>
                  ) : null}
                  {' | '}
                  Session: <span className="font-semibold text-foreground">{student.session}</span>
                </p>
                {(student.branch || student.counsellor) && (
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {student.branch && <>Branch: <span className="font-semibold text-foreground">{student.branch}</span></>}
                    {student.branch && student.counsellor && ' · '}
                    {student.counsellor && <>Counsellor: <span className="font-semibold text-foreground">{student.counsellor}</span></>}
                  </p>
                )}
              </div>
            </div>

            <div className="w-full md:w-72 space-y-3">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-blue-500/10 p-2">
                  <div className="text-[10px] uppercase text-blue-700 dark:text-blue-400">Total Due</div>
                  <div className="font-bold text-sm text-blue-700 dark:text-blue-400">{formatStudentAmountUsd(fees.fixedUsd, 'USD')}</div>
                </div>
                <div className="rounded-lg bg-emerald-500/10 p-2">
                  <div className="text-[10px] uppercase text-emerald-700 dark:text-emerald-400">Received</div>
                  <div className="font-bold text-sm text-emerald-700 dark:text-emerald-400">{formatStudentAmountUsd(fees.receivedUsd, 'USD')}</div>
                </div>
                <div className="rounded-lg bg-red-500/10 p-2">
                  <div className="text-[10px] uppercase text-red-700 dark:text-red-400">Pending</div>
                  <div className="font-bold text-sm text-red-700 dark:text-red-400">{formatStudentAmountUsd(fees.pendingUsd, 'USD')}</div>
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-medium">
                  <span>Fee Progress</span>
                  <span className="text-primary font-bold">{paidPercentage}% Received</span>
                </div>
                <div className="h-2 w-full bg-secondary rounded-full overflow-hidden">
                  <div className="h-full bg-primary" style={{ width: `${Math.max(0, paidPercentage)}%` }} />
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue={defaultTab}>
        <TabsList className="flex flex-wrap h-auto gap-1">
          <TabsTrigger value="profile"><User className="h-4 w-4 mr-1.5" /> Profile</TabsTrigger>
          <TabsTrigger value="academic"><Building className="h-4 w-4 mr-1.5" /> Academic</TabsTrigger>
          <TabsTrigger value="fees"><Receipt className="h-4 w-4 mr-1.5" /> Fee Structure</TabsTrigger>
          <TabsTrigger value="docs"><Shield className="h-4 w-4 mr-1.5" /> Documents</TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="mt-6 space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Personal Information</CardTitle></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 text-sm">
              <div><span className="text-muted-foreground">Email</span><p className="font-medium">{displayText(student.email)}</p></div>
              <div><span className="text-muted-foreground">Phone</span><p className="font-medium">{displayText(student.phone || student.contactNumber)}</p></div>
              <div><span className="text-muted-foreground">Passport</span><p className="font-medium font-mono">{maskPassport(student.passportNumber)}</p></div>
              <div><span className="text-muted-foreground">Guardian</span><p className="font-medium">{displayText(student.guardianName || student.fatherName)}</p></div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="academic" className="mt-6 space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <CardTitle className="text-base">Academic Details</CardTitle>
              {!isUniversityView ? (
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={openYearDialog}>Change Year</Button>
                  {student.yearManualOverride ? (
                    <Button size="sm" variant="secondary" disabled={savingYear} onClick={() => void resumeAutoYear()}>
                      Resume Auto Year
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 text-sm">
              <div><span className="text-muted-foreground">University</span><p className="font-medium">{student.university}</p></div>
              <div>
                <span className="text-muted-foreground">Current Year of Study</span>
                <p className="font-medium">{getStudentYearLabel(student)}</p>
                {student.yearManualOverride ? (
                  <p className="text-[11px] text-amber-600 mt-1">
                    Manual override active{student.yearManualReason ? `: ${student.yearManualReason}` : ''}. Auto +1 after 10 Aug is paused.
                  </p>
                ) : (
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Auto-advances +1 after every 10 August, and university fee for the new year is added to Fixed / Pending.
                  </p>
                )}
              </div>
              <div><span className="text-muted-foreground">Session</span><p className="font-medium">{student.session}</p></div>
              <div><span className="text-muted-foreground">Branch</span><p className="font-medium">{displayText(student.branch || student.branchName)}</p></div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="fees" className="mt-6 space-y-6">
          {/* Fee summary strip */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="border-l-4 border-l-primary">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Fixed Fee</p>
                <p className="text-2xl font-bold mt-1">{formatStudentAmountUsd(fees.fixedUsd, 'USD')}</p>
              </CardContent>
            </Card>
            <Card className="border-l-4 border-l-emerald-500">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Received</p>
                <p className="text-2xl font-bold mt-1 text-emerald-600">{formatStudentAmountUsd(fees.receivedUsd, 'USD')}</p>
              </CardContent>
            </Card>
            <Card className="border-l-4 border-l-amber-500">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Pending</p>
                <p className="text-2xl font-bold mt-1 text-amber-600">
                  {fees.pending > 0 ? formatStudentAmountUsd(fees.pendingUsd, 'USD') : formatStudentAmountUsd(0, 'USD')}
                </p>
              </CardContent>
            </Card>
            <Card className="border-l-4 border-l-sky-500">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Excess</p>
                <p className="text-2xl font-bold mt-1 text-sky-700">
                  {fees.excess > 0 ? formatStudentAmountUsd(fees.excessUsd, 'USD') : formatStudentAmountUsd(0, 'USD')}
                </p>
                {fees.excess > 0 && (
                  <p className="text-[11px] text-sky-700 mt-1">Overpayment above due</p>
                )}
              </CardContent>
            </Card>
          </div>

          {(student.messOptedIn || student.otacOptedIn || (student.messCharges || 0) > 0 || (student.otac || 0) > 0) && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Mess and Admin record</CardTitle>
                <CardDescription>Due / received / pending for add-on fees. Edit on Update Fee.</CardDescription>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Component</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Due</TableHead>
                      <TableHead className="text-right">Received</TableHead>
                      <TableHead className="text-right">Pending</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow>
                      <TableCell className="font-medium">Mess</TableCell>
                      <TableCell>{student.messOptedIn || (student.messCharges || 0) > 0 ? 'On' : 'Off'}</TableCell>
                      <TableCell className="text-right">{formatStudentAmount(student.messCharges || 0, currency)}</TableCell>
                      <TableCell className="text-right text-emerald-600">{formatStudentAmount(student.messReceived || 0, currency)}</TableCell>
                      <TableCell className="text-right text-amber-600">{formatStudentAmount(student.messPending || 0, currency)}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="font-medium">Admin</TableCell>
                      <TableCell>{student.otacOptedIn || (student.otac || 0) > 0 ? 'On' : 'Off'}</TableCell>
                      <TableCell className="text-right">{formatStudentAmount(student.otac || 0, currency)}</TableCell>
                      <TableCell className="text-right text-emerald-600">{formatStudentAmount(student.otacReceived || 0, currency)}</TableCell>
                      <TableCell className="text-right text-amber-600">{formatStudentAmount(student.otacPending || 0, currency)}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {/* Year-wise structure */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Year-wise Fee Structure</CardTitle>
              <CardDescription>Fixed / received / pending by academic year</CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {yearFees.length === 0 ? (
                <div className="p-6 text-sm text-muted-foreground text-center">
                  No year-wise breakdown stored. Totals above reflect the current fee structure.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Academic Year</TableHead>
                      <TableHead className="text-right">Tuition Fixed</TableHead>
                      <TableHead className="text-right">Received</TableHead>
                      <TableHead className="text-right">Pending</TableHead>
                      <TableHead className="text-right">Combined Fixed</TableHead>
                      <TableHead className="text-right">Combined Recv</TableHead>
                      <TableHead className="text-right">Combined Pending</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {yearFees.map((yf, idx) => (
                      <TableRow key={`${yf.academicYear}-${idx}`}>
                        <TableCell className="font-medium">{yf.academicYear || `Year ${idx + 1}`}</TableCell>
                        <TableCell className="text-right"><YearFeeCell value={yf.tuitionFixed} type="fixed" currency={currency} /></TableCell>
                        <TableCell className="text-right"><YearFeeCell value={yf.tuitionReceived} type="paid" currency={currency} /></TableCell>
                        <TableCell className="text-right"><YearFeeCell value={yf.tuitionPending} type="pending" currency={currency} /></TableCell>
                        <TableCell className="text-right"><YearFeeCell value={yf.combinedFixed} type="fixed" currency={currency} /></TableCell>
                        <TableCell className="text-right"><YearFeeCell value={yf.combinedReceived} type="paid" currency={currency} /></TableCell>
                        <TableCell className="text-right"><YearFeeCell value={yf.combinedPending} type="pending" currency={currency} /></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Installment ledger + proofs */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Installment & Proof History</CardTitle>
                  <CardDescription>
                    Complete payment ledger with exchange rates and attached receipts
                  </CardDescription>
                </div>
                <div className="flex gap-2">
                  <Badge variant="outline">{student.paymentHistory?.length || 0} installments</Badge>
                  <Badge variant="secondary">{proofs.length} proofs</Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {!student.paymentHistory?.length ? (
                <div className="p-8 text-center text-muted-foreground text-sm">
                  No installment history yet. Use <strong>Update Fee</strong> to add payments and attach proof.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>#</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-center">Rate</TableHead>
                      <TableHead className="text-right">Amount (USD)</TableHead>
                      <TableHead>Applied to</TableHead>
                      <TableHead>Mode</TableHead>
                      <TableHead>Retain By</TableHead>
                      <TableHead className="text-center">Proof</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Remark</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {student.paymentHistory.map((pay, idx) => {
                      const rate = Number(pay.exchangeRate || pay.rate || DEFAULT_EXCHANGE_RATE)
                      const rawAmount = Number(pay.amount || 0)
                      const storedUsd = Number(pay.amountUsd || 0)
                      const inrLike = rate > 20 && (
                        Math.max(rawAmount, storedUsd) >= 100000
                        || (Math.max(rawAmount, storedUsd) >= 20000 && Math.max(rawAmount, storedUsd) >= fees.fixed * 2.5)
                      )
                      const usdAmt = inrLike
                        ? Math.max(rawAmount, storedUsd) / rate
                        : (storedUsd || rawAmount)
                      const instNo = pay.installmentNumber || pay.installmentNo || idx + 1
                      return (
                        <TableRow key={pay.id || `inst-${idx}`}>
                          <TableCell className="font-bold text-primary text-xs whitespace-nowrap">
                            Inst. {instNo}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              {formatDate(pay.date)}
                            </span>
                          </TableCell>
                          <TableCell className="text-center font-mono text-xs text-muted-foreground whitespace-nowrap">
                            ₹{Number(rate).toFixed(2)}/$
                          </TableCell>
                          <TableCell className="text-right font-semibold text-emerald-600 whitespace-nowrap">
                            {formatStudentAmount(usdAmt || 0, 'USD')}
                          </TableCell>
                          <TableCell className="text-xs whitespace-nowrap">{appliedToLabel(pay.appliedTo)}</TableCell>
                          <TableCell className="text-xs font-medium whitespace-nowrap">{displayText(pay.mode)}</TableCell>
                          <TableCell className="text-xs text-muted-foreground max-w-[140px] truncate">
                            {displayText(retainByLabel(pay.retainBy) || pay.retainBy)}
                          </TableCell>
                          <TableCell className="text-center">
                            {pay.receiptUrl ? (
                              <SecureFileLink
                                href={pay.receiptUrl}
                                fileName={`receipt-${pay.installmentNo || ''}.pdf`}
                                className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline bg-primary/5 px-2 py-1 rounded border border-primary/20"
                              >
                                <FileImage className="h-3 w-3" />
                                View
                              </SecureFileLink>
                            ) : (
                              <span className="text-muted-foreground text-xs">No proof</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge variant={pay.status === 'failed' ? 'destructive' : 'success'}>
                              {pay.status || 'success'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground max-w-[180px]">
                            <span className="line-clamp-2" title={pay.remark || ''}>{pay.remark || '—'}</span>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {proofs.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Attached Proofs</CardTitle>
                <CardDescription>Payment receipts uploaded with installments</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {proofs.map((pay, idx) => (
                  <SecureFileLink
                    key={pay.id || idx}
                    href={pay.receiptUrl || ''}
                    fileName={`proof-${pay.installmentNo || idx + 1}.pdf`}
                    className="flex items-start gap-3 rounded-lg border p-3 hover:bg-secondary/40 transition-colors text-left w-full"
                  >
                    <div className="h-10 w-10 rounded-md bg-primary/10 flex items-center justify-center shrink-0">
                      <FileImage className="h-5 w-5 text-primary" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        Installment {pay.installmentNumber || pay.installmentNo || idx + 1}
                      </p>
                      <p className="text-xs text-muted-foreground">{formatDate(pay.date)} · {pay.mode}</p>
                      <p className="text-xs text-primary mt-1 inline-flex items-center gap-1">
                        Open attachment
                      </p>
                    </div>
                  </SecureFileLink>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Legacy fee records if any */}
          {(student.feeRecords?.length || 0) > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Legacy Fee Records</CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Type</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead className="text-right">Received</TableHead>
                      <TableHead className="text-right">Pending</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {student.feeRecords.map((rec) => (
                      <TableRow key={rec.id}>
                        <TableCell className="font-medium text-sm">{rec.feeType}</TableCell>
                        <TableCell className="text-right">{formatCurrency(rec.amount)}</TableCell>
                        <TableCell className="text-right text-emerald-600">{formatCurrency(rec.paid)}</TableCell>
                        <TableCell className="text-right text-amber-600">{formatCurrency(rec.pending)}</TableCell>
                        <TableCell><StatusBadge status={rec.status} /></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="docs" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Documents</CardTitle>
              <CardDescription>Passport and other uploaded documents</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Document vault is not yet available. Uploaded payment proofs can be viewed under the Fee Structure tab. A dedicated document management system requires additional infrastructure configuration.
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={yearDialogOpen} onOpenChange={setYearDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Manual Year Change
            </DialogTitle>
            <DialogDescription>
              Use this for fail/backlog holds, or to move a student up a year.
              Increasing the year adds that year&apos;s university fee into Fixed / Pending and creates a year fee row.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">
              Alert: Changing year manually will stop auto progression until you click Resume Auto Year.
            </div>
            <div className="space-y-2">
              <Label>Current Year of Study</Label>
              <Select value={manualYear} onValueChange={setManualYear}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1st Year</SelectItem>
                  <SelectItem value="2">2nd Year</SelectItem>
                  <SelectItem value="3">3rd Year</SelectItem>
                  <SelectItem value="4">4th Year</SelectItem>
                  <SelectItem value="5">5th Year</SelectItem>
                  <SelectItem value="6">6th Year</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Reason</Label>
              <Input
                value={yearReason}
                onChange={(e) => setYearReason(e.target.value)}
                placeholder="e.g. Failed exams / backlog"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setYearDialogOpen(false)}>Cancel</Button>
            <Button disabled={savingYear} onClick={() => void saveManualYear()}>
              {savingYear ? 'Saving…' : 'Confirm Year Change'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
