import { useState, useMemo, Fragment } from 'react'
import { Plus, Pencil, Trash2, Building2, Wallet, Clock, ChevronDown, ChevronUp, CalendarDays } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { StatCard } from '@/components/common/StatCard'
import { ExportButtons } from '@/components/common/ExportButtons'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useApp } from '@/context/AppContext'
import { isAuditRole } from '@/utils/portal'
import { useUniversities } from '@/context/UniversityContext'
import { useSessions } from '@/context/SessionContext'
import { useStudentStats } from '@/hooks/useStudentStats'
import { filterUniversitiesForPartition, useUniversityPartition } from '@/hooks/useUniversityPartition'
import { UNIVERSITY_FEE_SESSION } from '@/data/universities'
import { formatUSD } from '@/utils/format'
import {
  formatAdminCharge,
  formatCurrencyTotal,
  formatHostelFee,
  formatMedicalInsurance,
  formatMessFee,
  formatPackageTotal,
  formatRub,
  formatTuitionFee,
  formatYearFeeAmount,
  isYearFeeUndecided,
  mergeUniversityFeeCatalog,
  normalizeUniversityYears,
  resolveUniversityFeeCatalog,
  sumYearWiseTotals,
  universitySessionOptions,
  yearFeeLabel,
} from '@/utils/universityFees'
import { cn } from '@/utils/cn'
import type { University, UniversityYearFee } from '@/types'

type YearFormRow = {
  tuitionUsd: string
  tuitionRub: string
  hostelUsd: string
  hostelRub: string
  hostelText: string
  insuranceText: string
  insuranceRub: string
  otherRub: string
  messUsd: string
  messRub: string
  messNote: string
  adminCharge: string
  totalUsd: string
  totalRub: string
}

const emptyYearForm = (): YearFormRow => ({
  tuitionUsd: '',
  tuitionRub: '',
  hostelUsd: '',
  hostelRub: '',
  hostelText: '',
  insuranceText: '',
  insuranceRub: '',
  otherRub: '',
  messUsd: '',
  messRub: '',
  messNote: '',
  adminCharge: '',
  totalUsd: '',
  totalRub: '',
})

const emptyBaseForm = {
  name: '',
  code: '',
  location: 'Russia',
  currencyNote: 'Tuition in USD, local charges in RUB',
  totalUsd: '',
  totalRub: '',
}

function yearToForm(row: UniversityYearFee): YearFormRow {
  const tuitionUsd = typeof row.tuitionFee === 'number'
    ? String(row.tuitionFee)
    : row.tuitionFee?.usd != null
      ? String(row.tuitionFee.usd)
      : ''
  const tuitionRub = typeof row.tuitionFee === 'object' && row.tuitionFee && 'rub' in row.tuitionFee
    ? String(row.tuitionFee.rub ?? '')
    : String(row.tuitionFeeRub ?? '')

  const messIsNumber = typeof row.messFee === 'number'
    || (typeof row.messFee === 'string' && row.messFee.trim() !== '' && Number.isFinite(Number(row.messFee)))
  const messUsd = row.messFeeUsd != null
    ? String(row.messFeeUsd)
    : messIsNumber && row.messFee !== '' && row.messFee != null
      ? String(row.messFee)
      : ''
  const messNote = typeof row.messFee === 'string' && !messIsNumber ? row.messFee : ''

  return {
    tuitionUsd,
    tuitionRub,
    hostelUsd: row.hostelFeeUsd != null ? String(row.hostelFeeUsd) : '',
    hostelRub: row.hostelFeeRub != null ? String(row.hostelFeeRub) : '',
    hostelText: row.hostelFee || '',
    insuranceText: row.medicalInsurance || '',
    insuranceRub: row.medicalInsuranceRub != null ? String(row.medicalInsuranceRub) : '',
    otherRub: String(row.otherChargesRub ?? ''),
    messUsd,
    messRub: row.messFeeRub != null ? String(row.messFeeRub) : '',
    messNote,
    adminCharge: String(row.adminCharge ?? ''),
    totalUsd: row.totalFee?.usd != null ? String(row.totalFee.usd) : '',
    totalRub: row.totalFee?.rub != null ? String(row.totalFee.rub) : '',
  }
}

