import { useState } from 'react'
import { Download, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useApp } from '@/context/AppContext'
import { downloadStudentExport } from '@/utils/studentExport'
import type { StudentListParams } from '@/types/studentList'

interface StudentExportButtonProps {
  params: StudentListParams
  filename?: string
}

export function StudentExportButton({ params, filename = 'students.csv' }: StudentExportButtonProps) {
  const { addToast, logActivity } = useApp()
  const [busy, setBusy] = useState(false)

  const handleExport = async () => {
    const log = await logActivity('EXPORT_DATA', `Exported student records (${filename})`, true)
    if (!log) return
    setBusy(true)
    try {
      await downloadStudentExport(params, filename)
      addToast({
        title: 'Export complete',
        description: 'Downloaded matching student records (up to 20,000).',
        variant: 'success',
      })
    } catch (err: any) {
      addToast({ title: 'Export failed', description: err.message || 'Could not export students.', variant: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Button variant="outline" size="sm" className="h-8" onClick={() => void handleExport()} disabled={busy}>
      {busy ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Download className="h-4 w-4 mr-1.5" />}
      Export CSV
    </Button>
  )
}
