import { useMemo, useRef, useState } from 'react'
import { FileDown, Loader2, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useUniversities } from '@/context/UniversityContext'
import { useSessions } from '@/context/SessionContext'
import { useApp } from '@/context/AppContext'
import { apiRequest } from '@/utils/api'
import { downloadStudentImportSample } from '@/utils/studentImportTemplate'
import { SESSIONS } from '@/constants'
import { formatStudyYearLabel } from '@/utils/academicYear'

type ImportReport = {
  inserted: number
  updated: number
  unchanged: number
  skipped: number
  invalid: number
  failed: number
  rowsRead: number
  university?: string
  session?: string
  year?: string
  invalidRows?: Array<{ excelRow: number; reason: string; studentName?: string; sdmId?: string }>
  errors?: string[]
}

const STUDY_YEARS = [1, 2, 3, 4, 5, 6]

type Props = {
  onImported?: () => void
  compact?: boolean
}

export function StudentImportButtons({ onImported, compact = true }: Props) {
  const { addToast } = useApp()
  const { catalogUniversities } = useUniversities()
  const { sessions } = useSessions()
  const fileRef = useRef<HTMLInputElement>(null)

  const [open, setOpen] = useState(false)
  const [university, setUniversity] = useState('')
  const [session, setSession] = useState('')
  const [year, setYear] = useState('')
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

  const buttonClass = compact ? 'h-8' : 'h-10'
  const resetForm = () => {
    setFile(null)
    setFileName('')
    setReport(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  const handleSample = () => {
    downloadStudentImportSample()
  }

  const handleImport = async () => {
    if (!university) {
      addToast({ title: 'University required', description: 'Select a university before importing.', variant: 'error' })
      return
    }
    if (!session) {
      addToast({ title: 'Session required', description: 'Select an admission session before importing.', variant: 'error' })
      return
    }
    if (!year) {
      addToast({ title: 'Year required', description: 'Select year of study before importing.', variant: 'error' })
      return
    }
    if (!file) {
      addToast({ title: 'File required', description: 'Choose the filled CSV or Excel file.', variant: 'error' })
      return
    }

    setImporting(true)
    try {
      const body = new FormData()
      body.append('file', file)
      body.append('university', university)
      body.append('session', session)
      body.append('year', year)
      const result = await apiRequest<ImportReport>('/api/students/import', {
        method: 'POST',
        body,
      })
      setReport(result)
      const imported = (result.inserted || 0) + (result.updated || 0)
      if (imported === 0 && (result.invalid || 0) > 0) {
        addToast({
          title: 'Import had errors',
          description: `${result.invalid} row${result.invalid === 1 ? '' : 's'} could not be imported. Check the summary below.`,
          variant: 'error',
        })
      } else {
        addToast({
          title: 'Import complete',
          description: `${result.inserted} added, ${result.updated} updated${result.invalid ? `, ${result.invalid} skipped` : ''}.`,
          variant: result.invalid ? 'warning' : 'success',
        })
        onImported?.()
      }
    } catch (err: any) {
      addToast({
        title: 'Import failed',
        description: err?.message || 'Could not import students.',
        variant: 'error',
      })
    } finally {
      setImporting(false)
    }
  }

  return (
    <>
      <Button type="button" variant="outline" size="sm" className={buttonClass} onClick={handleSample}>
        <FileDown className="h-3.5 w-3.5 mr-1" />
        Sample CSV
      </Button>
      <Button type="button" variant="outline" size="sm" className={buttonClass} onClick={() => setOpen(true)}>
        <Upload className="h-3.5 w-3.5 mr-1" />
        Import Data
      </Button>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) resetForm()
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Import Students</DialogTitle>
            <DialogDescription>
              Download the sample CSV, fill student rows in Excel, then import for one university, session, and year.
              SDM ID is unique — existing students are updated only with blank fields; portal data is kept.
              Use this dialog for a few hundred rows. For thousands of students, run
              scripts/import-excel.ts --dry-run then --upsert on this machine.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 py-1">
            <div className="space-y-1.5">
              <Label>University</Label>
              <Select value={university} onValueChange={setUniversity}>
                <SelectTrigger><SelectValue placeholder="Select university" /></SelectTrigger>
                <SelectContent>
                  {universityOptions.map((row) => (
                    <SelectItem key={row.id || row.code} value={row.code || row.name}>
                      {row.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Session</Label>
              <Select value={session} onValueChange={setSession}>
                <SelectTrigger><SelectValue placeholder="Select session" /></SelectTrigger>
                <SelectContent>
                  {sessionOptions.map((name) => (
                    <SelectItem key={name} value={name}>{name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Year</Label>
              <Select value={year} onValueChange={setYear}>
                <SelectTrigger><SelectValue placeholder="Select year of study" /></SelectTrigger>
                <SelectContent>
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
              <p className="text-[11px] text-muted-foreground">
                Session, university, and year columns in the file are optional. Values selected above are applied to every student.
              </p>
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
    </>
  )
}