function formToYear(year: number, row: YearFormRow): UniversityYearFee {
  const number = (value: string) => Number(value) || 0
  const hasUsdTuition = row.tuitionUsd.trim() !== ''
  const hasRubTuition = row.tuitionRub.trim() !== ''
  let tuitionFee: UniversityYearFee['tuitionFee']
  if (hasUsdTuition && hasRubTuition) {
    tuitionFee = { usd: number(row.tuitionUsd), rub: number(row.tuitionRub) }
  } else if (hasUsdTuition) {
    tuitionFee = number(row.tuitionUsd)
  } else if (hasRubTuition) {
    tuitionFee = { rub: number(row.tuitionRub) }
  }

  const messUsd = row.messUsd.trim()
  const messNote = row.messNote.trim()

  return {
    year,
    tuitionFee,
    tuitionFeeRub: hasRubTuition && !hasUsdTuition ? number(row.tuitionRub) : undefined,
    hostelFee: row.hostelText.trim() || undefined,
    hostelFeeUsd: row.hostelUsd.trim() ? number(row.hostelUsd) : undefined,
    hostelFeeRub: row.hostelRub.trim() ? number(row.hostelRub) : undefined,
    medicalInsurance: row.insuranceText.trim() || undefined,
    medicalInsuranceRub: row.insuranceRub.trim() ? number(row.insuranceRub) : undefined,
    otherChargesRub: number(row.otherRub),
    messFee: messUsd !== '' ? number(messUsd) : messNote || 0,
    messFeeUsd: messUsd !== '' ? number(messUsd) : undefined,
    messFeeRub: row.messRub.trim() ? number(row.messRub) : undefined,
    adminCharge: number(row.adminCharge),
    totalFee: {
      usd: row.totalUsd.trim() ? number(row.totalUsd) : undefined,
      rub: row.totalRub.trim() ? number(row.totalRub) : undefined,
    },
  }
}

function YearWiseFeeSummary({
  years,
  onClick,
}: {
  years: UniversityYearFee[]
  onClick?: () => void
}) {
  const rows = normalizeUniversityYears(years)
  const totals = sumYearWiseTotals(rows)

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'w-full min-w-[9rem] rounded-md px-1 py-0.5 text-left transition-colors',
        onClick && 'hover:bg-indigo-50 dark:hover:bg-indigo-950/30 cursor-pointer',
      )}
      title={onClick ? 'Click to expand full year-wise breakdown' : undefined}
    >
      <div className="space-y-0.5">
        {rows.map((row) => (
          <div key={row.year} className="flex items-baseline justify-between gap-2 text-[10px] leading-tight">
            <span className="shrink-0 font-semibold text-indigo-600 dark:text-indigo-400">
              {yearFeeLabel(row.year).replace(' Year', '')}
            </span>
            <span className="font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
              {formatYearFeeAmount(row)}
            </span>
          </div>
        ))}
        <div className="border-t border-indigo-200/60 dark:border-indigo-800/60 mt-1 pt-1 flex items-baseline justify-between gap-2 text-[10px] leading-tight">
          <span className="font-bold text-indigo-700 dark:text-indigo-300 uppercase tracking-wide">Total</span>
          <span className="font-bold text-indigo-700 dark:text-indigo-300 whitespace-nowrap">
            {rows.some(isYearFeeUndecided) ? 'Not Decided yet' : formatCurrencyTotal(totals)}
          </span>
        </div>
      </div>
    </button>
  )
}

