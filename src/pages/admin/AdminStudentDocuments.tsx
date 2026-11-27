import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck,
  FileText,
  Loader2,
  Plus,
  Printer,
  Search,
  Trash2,
  UserCheck,
} from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { StudentDocumentSheet } from '@/components/admin/StudentDocumentSheet'
import {
  DOCUMENT_PRINT_CSS,
  printStudentDocumentHtml,
  type DemandFeeRow,
  type DemandLetterData,
  type NdcDocumentData,
  type StudentDocumentType,
} from '@/utils/studentDocumentPrint'
import { useApp } from '@/context/AppContext'
import { useStudentList } from '@/hooks/useStudentList'
import type { Student } from '@/types'
import { getAcademicReferenceYear, getNowInIst } from '@/utils/academicYear'
import { apiRequest } from '@/utils/api'
import { cn } from '@/utils/cn'
import { convertToUsd } from '@/utils/currencyConversion'
import { normalizeCurrency } from '@/utils/feeCalc'
import { formatStudentAmount } from '@/utils/format'
import { resolveStudentApiKey } from '@/utils/studentId'

function formatDateDots(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0')
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  return `${dd}.${mm}.${date.getFullYear()}`
}

function formatDateHyphens(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0')
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  return `${dd}-${mm}-${date.getFullYear()}`
}

function formatUniversityForDoc(university?: string): string {
  const clean = String(university || '').trim()
  if (!clean) return ''
  return /russia/i.test(clean) ? clean : `${clean}, Russia`
}

function expandAcademicYearLabel(raw?: string, fallbackYear = 2026): string {
  const value = String(raw || '').trim()
  const match = value.match(/^(\d{4})\s*[-/]\s*(\d{2,4})$/)
  if (match) {
    const start = Number(match[1])
    let end = Number(match[2])
    if (end < 100) end = Math.floor(start / 100) * 100 + end
    if (end - start <= 1) return `${start}-${end}`
  }
  return `${fallbackYear}-${fallbackYear + 1}`
}

function buildRefSuffix(sdmId?: string): string {
  const digits = String(sdmId || '').replace(/\D/g, '')
  if (digits) return digits.slice(-6).padStart(6, '0')
  return '000001'
}

function defaultDemandFeeRows(student: Student | null, fallbackAcademicYear: string): DemandFeeRow[] {
  if (!student) {
    return [{ academicYear: fallbackAcademicYear, courseFeeUsd: '4000' }]
  }
  const currency = normalizeCurrency(student.currency)
  const pendingRows = (student.yearFees || [])
    .map((yf) => {
      const pending = Number(yf.combinedPending ?? yf.tuitionPending ?? 0)
      const usd = Math.round(convertToUsd(pending, currency))
      return {
        academicYear: expandAcademicYearLabel(yf.academicYear, Number(fallbackAcademicYear.slice(0, 4)) || 2026),
        usd,
      }
    })
    .filter((row) => row.usd > 0)

  if (pendingRows.length > 0) {
    return pendingRows.map((row) => ({
      academicYear: row.academicYear,
      courseFeeUsd: String(row.usd),
    }))
  }

  const fallbackAmount = Number(student.pendingFee || 0) > 0
    ? Number(student.pendingFee)
    : Number(student.academicFee || student.totalFee || 0)
  const usd = Math.max(0, Math.round(convertToUsd(fallbackAmount, currency)))
  return [{
    academicYear: fallbackAcademicYear,
    courseFeeUsd: usd > 0 ? String(usd) : '0',
  }]
}

const DEFAULT_BANK = {
  courseDuration: '6 years',
  courseName: 'MD Physician (MBBS)',
  partnerName: 'Moscow Academy Of International Education',
  accountName: 'QUICK FOREX LTD. RUS',
  bankName: 'YES BANK',
  branch: 'E-18, Ground Floor, South Extension-2, NEW DELHI-110048',
  accountNo: '00166-37-00-00-3749',
  ifscCode: 'YESB-000-00-16',
}

