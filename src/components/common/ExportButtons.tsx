import { FileDown, FileSpreadsheet, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useApp } from '@/context/AppContext'
import { downloadCsv } from '@/utils/csv'

interface ExportButtonsProps {
  data?: any[]
  headers?: string[]
  filename?: string
  transformRow?: (item: any) => Array<string | number>
}

export function ExportButtons({ data, headers, filename = 'export.csv', transformRow }: ExportButtonsProps) {
  const { addToast } = useApp()

  const handleExport = (format: string) => {
    if (format === 'CSV' && data && headers && transformRow) {
      try {
        const rows = data.map(transformRow)
        downloadCsv(filename, headers, rows)
        addToast({ title: 'CSV export complete', description: `${filename} has been downloaded.`, variant: 'success' })
        return
      } catch (err) {
        addToast({ title: 'Export failed', description: 'Could not generate CSV file.', variant: 'error' })
        console.error(err)
        return
      }
    }
    addToast({ title: `Exporting ${format}`, description: `${format} export initiated (UI only).`, variant: 'info' })
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" size="sm" onClick={() => handleExport('PDF')}><FileText className="h-4 w-4 mr-2" /> PDF</Button>
      <Button variant="outline" size="sm" onClick={() => handleExport('Excel')}><FileSpreadsheet className="h-4 w-4 mr-2" /> Excel</Button>
      <Button variant="outline" size="sm" onClick={() => handleExport('CSV')}><FileDown className="h-4 w-4 mr-2" /> CSV</Button>
    </div>
  )
}
