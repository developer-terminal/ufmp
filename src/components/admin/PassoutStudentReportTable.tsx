import { Fragment, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/utils/cn'
import { FEE_COLOR } from '@/utils/feeColors'
import { formatDate, formatStudentAmount, getStudentYearLabel } from '@/utils/format'
import { convertToUsd } from '@/utils/currencyConversion'
import type { FeeUpdateLog, PaymentHistoryItem, Student } from '@/types'

export type PassoutReportRow = {
  id: string
  name: string
  sdmId: string
  university: string
  session: string
  yearLabel: string
  totalDueUsd: number
  pendingUsd: number
  totalPaidUsd: number
  passoutDate: string
  reasonLabel: string
  markedBy: string
  student: Student
}

export function buildPassoutReportRows(students: Student[]): PassoutReportRow[] {
  return students
    .map((s) => ({
      id: s.id,
      name: s.name,
      sdmId: s.sdmId,
      university: s.university,
      session: s.session,
      yearLabel: getStudentYearLabel(s),
      totalDueUsd: convertToUsd(Math.abs(Number(s.totalFee || 0)), s.currency),
      pendingUsd: convertToUsd(Math.max(0, Number(s.pendingFee || 0)), s.currency),
      totalPaidUsd: convertToUsd(s.paidFee, s.currency),
      passoutDate: s.passedOutAt ? formatDate(s.passedOutAt) : '—',
      reasonLabel: s.passoutReason === 'auto' ? 'Auto (6th year complete)' : 'Manual',
      markedBy: s.passoutByAdminName || (s.passoutReason === 'auto' ? 'System' : '—'),
      student: s,
    }))
    .sort((a, b) => {
      const byDate = (b.student.passedOutAt || '').localeCompare(a.student.passedOutAt || '')
      if (byDate !== 0) return byDate
      return a.name.localeCompare(b.name)
    })
}

type Props = {
  rows: PassoutReportRow[]
  feeLogsByStudent: Map<string, FeeUpdateLog[]>
}

function PaymentHistoryBlock({ items, currency }: { items: PaymentHistoryItem[]; currency?: string }) {
  if (!items.length) {
    return <p className="text-xs text-muted-foreground py-2">No payment transactions recorded.</p>
  }
  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40">
            <TableHead className="text-xs">Date</TableHead>
            <TableHead className="text-xs">Inst.</TableHead>
            <TableHead className="text-xs">Mode</TableHead>
            <TableHead className="text-xs text-right">Amount</TableHead>
            <TableHead className="text-xs">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((pay, idx) => {
            const amt = Number(pay.amountUsd ?? pay.amount ?? 0)
            return (
              <TableRow key={pay.id || `${pay.date}-${idx}`}>
                <TableCell className="text-xs whitespace-nowrap">{formatDate(pay.date)}</TableCell>
                <TableCell className="text-xs">{pay.installmentNo ?? pay.installmentNumber ?? '—'}</TableCell>
                <TableCell className="text-xs">{pay.mode || '—'}</TableCell>
                <TableCell className={cn('text-xs text-right font-mono', FEE_COLOR.received)}>
                  {formatStudentAmount(amt, currency || 'USD')}
                </TableCell>
                <TableCell className="text-xs capitalize">{pay.status || 'success'}</TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

function FeeUpdateLogBlock({ logs }: { logs: FeeUpdateLog[] }) {
  if (!logs.length) {
    return <p className="text-xs text-muted-foreground py-2">No fee update audit entries.</p>
  }
  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40">
            <TableHead className="text-xs">When</TableHead>
            <TableHead className="text-xs">Admin</TableHead>
            <TableHead className="text-xs text-right">Total Due Δ</TableHead>
            <TableHead className="text-xs text-right">Pending Δ</TableHead>
            <TableHead className="text-xs text-right">Received Δ</TableHead>
            <TableHead className="text-xs">Installments</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {logs.map((log, idx) => (
            <TableRow key={log.id || `log-${idx}`}>
              <TableCell className="text-xs whitespace-nowrap">{formatDate(log.timestamp)}</TableCell>
              <TableCell className="text-xs">{log.adminName || log.adminEmail || '—'}</TableCell>
              <TableCell className="text-xs text-right font-mono">{log.delta?.totalFee ?? 0}</TableCell>
              <TableCell className="text-xs text-right font-mono">{log.delta?.pendingFee ?? 0}</TableCell>
              <TableCell className="text-xs text-right font-mono">{log.delta?.paidFee ?? 0}</TableCell>
              <TableCell className="text-xs">
                {(log.installmentChanges?.length ?? log.newValues?.installmentCount ?? 0) || '—'}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

export function PassoutStudentReportTable({ rows, feeLogsByStudent }: Props) {
  const [expandedId, setExpandedId] = useState<string | null>(null)

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-8" />
            <TableHead>Student</TableHead>
            <TableHead>SDM ID</TableHead>
            <TableHead>University</TableHead>
            <TableHead>Session</TableHead>
            <TableHead>Year</TableHead>
            <TableHead className={cn('text-right', FEE_COLOR.total)}>Total Due (USD)</TableHead>
            <TableHead className={cn('text-right', FEE_COLOR.pending)}>Pending (USD)</TableHead>
            <TableHead className={cn('text-right', FEE_COLOR.received)}>Total Received (USD)</TableHead>
            <TableHead>Passout Date</TableHead>
            <TableHead>Reason</TableHead>
            <TableHead>Marked By</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const open = expandedId === row.id
            const payments = row.student.paymentHistory || []
            const logs = feeLogsByStudent.get(row.id) || []
            return (
              <Fragment key={row.id}>
                <TableRow
                  className="cursor-pointer hover:bg-muted/40"
                  onClick={() => setExpandedId(open ? null : row.id)}
                >
                  <TableCell className="py-2">
                    {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  </TableCell>
                  <TableCell className="font-medium">{row.name}</TableCell>
                  <TableCell className="font-mono text-xs">{row.sdmId}</TableCell>
                  <TableCell className="text-sm max-w-[140px] truncate">{row.university}</TableCell>
                  <TableCell className="text-sm whitespace-nowrap">{row.session}</TableCell>
                  <TableCell className="text-xs">{row.yearLabel}</TableCell>
                  <TableCell className={cn('text-right font-mono text-sm', FEE_COLOR.total)}>
                    {formatStudentAmount(row.totalDueUsd, 'USD')}
                  </TableCell>
                  <TableCell className={cn('text-right font-mono text-sm', FEE_COLOR.pending)}>
                    {formatStudentAmount(row.pendingUsd, 'USD')}
                  </TableCell>
                  <TableCell className={cn('text-right font-mono text-sm', FEE_COLOR.received)}>
                    {formatStudentAmount(row.totalPaidUsd, 'USD')}
                  </TableCell>
                  <TableCell className="text-sm whitespace-nowrap">{row.passoutDate}</TableCell>
                  <TableCell>
                    <Badge variant={row.student.passoutReason === 'auto' ? 'success' : 'secondary'} className="text-[10px]">
                      {row.reasonLabel}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{row.markedBy}</TableCell>
                </TableRow>
                {open && (
                  <TableRow className="bg-muted/20 hover:bg-muted/20">
                    <TableCell colSpan={12} className="p-4 space-y-4">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                          Transaction history ({payments.length})
                        </p>
                        <PaymentHistoryBlock items={payments} currency={row.student.currency} />
                      </div>
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                          Fee updates ({logs.length})
                        </p>
                        <FeeUpdateLogBlock logs={logs} />
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            )
          })}
        </TableBody>
      </Table>

      {rows.length > 0 && (
        <p className="text-xs text-muted-foreground px-4 py-3 border-t">
          Click a row to expand full payment history and fee update audit trail.
        </p>
      )}
    </>
  )
}