export default function AdminStudentDocuments({
  defaultDoc = 'ndc',
}: {
  defaultDoc?: StudentDocumentType
}) {
  const navigate = useNavigate()
  const { addToast } = useApp()
  const previewRef = useRef<HTMLDivElement>(null)

  const [docType, setDocType] = useState<StudentDocumentType>(defaultDoc)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null)
  const [loadingStudent, setLoadingStudent] = useState(false)

  const now = useMemo(() => getNowInIst(), [])
  const refYear = useMemo(() => getAcademicReferenceYear(now), [now])
  const defaultAcademicYear = `${refYear}-${refYear + 1}`

  const [ndc, setNdc] = useState<NdcDocumentData>(() => ({
    refNo: `No-/NDC-${now.getFullYear()}/000001`,
    date: formatDateDots(now),
    studentName: '',
    passportNumber: '',
    dob: '',
    university: '',
    academicYear: defaultAcademicYear,
  }))

  const [demand, setDemand] = useState<DemandLetterData>(() => ({
    refNo: `IND/BNK/${now.getFullYear()}/000001`,
    date: formatDateHyphens(now),
    studentName: '',
    dob: '',
    ...DEFAULT_BANK,
    university: '',
    feeRows: [{ academicYear: defaultAcademicYear, courseFeeUsd: '4000' }],
  }))

  useEffect(() => {
    setDocType(defaultDoc)
  }, [defaultDoc])

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [search])

  const { items: students, loading: searching } = useStudentList({
    q: debouncedSearch,
    page: 1,
    limit: 25,
  })

  const applyStudentToForms = (student: Student) => {
    const suffix = buildRefSuffix(student.sdmId)
    const uni = formatUniversityForDoc(student.university)
    const studentName = String(student.name || '').trim()
    const passport = String(student.passportNumber || '').trim()

    setNdc((prev) => ({
      ...prev,
      refNo: `No-/NDC-${now.getFullYear()}/${suffix}`,
      studentName,
      passportNumber: passport,
      university: uni,
      academicYear: expandAcademicYearLabel(student.session, refYear),
    }))

    setDemand((prev) => ({
      ...prev,
      refNo: `IND/BNK/${now.getFullYear()}/${suffix}`,
      studentName,
      university: uni,
      feeRows: defaultDemandFeeRows(student, defaultAcademicYear),
    }))
  }

  const handleSelectStudent = async (row: Student) => {
    setSelectedStudent(row)
    applyStudentToForms(row)
    const apiKey = resolveStudentApiKey(row, row.id)
    setLoadingStudent(true)
    try {
      const full = await apiRequest<Student>(`/api/students/${encodeURIComponent(apiKey)}`)
      setSelectedStudent(full)
      applyStudentToForms(full)
    } catch {
      // List payload already populated the form fields.
    } finally {
      setLoadingStudent(false)
    }
  }

  const handleSwitchType = (next: StudentDocumentType) => {
    setDocType(next)
    navigate(next === 'ndc' ? '/admin/documents/ndc' : '/admin/documents/demand-letter')
  }

  const handlePrint = () => {
    if (!previewRef.current) return
    const activeName = (docType === 'ndc' ? ndc.studentName : demand.studentName).trim()
    if (!activeName) {
      addToast({
        title: 'Student details required',
        description: 'Select a student or enter the student name before generating the document.',
        variant: 'error',
      })
      return
    }
    const safeName = activeName.toUpperCase().replace(/[^A-Z0-9_-]+/g, '_')
    const fileTitle = docType === 'ndc'
      ? `${safeName}_NDC_${ndc.academicYear || defaultAcademicYear}`
      : `${safeName}_Demand_Letter_${demand.date}`
    printStudentDocumentHtml(previewRef.current.innerHTML, fileTitle)
  }

  const updateFeeRow = (index: number, patch: Partial<DemandFeeRow>) => {
    setDemand((prev) => ({
      ...prev,
      feeRows: prev.feeRows.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    }))
  }

  const addFeeRow = () => {
    setDemand((prev) => ({
      ...prev,
      feeRows: [...prev.feeRows, { academicYear: defaultAcademicYear, courseFeeUsd: '' }],
    }))
  }

  const removeFeeRow = (index: number) => {
    setDemand((prev) => ({
      ...prev,
      feeRows: prev.feeRows.length > 1 ? prev.feeRows.filter((_, i) => i !== index) : prev.feeRows,
    }))
  }

  const selectedPending = Number(selectedStudent?.pendingFee || 0)
  const selectedCurrency = normalizeCurrency(selectedStudent?.currency)

  return (
    <div className="space-y-6">
      <Breadcrumb
        items={[
          { label: 'Admin', href: '/admin' },
          { label: 'Generate Student Document', href: '/admin/documents' },
          { label: docType === 'ndc' ? 'Generate NDC' : 'Generate Demand Letter' },
        ]}
      />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Generate Student Document</h1>
          <p className="text-sm text-muted-foreground">
            Select a student and generate an official No Due Certificate (NDC) or Demand Letter.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={docType === 'ndc' ? 'default' : 'outline'}
            className="gap-2"
            onClick={() => handleSwitchType('ndc')}
          >
            <FileCheck className="h-4 w-4" />
            Generate NDC
          </Button>
          <Button
            type="button"
            variant={docType === 'demand-letter' ? 'default' : 'outline'}
            className="gap-2"
            onClick={() => handleSwitchType('demand-letter')}
          >
            <FileText className="h-4 w-4" />
            Generate Demand Letter
          </Button>
          <Button type="button" variant="secondary" className="gap-2" onClick={handlePrint}>
            <Printer className="h-4 w-4" />
            Print / Save PDF
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-5">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">1. Select Student</CardTitle>
              <CardDescription>Search by name, SDM ID, passport number, or email to auto-fill details.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search student name, SDM ID, passport..."
                  className="pl-9"
                />
              </div>

              <div className="max-h-56 overflow-y-auto rounded-lg border divide-y">
                {searching ? (
                  <div className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading students…
                  </div>
                ) : students.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">No matching students found.</p>
                ) : (
                  students.map((student) => {
                    const isSelected = selectedStudent?.id === student.id
                    const pending = Number(student.pendingFee || 0)
                    return (
                      <button
                        key={student.id}
                        type="button"
                        onClick={() => { void handleSelectStudent(student) }}
                        className={cn(
                          'flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-accent/60',
                          isSelected && 'bg-primary/10',
                        )}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-medium">
                            <span className="truncate">{student.name}</span>
                            {isSelected && <UserCheck className="h-3.5 w-3.5 shrink-0 text-primary" />}
                          </div>
                          <p className="truncate text-xs text-muted-foreground">
                            {student.sdmId} · {student.university}
                          </p>
                        </div>
                        <Badge variant={pending > 0 ? 'warning' : 'success'} className="shrink-0">
                          {pending > 0
                            ? `Due ${formatStudentAmount(pending, student.currency)}`
                            : 'No Due'}
                        </Badge>
                      </button>
                    )
                  })
                )}
              </div>

              {selectedStudent && (
                <div className="rounded-lg border bg-muted/30 p-3 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm">{selectedStudent.name}</span>
                    {loadingStudent && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded bg-background p-1.5 border">
                      <p className="text-[10px] text-muted-foreground">Total Fee</p>
                      <p className="font-semibold">{formatStudentAmount(selectedStudent.totalFee || 0, selectedCurrency)}</p>
                    </div>
                    <div className="rounded bg-background p-1.5 border">
                      <p className="text-[10px] text-muted-foreground">Received</p>
                      <p className="font-semibold text-emerald-600">{formatStudentAmount(selectedStudent.paidFee || 0, selectedCurrency)}</p>
                    </div>
                    <div className="rounded bg-background p-1.5 border">
                      <p className="text-[10px] text-muted-foreground">Pending</p>
                      <p className={cn('font-semibold', selectedPending > 0 ? 'text-amber-600' : 'text-emerald-600')}>
                        {formatStudentAmount(selectedPending, selectedCurrency)}
                      </p>
                    </div>
                  </div>
                  {docType === 'ndc' && selectedPending > 0 && (
                    <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>
                        This student still shows a pending balance of {formatStudentAmount(selectedPending, selectedCurrency)}. Verify fee clearance before issuing an NDC.
                      </span>
                    </div>
                  )}
                  {docType === 'ndc' && selectedPending <= 0 && (
                    <div className="flex items-center gap-2 rounded-md border border-emerald-500/40 bg-emerald-500/10 p-2 text-emerald-800 dark:text-emerald-300">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>Student has zero pending dues on record.</span>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                2. {docType === 'ndc' ? 'NDC Details' : 'Demand Letter Details'}
              </CardTitle>
              <CardDescription>Review or edit fields before printing or saving as PDF.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {docType === 'ndc' ? (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="ndc-ref">Reference No</Label>
                      <Input
                        id="ndc-ref"
                        value={ndc.refNo}
                        onChange={(e) => setNdc((p) => ({ ...p, refNo: e.target.value }))}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="ndc-date">Date</Label>
                      <Input
                        id="ndc-date"
                        value={ndc.date}
                        onChange={(e) => setNdc((p) => ({ ...p, date: e.target.value }))}
                        placeholder="DD.MM.YYYY"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ndc-name">Student Name</Label>
                    <Input
                      id="ndc-name"
                      value={ndc.studentName}
                      onChange={(e) => setNdc((p) => ({ ...p, studentName: e.target.value }))}
                      placeholder="Enter student full name"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="ndc-passport">Passport Number</Label>
                      <Input
                        id="ndc-passport"
                        value={ndc.passportNumber}
                        onChange={(e) => setNdc((p) => ({ ...p, passportNumber: e.target.value }))}
                        placeholder="e.g. AW 898225"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="ndc-dob">Date Of Birth</Label>
                      <Input
                        id="ndc-dob"
                        value={ndc.dob}
                        onChange={(e) => setNdc((p) => ({ ...p, dob: e.target.value }))}
                        placeholder="DD.MM.YYYY"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ndc-uni">University</Label>
                    <Input
                      id="ndc-uni"
                      value={ndc.university}
                      onChange={(e) => setNdc((p) => ({ ...p, university: e.target.value }))}
                      placeholder="e.g. Pskov State University, Russia"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ndc-year">Academic Year</Label>
                    <Input
                      id="ndc-year"
                      value={ndc.academicYear}
                      onChange={(e) => setNdc((p) => ({ ...p, academicYear: e.target.value }))}
                      placeholder="e.g. 2026-2027"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="dl-ref">Reference No</Label>
                      <Input
                        id="dl-ref"
                        value={demand.refNo}
                        onChange={(e) => setDemand((p) => ({ ...p, refNo: e.target.value }))}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="dl-date">Date</Label>
                      <Input
                        id="dl-date"
                        value={demand.date}
                        onChange={(e) => setDemand((p) => ({ ...p, date: e.target.value }))}
                        placeholder="DD-MM-YYYY"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="dl-name">Student Name</Label>
                      <Input
                        id="dl-name"
                        value={demand.studentName}
                        onChange={(e) => setDemand((p) => ({ ...p, studentName: e.target.value }))}
                        placeholder="Enter student full name"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="dl-dob">Date Of Birth</Label>
                      <Input
                        id="dl-dob"
                        value={demand.dob}
                        onChange={(e) => setDemand((p) => ({ ...p, dob: e.target.value }))}
                        placeholder="DD.MM.YYYY"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="dl-uni">University</Label>
                    <Input
                      id="dl-uni"
                      value={demand.university}
                      onChange={(e) => setDemand((p) => ({ ...p, university: e.target.value }))}
                      placeholder="e.g. Pskov State University, Russia"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="dl-duration">Course Duration</Label>
                      <Input
                        id="dl-duration"
                        value={demand.courseDuration}
                        onChange={(e) => setDemand((p) => ({ ...p, courseDuration: e.target.value }))}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="dl-course">Course Name</Label>
                      <Input
                        id="dl-course"
                        value={demand.courseName}
                        onChange={(e) => setDemand((p) => ({ ...p, courseName: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="dl-partner">Authorized Partner / Collector</Label>
                    <Input
                      id="dl-partner"
                      value={demand.partnerName}
                      onChange={(e) => setDemand((p) => ({ ...p, partnerName: e.target.value }))}
                    />
                  </div>

                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between">
                      <Label>Academic Session &amp; Course Fee (USD)</Label>
                      <Button type="button" variant="outline" size="sm" className="h-7 gap-1 px-2 text-xs" onClick={addFeeRow}>
                        <Plus className="h-3.5 w-3.5" />
                        Add Row
                      </Button>
                    </div>
                    <div className="space-y-2">
                      {demand.feeRows.map((row, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <Input
                            value={row.academicYear}
                            onChange={(e) => updateFeeRow(idx, { academicYear: e.target.value })}
                            placeholder="2026-2027"
                          />
                          <Input
                            value={row.courseFeeUsd}
                            onChange={(e) => updateFeeRow(idx, { courseFeeUsd: e.target.value })}
                            placeholder="4000"
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="shrink-0 text-muted-foreground hover:text-destructive"
                            disabled={demand.feeRows.length <= 1}
                            onClick={() => removeFeeRow(idx)}
                            aria-label="Remove fee row"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2 border-t pt-3">
                    <Label className="text-xs uppercase tracking-wider text-muted-foreground">Bank Account Details</Label>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <Input
                        value={demand.accountName}
                        onChange={(e) => setDemand((p) => ({ ...p, accountName: e.target.value }))}
                        placeholder="Account Name"
                      />
                      <Input
                        value={demand.bankName}
                        onChange={(e) => setDemand((p) => ({ ...p, bankName: e.target.value }))}
                        placeholder="Bank Name"
                      />
                    </div>
                    <Input
                      value={demand.branch}
                      onChange={(e) => setDemand((p) => ({ ...p, branch: e.target.value }))}
                      placeholder="Branch Address"
                    />
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <Input
                        value={demand.accountNo}
                        onChange={(e) => setDemand((p) => ({ ...p, accountNo: e.target.value }))}
                        placeholder="Bank A/C No"
                      />
                      <Input
                        value={demand.ifscCode}
                        onChange={(e) => setDemand((p) => ({ ...p, ifscCode: e.target.value }))}
                        placeholder="IFSC Code"
                      />
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="xl:col-span-7">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
              <div>
                <CardTitle className="text-base">Live Document Preview</CardTitle>
                <CardDescription>
                  {docType === 'ndc' ? 'No Due Certificate (A4)' : 'Demand Letter (A4)'}
                </CardDescription>
              </div>
              <Button type="button" size="sm" className="gap-2" onClick={handlePrint}>
                <Printer className="h-4 w-4" />
                Print / Save PDF
              </Button>
            </CardHeader>
            <CardContent>
              <style>{DOCUMENT_PRINT_CSS}</style>
              <div className="overflow-x-auto rounded-lg border bg-zinc-100 p-4 dark:bg-zinc-900/60">
                <div ref={previewRef} className="shadow-md">
                  <StudentDocumentSheet type={docType} ndc={ndc} demand={demand} />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
