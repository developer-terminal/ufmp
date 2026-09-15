import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/utils/cn'
import { FEE_COLOR } from '@/utils/feeColors'
import { formatStudentAmount } from '@/utils/format'
import type { MasterInstallment, MasterStudentRow } from '@/utils/masterStudentReport'

type Props = {
  rows: MasterStudentRow[]
  maxInstallments: number
}

function installmentFor(row: MasterStudentRow, no: number): MasterInstallment | undefined {
  return row.installments.find((item) => item.no === no)
}

function InstallmentCell({ item }: { item?: MasterInstallment }) {
  if (!item) {
    return <span className="text-muted-foreground">—</span>
  }
  return (
    <div className="space-y-0.5 min-w-[8.5rem]">
      <div className="font-medium whitespace-nowrap">{item.amountLabel}</div>
      <div className="text-[11px] text-muted-foreground whitespace-nowrap">
        Rate {item.rateLabel}
      </div>
      <div className="text-[11px] whitespace-nowrap">{item.mode}</div>
    </div>
  )
}

export function MasterStudentReportTable({ rows, maxInstallments }: Props) {
  const instCols = Math.max(0, maxInstallments)

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="sticky left-0 z-20 min-w-[10rem] bg-background">Student Name</TableHead>
          <TableHead className="sticky left-[10rem] z-20 min-w-[8rem] bg-background">Student SDM ID</TableHead>
          <TableHead className="min-w-[9rem]">University</TableHead>
          <TableHead className="min-w-[7rem]">Session</TableHead>
          <TableHead className="min-w-[8rem]">Fee Type (Yearly/Package)</TableHead>
          <TableHead className={cn('min-w-[7rem]', FEE_COLOR.total)}>Fixed Fees</TableHead>
          <TableHead className={cn('min-w-[7rem]', FEE_COLOR.pending)}>Pending Fees</TableHead>
          <TableHead className={cn('min-w-[7rem]', FEE_COLOR.received)}>Paid Fees</TableHead>
          <TableHead className={cn('min-w-[7rem]', FEE_COLOR.total)}>Mess Due</TableHead>
          <TableHead className={cn('min-w-[7rem]', FEE_COLOR.received)}>Mess Received</TableHead>
          <TableHead className={cn('min-w-[7rem]', FEE_COLOR.pending)}>Mess Pending</TableHead>
          <TableHead className={cn('min-w-[7rem]', FEE_COLOR.total)}>OTAC Due</TableHead>
          <TableHead className={cn('min-w-[7rem]', FEE_COLOR.received)}>OTAC Received</TableHead>
          <TableHead className={cn('min-w-[7rem]', FEE_COLOR.pending)}>OTAC Pending</TableHead>
          <TableHead className="min-w-[8rem]">Payment Mode</TableHead>
          <TableHead className="min-w-[12rem]">Retain By / Office</TableHead>
          {Array.from({ length: instCols }, (_, index) => (
            <TableHead key={`inst-${index + 1}`} className="min-w-[9.5rem]">
              <div className="font-semibold">Instalment {index + 1}</div>
              <div className="text-[11px] font-normal text-muted-foreground mt-0.5">
                Amount, conversion rate, mode
              </div>
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id}>
            <TableCell className="sticky left-0 z-10 bg-background font-medium whitespace-nowrap">
              {row.name}
            </TableCell>
            <TableCell className="sticky left-[10rem] z-10 bg-background font-mono text-xs whitespace-nowrap">
              {row.sdmId}
            </TableCell>
            <TableCell className="text-sm max-w-[160px] truncate" title={row.university}>
              {row.university}
            </TableCell>
            <TableCell className="whitespace-nowrap text-muted-foreground">{row.session}</TableCell>
            <TableCell className="whitespace-nowrap">{row.feeType}</TableCell>
            <TableCell className="whitespace-nowrap font-mono text-sm">
              {formatStudentAmount(row.fixedFeeUsd, 'USD')}
            </TableCell>
            <TableCell className={cn('whitespace-nowrap font-mono text-sm', FEE_COLOR.pending)}>
              {formatStudentAmount(row.pendingFeeUsd, 'USD')}
            </TableCell>
            <TableCell className={cn('whitespace-nowrap font-mono text-sm', FEE_COLOR.received)}>
              {formatStudentAmount(row.paidFeeUsd, 'USD')}
            </TableCell>
            <TableCell className="whitespace-nowrap font-mono text-sm">
              {formatStudentAmount(row.messDueUsd, 'USD')}
            </TableCell>
            <TableCell className={cn('whitespace-nowrap font-mono text-sm', FEE_COLOR.received)}>
              {formatStudentAmount(row.messReceivedUsd, 'USD')}
            </TableCell>
            <TableCell className={cn('whitespace-nowrap font-mono text-sm', FEE_COLOR.pending)}>
              {formatStudentAmount(row.messPendingUsd, 'USD')}
            </TableCell>
            <TableCell className="whitespace-nowrap font-mono text-sm">
              {formatStudentAmount(row.otacDueUsd, 'USD')}
            </TableCell>
            <TableCell className={cn('whitespace-nowrap font-mono text-sm', FEE_COLOR.received)}>
              {formatStudentAmount(row.otacReceivedUsd, 'USD')}
            </TableCell>
            <TableCell className={cn('whitespace-nowrap font-mono text-sm', FEE_COLOR.pending)}>
              {formatStudentAmount(row.otacPendingUsd, 'USD')}
            </TableCell>
            <TableCell className="text-xs max-w-[12rem]" title={row.paymentMode}>
              {row.paymentMode}
            </TableCell>
            <TableCell className="text-xs max-w-[14rem]" title={row.retainBy}>
              {row.retainBy}
            </TableCell>
            {Array.from({ length: instCols }, (_, index) => (
              <TableCell key={`${row.id}-inst-${index + 1}`}>
                <InstallmentCell item={installmentFor(row, index + 1)} />
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