function YearFeeStructureTable({ years, className }: { years: UniversityYearFee[]; className?: string }) {
  const rows = normalizeUniversityYears(years)
  const totals = sumYearWiseTotals(rows)

  return (
    <div className={cn('overflow-x-auto', className)}>
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableHead className="font-semibold whitespace-nowrap min-w-[5.5rem]">Year</TableHead>
            <TableHead className="font-semibold whitespace-nowrap min-w-[7rem]">Tuition</TableHead>
            <TableHead className="font-semibold whitespace-nowrap min-w-[7rem]">Hostel</TableHead>
            <TableHead className="font-semibold whitespace-nowrap min-w-[8rem]">Medical Insurance</TableHead>
            <TableHead className="font-semibold text-right whitespace-nowrap min-w-[6rem]">Other (₽)</TableHead>
            <TableHead className="font-semibold whitespace-nowrap min-w-[6rem]">Mess</TableHead>
            <TableHead className="font-semibold text-right whitespace-nowrap min-w-[5rem]">Admin</TableHead>
            <TableHead className="font-semibold text-right whitespace-nowrap min-w-[8rem] text-blue-600 dark:text-blue-400">Year Total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.year}>
              <TableCell className="font-semibold text-sm whitespace-nowrap">
                <span className="inline-flex items-center rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-bold text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300">
                  {yearFeeLabel(row.year)}
                </span>
              </TableCell>
              <TableCell className="text-sm whitespace-nowrap">
                {isYearFeeUndecided(row) ? 'Not Decided yet' : formatTuitionFee(row.tuitionFee)}
              </TableCell>
              <TableCell className="text-sm max-w-[160px]">{formatHostelFee(row)}</TableCell>
              <TableCell className="text-sm max-w-[160px]">{formatMedicalInsurance(row)}</TableCell>
              <TableCell className="text-right text-sm font-mono whitespace-nowrap">
                {row.otherChargesRub > 0 ? formatRub(row.otherChargesRub) : '—'}
              </TableCell>
              <TableCell className="text-sm whitespace-nowrap">{formatMessFee(row.messFee, { usd: row.messFeeUsd, rub: row.messFeeRub })}</TableCell>
              <TableCell className="text-right text-sm whitespace-nowrap">{formatAdminCharge(row.adminCharge)}</TableCell>
              <TableCell className="text-right text-sm font-semibold whitespace-nowrap text-blue-600 dark:text-blue-400">
                {formatYearFeeAmount(row)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
        <tfoot>
          <TableRow className="bg-indigo-50/80 dark:bg-indigo-950/30 hover:bg-indigo-50/80 dark:hover:bg-indigo-950/30">
            <TableCell colSpan={7} className="text-right text-xs font-bold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
              Year-wise total (6 years)
            </TableCell>
            <TableCell className="text-right text-sm font-bold whitespace-nowrap text-indigo-700 dark:text-indigo-300">
              {rows.some(isYearFeeUndecided) ? 'Not Decided yet' : formatCurrencyTotal(totals)}
            </TableCell>
          </TableRow>
        </tfoot>
      </Table>
    </div>
  )
}

