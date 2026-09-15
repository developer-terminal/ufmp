import { useMemo, useRef, useState } from 'react'
import { Database, FileDown, Loader2, Upload } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useUniversities } from '@/context/UniversityContext'
import { useSessions } from '@/context/SessionContext'
import { useApp } from '@/context/AppContext'
import { apiRequest } from '@/utils/api'
import { downloadMasterDataImportSample } from '@/utils/masterDataImportTemplate'
import { SESSIONS } from '@/constants'
import { formatStudyYearLabel } from '@/utils/academicYear'

type ImportReport = {
  inserted: number
  updated: number
  skipped: number
  invalid: number
  failed: number
  rowsRead: number
  paymentsSynced?: number
  invalidRows?: Array<{ excelRow: number; reason: string; studentName?: string; sdmId?: string }>
  errors?: string[]
  warnings?: Array<{ excelRow: number; message: string }>
  hasMore?: boolean
  nextIndex?: number
  totalValid?: number
}

const STUDY_YEARS = [1, 2, 3, 4, 5, 6]
const NONE = '__none__'

export default function AdminMasterData() {
  const { addToast } = useApp()
  const { catalogUniversities } = useUniversities()
  const { sessions } = useSessions()
  const fileRef = useRef<HTMLInputElement>(null)

  const [open, setOpen] = useState(false)
  const [university, setUniversity] = useState(NONE)
  const [session, setSession] = useState(NONE)
  const [year, setYear] = useState(NONE)
  const [fileName, setFileName] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [importing, setImporting] = useState(false)
  const [report, setReport] = useState<ImportReport | null>(null)

  const universityOptions = useMemo(
    () => catalogUniversities
      .filter((row) => row.status !== 'inactive')
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })),
    [catalogUniversities],
  )

  const sessionOptions = useMemo(() => {
    const names = [
      ...sessions.map((row) => row.name),
      ...SESSIONS.map((row) => row.name),
    ]
    return [...new Set(names.filter(Boolean))].sort((a, b) => b.localeCompare(a))
  }, [sessions])

  const resetForm = () => {
    setFile(null)
    setFileName('')
    setReport(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  const handleSample = () => {
    downloadMasterDataImportSample()
    addToast({
      title: 'Sample downloaded',
      description: 'Fill master-data-student-sample.csv, then use Import Master Data.',
      variant: 'success',
    })
  }

  const handleImport = async () => {
    if (!file) {
      addToast({ title: 'File required', description: 'Choose the filled CSV or Excel file.', variant: 'error' })
      return
    }

    setImporting(true)
    try {
      const CHUNK = 80
      let fromIndex = 0
      let combined: ImportReport = {
        inserted: 0,
        updated: 0,
        skipped: 0,
        invalid: 0,
        failed: 0,
        rowsRead: 0,
        paymentsSynced: 0,
        invalidRows: [],
        errors: [],
        warnings: [],
      }

      while (true) {
        const body = new FormData()
        body.append('file', file)
        body.append('fromIndex', String(fromIndex))
        body.append('limit', String(CHUNK))
        if (university !== NONE) body.append('university', university)
        if (session !== NONE) body.append('session', session)
        if (year !== NONE) body.append('year', year)

        const result = await apiRequest<ImportReport>('/api/students/master-import', {
          method: 'POST',
          body,
        })

        combined = {
          ...result,
          inserted: combined.inserted + (result.inserted || 0),
          updated: combined.updated + (result.updated || 0),
          skipped: combined.skipped + (result.skipped || 0),
          invalid: result.invalid || combined.invalid,
          failed: combined.failed + (result.failed || 0),
          rowsRead: result.rowsRead || combined.rowsRead,
          paymentsSynced: (combined.paymentsSynced || 0) + (result.paymentsSynced || 0),
          invalidRows: result.invalidRows?.length ? result.invalidRows : combined.invalidRows,
          errors: [...(combined.errors || []), ...(result.errors || [])].slice(0, 50),
          warnings: [...(combined.warnings || []), ...(result.warnings || [])].slice(0, 50),
        }
        setReport(combined)

        if (!result.hasMore) break
        fromIndex = Number(result.nextIndex || fromIndex + CHUNK)
      }

      const imported = combined.inserted + combined.updated
      if (imported === 0 && ((combined.invalid || 0) > 0 || (combined.failed || 0) > 0)) {
        addToast({
          title: 'Import had errors',
          description: `${combined.invalid || combined.failed} row(s) could not be imported. Check the summary below.`,
          variant: 'error',
        })
      } else {
        addToast({
          title: 'Master data import complete',
          description: `${combined.inserted} added, ${combined.updated} updated${combined.paymentsSynced ? `, ${combined.paymentsSynced} payments synced` : ''}${combined.invalid ? `, ${combined.invalid} skipped` : ''}.`,
          variant: combined.invalid || combined.failed ? 'warning' : 'success',
        })
      }
    } catch (err: any) {
      addToast({
        title: 'Import failed',
        description: err?.message || 'Could not import master data.',
        variant: 'error',
      })
    } finally {
      setImporting(false)
    }
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Admin' }, { label: 'Master Data' }]} />

      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Database className="h-6 w-6 text-primary" />
          Master Data
        </h1>
        <p className="text-sm text-muted-foreground mt-1 max-w-3xl">
          Import previous student records — personal details, fee totals (including Mess and Admin),
          year-wise fee calculations, installment submissions, and payment history. Each SDM ID is unique:
          if the student already exists, personal fields stay; Mess/Admin amounts in the file update the ledger.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Student master import</CardTitle>
          <CardDescription>
            Download the sample CSV, fill one student per row (Mess/Admin due, received, pending, and
            opted-in), then import. SDM ID is unique: existing students are never duplicated. Personal
            portal data stays; Mess and Admin columns in the file update those fees.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button type="button" variant="outline" onClick={handleSample}>
            <FileDown className="h-4 w-4 mr-2" />
            Sample CSV
          </Button>
          <Button type="button" onClick={() => setOpen(true)}>
            <Upload className="h-4 w-4 mr-2" />
            Import Master Data
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">What the sample covers</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2">
          <p>
            <span className="font-medium text-foreground">Personal:</span> name, SDM ID, contact, passport,
            address, parents/guardian, hostel block/room, status, remark.
          </p>
          <p>
            <span className="font-medium text-foreground">Academic:</span> university, session, year of study,
            course, branch, counsellor, admission type, fee mode/currency.
          </p>
          <p>
            <span className="font-medium text-foreground">Fees:</span> after Hostel Room — Fixed Tuition / Mess / Admin + Total Fixed,
            then Received Tuition / Mess / Admin + Total Received, then Pending Tuition / Mess / Admin + Total Pending.
            Mess and Admin opted-in flags and hostel fee follow. Year rows include Y1–Y3 tuition + mess + Admin in the sample
            (add Y4–Y6 the same way). Installments 1–6 with amount, date, mode, rate, retain by, status, and applied to
            (Tuition / Mess / Admin).
          </p>
          <p>
            Empty Branch becomes Other Branch, empty Agent becomes Other Agent, and a missing SDM ID
            is generated as RUS-UNIVERSITYCODE-100001. Personal portal fields still win on existing students.
            Filled Mess / Admin columns update those add-ons for that SDM ID. Other Charges is accepted as Admin.
          </p>
        </CardContent>
      </Card>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) resetForm()
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Import Master Data</DialogTitle>
            <DialogDescription>
              Upload the filled master-data CSV or Excel file. After Hostel Room, include Fixed Tuition / Mess / Admin
              and Total Fixed Fees, then Received, then Pending, plus Mess Opted In and Admin Opted In.
              University, session, and year defaults are optional — use them only when those columns
              are blank in the file.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 py-1">
            <div className="space-y-1.5">
              <Label>Default university (optional)</Label>
              <Select value={university} onValueChange={setUniversity}>
                <SelectTrigger><SelectValue placeholder="Use values from CSV" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Use values from CSV</SelectItem>
                  {universityOptions.map((row) => (
                    <SelectItem key={row.id || row.code} value={row.code || row.name}>
                      {row.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Default session (optional)</Label>
              <Select value={session} onValueChange={setSession}>
                <SelectTrigger><SelectValue placeholder="Use values from CSV" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Use values from CSV</SelectItem>
                  {sessionOptions.map((name) => (
                    <SelectItem key={name} value={name}>{name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Default year (optional)</Label>
              <Select value={year} onValueChange={setYear}>
                <SelectTrigger><SelectValue placeholder="Use values from CSV" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Use values from CSV</SelectItem>
                  {STUDY_YEARS.map((value) => (
                    <SelectItem key={value} value={String(value)}>{formatStudyYearLabel(value)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Filled file</Label>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="block w-full text-sm file:mr-3 file:rounded-md file:border file:bg-muted file:px-3 file:py-1.5 file:text-xs file:font-medium"
                onChange={(event) => {
                  const next = event.target.files?.[0] || null
                  setFile(next)
                  setFileName(next?.name || '')
                  setReport(null)
                }}
              />
              {fileName && <p className="text-xs text-muted-foreground">{fileName}</p>}
            </div>

            {report && (
              <div className="rounded-md border bg-muted/30 px-3 py-2 text-xs space-y-1">
                <p>
                  <span className="font-medium text-foreground">{report.rowsRead}</span> rows read
                  {' · '}
                  <span className="font-medium text-foreground">{report.inserted}</span> added
                  {' · '}
                  <span className="font-medium text-foreground">{report.updated}</span> updated
                  {' · '}
                  <span className="font-medium text-foreground">{report.paymentsSynced || 0}</span> payments
                  {' · '}
                  <span className="font-medium text-foreground">{report.invalid}</span> invalid
                </p>
                {report.invalidRows && report.invalidRows.length > 0 && (
                  <ul className="max-h-32 overflow-y-auto space-y-0.5 text-destructive">
                    {report.invalidRows.slice(0, 8).map((row) => (
                      <li key={`${row.excelRow}-${row.sdmId || row.reason}`}>
                        Row {row.excelRow}: {row.reason}
                      </li>
                    ))}
                  </ul>
                )}
                {report.errors && report.errors.length > 0 && (
                  <ul className="max-h-24 overflow-y-auto space-y-0.5 text-destructive">
                    {report.errors.slice(0, 5).map((message) => (
                      <li key={message}>{message}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" onClick={handleSample}>
              <FileDown className="h-3.5 w-3.5 mr-1" />
              Sample CSV
            </Button>
            <Button type="button" onClick={() => void handleImport()} disabled={importing}>
              {importing ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Upload className="h-3.5 w-3.5 mr-1" />}
              {importing ? 'Importing…' : 'Import'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
