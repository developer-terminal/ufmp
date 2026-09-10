import { FileDown, FileSpreadsheet, ChevronDown, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useApp } from '@/context/AppContext'
import { downloadCsv, downloadExcel } from '@/utils/csv'

interface ExportButtonsProps {
  data?: any[]
  allData?: any[]
  headers?: string[]
  filename?: string
  transformRow?: (item: any, index: number) => Array<string | number | boolean>
  /** Optional rows written above the main header table (e.g. summary totals). */
  leadingRows?: Array<Array<string | number | boolean>>
}

export function ExportButtons({
  data = [],
  allData,
  headers,
  filename = 'export',
  transformRow,
  leadingRows,
}: ExportButtonsProps) {
  const { addToast, logActivity } = useApp()

  const defaultTransform = (item: any): Array<string | number | boolean> => {
    if (typeof item === 'object' && item !== null) {
      return Object.values(item).map((v: any) => (typeof v === 'object' ? JSON.stringify(v) : ((v ?? '') as string | number | boolean)))
    }
    return [String(item)]
  }

  const defaultHeaders = headers || (data.length > 0 && typeof data[0] === 'object' ? Object.keys(data[0]) : ['Value'])
  const rowTransformer = transformRow || defaultTransform

  const executeExport = async (exportFormat: 'Excel' | 'CSV', dataset: any[], datasetType: 'filtered' | 'complete') => {
    if (!dataset || dataset.length === 0) {
      addToast({ title: 'Export failed', description: 'No records available to export.', variant: 'error' })
      return
    }

    const baseFilename = filename.replace(/\.(csv|xlsx|pdf)$/i, '') + (datasetType === 'complete' ? '-complete' : '-filtered')

    const log = await logActivity(
      'EXPORT_DATA',
      `Exported ${dataset.length} records to ${baseFilename}.${exportFormat === 'Excel' ? 'xlsx' : 'csv'}`,
      true
    )

    if (!log) {
      return
    }

    try {
      const dataRows = dataset.map(rowTransformer)
      const exportHeaders = defaultHeaders
      const prefix = leadingRows && leadingRows.length > 0
        ? [...leadingRows, []]
        : []

      if (exportFormat === 'Excel') {
        downloadExcel(baseFilename, exportHeaders, dataRows, prefix)
        addToast({ title: 'Excel Export Complete', description: `Downloaded ${dataset.length} records to ${baseFilename}.xlsx`, variant: 'success' })
      } else {
        downloadCsv(baseFilename, exportHeaders, dataRows, prefix)
        addToast({ title: 'CSV Export Complete', description: `Downloaded ${dataset.length} records to ${baseFilename}.csv`, variant: 'success' })
      }
    } catch (err) {
      console.error('Export error:', err)
      addToast({ title: 'Export failed', description: `Could not generate ${exportFormat} file.`, variant: 'error' })
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="gap-2">
            <Download className="h-4 w-4 text-emerald-600" />
            <span>Export Data</span>
            <ChevronDown className="h-3.5 w-3.5 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Filtered Data ({data.length} entries)
          </DropdownMenuLabel>
          <DropdownMenuItem onClick={() => executeExport('Excel', data, 'filtered')} className="cursor-pointer">
            <FileSpreadsheet className="h-4 w-4 mr-2 text-emerald-600" /> Excel (.xlsx) - Filtered
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => executeExport('CSV', data, 'filtered')} className="cursor-pointer">
            <FileDown className="h-4 w-4 mr-2 text-blue-600" /> CSV (.csv) - Filtered
          </DropdownMenuItem>

          {allData && allData.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Complete Dataset ({allData.length} entries)
              </DropdownMenuLabel>
              <DropdownMenuItem onClick={() => executeExport('Excel', allData, 'complete')} className="cursor-pointer">
                <FileSpreadsheet className="h-4 w-4 mr-2 text-emerald-600" /> Excel (.xlsx) - Complete
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => executeExport('CSV', allData, 'complete')} className="cursor-pointer">
                <FileDown className="h-4 w-4 mr-2 text-blue-600" /> CSV (.csv) - Complete
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