export default function AdminUniversities() {
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editMode, setEditMode] = useState(false)
  const [selectedUniversity, setSelectedUniversity] = useState<University | null>(null)
  const [form, setForm] = useState(emptyBaseForm)
  const [yearForms, setYearForms] = useState<YearFormRow[]>(() => Array.from({ length: 6 }, emptyYearForm))
  const [editYear, setEditYear] = useState('1')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [selectedSession, setSelectedSession] = useState(UNIVERSITY_FEE_SESSION)
  const [formSession, setFormSession] = useState(UNIVERSITY_FEE_SESSION)
  const { addToast, countries, role } = useApp()
  const readOnly = isAuditRole(role)
  const { isTsmu, partition, listParams: partitionParams } = useUniversityPartition()
  const { sessions } = useSessions()
  const { stats: studentStats } = useStudentStats({ session: selectedSession, ...partitionParams })
  const { catalogUniversities, universities: scopedUniversities, addUniversity, updateUniversity, deleteUniversity } = useUniversities()
  const universities = filterUniversitiesForPartition(
    readOnly ? scopedUniversities : catalogUniversities,
    partition,
  )

  const sessionOptions = useMemo(
    () => universitySessionOptions(sessions.map((s) => s.name), universities),
    [sessions, universities],
  )

  const applyCatalogToForm = (university: University | null, session: string, keepIdentity = false) => {
    const catalog = university ? resolveUniversityFeeCatalog(university, session) : null
    setForm((prev) => ({
      name: keepIdentity ? prev.name : (university?.name || ''),
      code: keepIdentity ? prev.code : (university?.code || ''),
      location: keepIdentity ? prev.location : (university?.location || 'Russia'),
      currencyNote: catalog?.currencyNote || university?.currencyNote || prev.currencyNote || 'Tuition in USD, local charges in RUB',
      totalUsd: catalog?.grandTotal.usd != null ? String(catalog.grandTotal.usd) : '',
      totalRub: catalog?.grandTotal.rub != null ? String(catalog.grandTotal.rub) : '',
    }))
    setYearForms(normalizeUniversityYears(catalog?.years || []).map(yearToForm))
    setEditYear('1')
  }

  const handleSave = () => {
    if (!form.name.trim() || !form.code.trim()) {
      addToast({ title: 'Name and code are required', variant: 'error' })
      return
    }
    if (!formSession) {
      addToast({ title: 'Select an admission session', variant: 'error' })
      return
    }
    const number = (value: string) => Number(value) || 0
    const years = yearForms.map((row, index) => formToYear(index + 1, row))
    const catalog = {
      currencyNote: form.currencyNote,
      grandTotal: {
        usd: form.totalUsd ? number(form.totalUsd) : undefined,
        rub: form.totalRub ? number(form.totalRub) : undefined,
      },
      years,
      notes: selectedUniversity?.notes,
    }
    const base = selectedUniversity || {
      id: form.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
      studentsCount: 0,
      status: 'active' as const,
      feeCatalogs: [],
    }
    const feeCatalogs = mergeUniversityFeeCatalog(base as University, formSession, catalog)
    const primary = feeCatalogs.find((row) => row.session === UNIVERSITY_FEE_SESSION)
      || feeCatalogs.find((row) => row.session === (selectedUniversity?.session || ''))
      || feeCatalogs.find((row) => row.session === formSession)
      || { session: formSession, ...catalog }
    const university: University = {
      id: base.id ?? form.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
      name: form.name,
      code: form.code,
      location: form.location,
      studentsCount: base.studentsCount ?? 0,
      status: 'active',
      session: primary.session,
      feeCatalogs,
      currencyNote: primary.currencyNote,
      grandTotal: primary.grandTotal || {},
      years: primary.years,
      notes: primary.notes,
    }
    if (editMode) updateUniversity(university)
    else addUniversity(university)
    addToast({ title: editMode ? 'University fee sheet saved' : 'University added', variant: 'success' })
    setSelectedSession(formSession)
    setDialogOpen(false)
  }

  const openAdd = () => {
    setEditMode(false)
    setSelectedUniversity(null)
    setFormSession(selectedSession)
    setForm(emptyBaseForm)
    setYearForms(Array.from({ length: 6 }, emptyYearForm))
    setEditYear('1')
    setDialogOpen(true)
  }

  const openEdit = (university: University) => {
    setEditMode(true)
    setSelectedUniversity(university)
    setFormSession(selectedSession)
    applyCatalogToForm(university, selectedSession)
    setDialogOpen(true)
  }

  const handleFormSessionChange = (session: string) => {
    setFormSession(session)
    applyCatalogToForm(selectedUniversity, session, true)
  }

  const stats = useMemo(() => {
    const byName = new Map(
      studentStats.byUniversity.map((row) => [row.university.toLowerCase(), row]),
    )
    let totalCollected = 0
    let totalPending = 0
    let totalExpected = 0

    const list = universities
      .map((u) => {
      const row =
        byName.get(u.name.toLowerCase()) ||
        byName.get(u.code.toLowerCase())
      const paid = row?.collectedAmount || 0
      const pending = row?.pendingAmount || 0
      const expected = row?.fixedAmount || 0
      const count = row?.totalStudents || 0
      const feeCatalog = resolveUniversityFeeCatalog(u, selectedSession)
      const catalogYears = feeCatalog?.years || []
      const yearWiseTotal = sumYearWiseTotals(catalogYears)

      totalCollected += paid
      totalPending += pending
      totalExpected += expected

      const rate = expected > 0 ? Math.round((paid / expected) * 100) : (paid > 0 ? 100 : 0)

      return {
        ...u,
        feeCatalog,
        catalogYears,
        catalogGrandTotal: feeCatalog?.grandTotal || {},
        catalogCurrencyNote: feeCatalog?.currencyNote || u.currencyNote,
        catalogNotes: feeCatalog?.notes,
        yearWiseTotal,
        hasFeeSheet: Boolean(feeCatalog),
        actualStudentCount: count,
        paidFee: paid,
        pendingFee: pending,
        expectedFee: expected,
        collectionRate: rate,
      }
    })
      .sort((a, b) =>
        a.name.trim().localeCompare(b.name.trim(), 'en', { sensitivity: 'base', numeric: true }),
      )

    return { list, totalCollected, totalPending, totalExpected }
  }, [universities, studentStats.byUniversity, selectedSession])

  const activeYearIndex = Math.min(5, Math.max(0, Number(editYear) - 1))
  const activeYearForm = yearForms[activeYearIndex] || emptyYearForm()

  const updateActiveYear = (patch: Partial<YearFormRow>) => {
    setYearForms((prev) => prev.map((row, index) => (index === activeYearIndex ? { ...row, ...patch } : row)))
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Breadcrumb items={isTsmu
            ? [{ label: 'Tver State Medical' }, { label: 'Fee Structure' }]
            : [{ label: 'University Fee Structure' }]}
          />
          <h1 className="text-2xl font-bold mt-2">
            {isTsmu ? 'Tver Fee Structure' : 'University Fee Structure'}
          </h1>
          <p className="text-muted-foreground">
            {readOnly
              ? 'View university fee structures and year-wise package totals'
              : 'University fee structures and year-wise package totals'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportButtons
            data={stats.list}
            filename={`university-fee-collection-report-${selectedSession}`}
            headers={['Session', 'Code', 'University Name', 'Location', 'Students Count', 'Package Total', 'Year Wise Total', 'Collection Rate (%)']}
            transformRow={(u) => [
              selectedSession,
              u.code,
              u.name,
              u.location,
              u.actualStudentCount,
              formatPackageTotal(u.catalogGrandTotal),
              u.catalogYears.some(isYearFeeUndecided) ? 'Not Decided yet' : formatCurrencyTotal(u.yearWiseTotal),
              `${u.collectionRate}%`,
            ]}
          />
          {!readOnly && <Button onClick={openAdd}><Plus className="h-4 w-4 mr-2" /> Add University</Button>}
        </div>
      </div>

      <Card className="border border-indigo-200/60 dark:border-indigo-900/50 bg-indigo-50/40 dark:bg-indigo-950/20">
        <CardContent className="py-3 px-4 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex items-center gap-2 shrink-0">
            <CalendarDays className="h-4 w-4 text-indigo-600" />
            <Label className="text-sm font-semibold whitespace-nowrap">Admission Session</Label>
          </div>
          <Select value={selectedSession} onValueChange={(v) => { setSelectedSession(v); setExpandedId(null) }}>
            <SelectTrigger className="w-full sm:w-[220px] h-9 bg-background font-medium">
              <SelectValue placeholder="Select session" />
            </SelectTrigger>
            <SelectContent>
              {sessionOptions.map((name) => (
                <SelectItem key={name} value={name}>{name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground sm:ml-auto">
            Package & year-wise fees shown for <span className="font-semibold text-foreground">{selectedSession}</span>.
            Each session can have a different fee sheet.
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Active Universities" value={universities.length} icon={Building2} variant="primary" />
        <StatCard title="Total Due Fees" value={formatUSD(stats.totalExpected)} icon={Wallet} variant="info" />
        <StatCard title="Total Received Collection" value={formatUSD(stats.totalCollected)} icon={Wallet} variant="success" />
        <StatCard title="Total Pending Fees" value={formatUSD(stats.totalPending)} icon={Clock} variant="danger" />
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">University Fee Structure</CardTitle>
          <CardDescription>
            Fee sheets for session <span className="font-semibold text-foreground">{selectedSession}</span> — intake, packages, and year-wise fees
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10" />
                <TableHead>Code</TableHead>
                <TableHead>University Name</TableHead>
                <TableHead>Location</TableHead>
                <TableHead className="text-right">Students</TableHead>
                <TableHead className="text-right text-blue-600">Package Total</TableHead>
                <TableHead className="text-center min-w-[9rem] text-indigo-600 dark:text-indigo-400">Year Wise Fee</TableHead>
                <TableHead className="text-center">Collection Status</TableHead>
                {!readOnly && <TableHead className="w-28 text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {stats.list.map((u) => {
                const expanded = expandedId === u.id
                return (
                  <Fragment key={u.id}>
                    <TableRow key={u.id}>
                      <TableCell className="py-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => setExpandedId(expanded ? null : u.id)}
                          aria-label={expanded ? 'Hide year fees' : 'Show year fees'}
                        >
                          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </Button>
                      </TableCell>
                      <TableCell className="font-mono font-bold text-xs">{u.code}</TableCell>
                      <TableCell>
                        <div className="font-medium text-sm">{u.name}</div>
                        <div className="text-[11px] text-muted-foreground">{u.catalogCurrencyNote}</div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">{u.location}</TableCell>
                      <TableCell className="text-right font-medium">{u.actualStudentCount}</TableCell>
                      <TableCell className="text-right whitespace-nowrap font-medium text-sm text-blue-600 dark:text-blue-400">
                        {formatPackageTotal(u.catalogGrandTotal)}
                      </TableCell>
                      <TableCell className="align-top py-2">
                        {u.hasFeeSheet ? (
                          <YearWiseFeeSummary
                            years={u.catalogYears}
                            onClick={() => setExpandedId(expanded ? null : u.id)}
                          />
                        ) : (
                          <span className="text-[11px] text-muted-foreground italic">No fee sheet for this session</span>
                        )}
                      </TableCell>
                      <TableCell className="text-center whitespace-nowrap">
                        <Badge variant={u.collectionRate >= 80 ? 'success' : u.collectionRate >= 50 ? 'warning' : 'outline'} className="font-mono text-xs">
                          {u.collectionRate}% Received
                        </Badge>
                      </TableCell>
                      {!readOnly && (
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" onClick={() => openEdit(u)}><Pencil className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" onClick={() => { deleteUniversity(u.id); addToast({ title: 'University deleted', variant: 'success' }) }}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                        </div>
                      </TableCell>
                      )}
                    </TableRow>
                    {expanded && u.hasFeeSheet && (
                      <TableRow key={`${u.id}-years`} className="bg-slate-50/70 dark:bg-slate-900/20">
                        <TableCell colSpan={readOnly ? 8 : 9} className="p-0">
                          <div className="px-4 py-3 border-t">
                            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                              Year-wise fee structure — {u.name} · Session {selectedSession}
                            </p>
                            <YearFeeStructureTable years={u.catalogYears} />
                            {u.catalogNotes && u.catalogNotes.length > 0 && (
                              <ul className="mt-3 space-y-1 text-[11px] text-muted-foreground list-disc pl-4">
                                {u.catalogNotes.map((note) => <li key={note}>{note}</li>)}
                              </ul>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                )
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen && !readOnly} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto max-w-3xl">
          <DialogHeader>
            <DialogTitle>{editMode ? 'Edit University Fee Sheet' : 'Add University'}</DialogTitle>
            <p className="text-sm text-muted-foreground">
              Each university can have a different fee sheet per admission session. Choose the session first, then enter the one-time package and year-wise charges.
            </p>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label>Admission session</Label>
              <Select value={formSession} onValueChange={handleFormSessionChange}>
                <SelectTrigger>
                  <SelectValue placeholder="Select session" />
                </SelectTrigger>
                <SelectContent>
                  {sessionOptions.map((name) => (
                    <SelectItem key={name} value={name}>{name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                Updating an older session (for example 2022-2028) does not replace the 2026-2032 sheet.
              </p>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>University Name</Label>
              <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Code</Label>
              <Input value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} placeholder="KSU" />
            </div>
            <div className="space-y-2">
              <Label>Location</Label>
              <Select value={form.location} onValueChange={(v) => setForm({ ...form, location: v })}>
                <SelectTrigger><SelectValue placeholder="Select country" /></SelectTrigger>
                <SelectContent>
                  {countries.map((country: string) => <SelectItem key={country} value={country}>{country}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Currency Note</Label>
              <Input value={form.currencyNote} onChange={(event) => setForm({ ...form, currencyNote: event.target.value })} />
            </div>
          </div>

          <div className="space-y-3 rounded-lg border p-4">
            <div>
              <Label className="text-sm font-semibold">One-time package fee</Label>
              <p className="text-[11px] text-muted-foreground">Leave blank if this university does not offer a 6-year package.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Package (USD)</Label>
                <Input type="number" min="0" value={form.totalUsd} onChange={(event) => setForm({ ...form, totalUsd: event.target.value })} placeholder="23000" />
              </div>
              <div className="space-y-2">
                <Label>Package (RUB)</Label>
                <Input type="number" min="0" value={form.totalRub} onChange={(event) => setForm({ ...form, totalRub: event.target.value })} placeholder="Optional" />
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-lg border p-4">
            <div>
              <Label className="text-sm font-semibold">Year-wise fees</Label>
              <p className="text-[11px] text-muted-foreground">
                Select the university year. Some universities charge a different amount each year.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5, 6].map((year) => {
                const filled = Boolean(yearForms[year - 1]?.tuitionUsd || yearForms[year - 1]?.tuitionRub || yearForms[year - 1]?.totalUsd)
                return (
                  <Button
                    key={year}
                    type="button"
                    variant={editYear === String(year) ? 'default' : 'outline'}
                    size="sm"
                    className="h-8"
                    onClick={() => setEditYear(String(year))}
                  >
                    {yearFeeLabel(year)}
                    {filled ? <span className="ml-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400" /> : null}
                  </Button>
                )
              })}
            </div>

            <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
              Editing {yearFeeLabel(Number(editYear))} · session {formSession}
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Tuition (USD)</Label>
                <Input
                  type="number"
                  min="0"
                  value={activeYearForm.tuitionUsd}
                  onChange={(e) => {
                    const tuitionUsd = e.target.value
                    const shouldSyncTotal = !activeYearForm.totalUsd || activeYearForm.totalUsd === activeYearForm.tuitionUsd
                    updateActiveYear({ tuitionUsd, ...(shouldSyncTotal ? { totalUsd: tuitionUsd } : {}) })
                  }}
                  placeholder="6000"
                />
              </div>
              <div className="space-y-2">
                <Label>Tuition (RUB)</Label>
                <Input
                  type="number"
                  min="0"
                  value={activeYearForm.tuitionRub}
                  onChange={(e) => {
                    const tuitionRub = e.target.value
                    const shouldSyncTotal = !activeYearForm.totalRub || activeYearForm.totalRub === activeYearForm.tuitionRub
                    updateActiveYear({ tuitionRub, ...(shouldSyncTotal ? { totalRub: tuitionRub } : {}) })
                  }}
                  placeholder="Optional"
                />
              </div>
              <div className="space-y-2">
                <Label>Hostel charge (USD)</Label>
                <Input type="number" min="0" value={activeYearForm.hostelUsd} onChange={(e) => updateActiveYear({ hostelUsd: e.target.value })} placeholder="Leave blank if none" />
              </div>
              <div className="space-y-2">
                <Label>Hostel charge (RUB)</Label>
                <Input type="number" min="0" value={activeYearForm.hostelRub} onChange={(e) => updateActiveYear({ hostelRub: e.target.value })} placeholder="Leave blank if none" />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Hostel note</Label>
                <Input value={activeYearForm.hostelText} onChange={(e) => updateActiveYear({ hostelText: e.target.value })} placeholder="Included in tuition fee, if applicable" />
              </div>
              <div className="space-y-2">
                <Label>Mess charge (USD)</Label>
                <Input type="number" min="0" value={activeYearForm.messUsd} onChange={(e) => updateActiveYear({ messUsd: e.target.value })} placeholder="Leave blank if none" />
              </div>
              <div className="space-y-2">
                <Label>Mess charge (RUB)</Label>
                <Input type="number" min="0" value={activeYearForm.messRub} onChange={(e) => updateActiveYear({ messRub: e.target.value })} placeholder="Leave blank if none" />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Mess note</Label>
                <Input value={activeYearForm.messNote} onChange={(e) => updateActiveYear({ messNote: e.target.value })} placeholder="Optional, or Included" />
              </div>
              <div className="space-y-2">
                <Label>Year total (USD)</Label>
                <Input type="number" min="0" value={activeYearForm.totalUsd} onChange={(e) => updateActiveYear({ totalUsd: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Year total (RUB)</Label>
                <Input type="number" min="0" value={activeYearForm.totalRub} onChange={(e) => updateActiveYear({ totalRub: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Medical insurance (text)</Label>
                <Input value={activeYearForm.insuranceText} onChange={(e) => updateActiveYear({ insuranceText: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Medical insurance (RUB)</Label>
                <Input type="number" min="0" value={activeYearForm.insuranceRub} onChange={(e) => updateActiveYear({ insuranceRub: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Other charges (RUB)</Label>
                <Input type="number" min="0" value={activeYearForm.otherRub} onChange={(e) => updateActiveYear({ otherRub: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Admin charge (USD)</Label>
                <Input type="number" min="0" value={activeYearForm.adminCharge} onChange={(e) => updateActiveYear({ adminCharge: e.target.value })} />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave}>{editMode ? 'Save fee sheet' : 'Add university'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
