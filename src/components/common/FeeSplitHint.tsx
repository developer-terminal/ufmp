import { ChevronDown, ChevronUp } from 'lucide-react'
import { cn } from '@/utils/cn'
import { FEE_COLOR } from '@/utils/feeColors'
import { studentFeeBifurcation } from '@/utils/feeAddOns'
import { convertToUsd, formatStudentAmountUsd } from '@/utils/currencyConversion'
import { formatStudentAmount } from '@/utils/format'

export function FeeSplitHint({ text }: { text: string | null | undefined }) {
  if (!text) return null
  return (
    <div className="text-[10px] font-normal text-muted-foreground leading-tight" title="Tuition · Mess · Admin">
      {text}
    </div>
  )
}

type SplitStudent = Parameters<typeof studentFeeBifurcation>[0]

function formatSplitAmount(amount: number, currency: string, native: boolean) {
  return native
    ? formatStudentAmount(amount, currency)
    : formatStudentAmountUsd(convertToUsd(amount, currency), 'USD')
}

/** Tuition / Mess / Admin due, received, and pending — shown after clicking a student name. */
export function FeeSplitDetail({
  student,
  native = false,
}: {
  student: SplitStudent
  native?: boolean
}) {
  const bi = studentFeeBifurcation(student)
  const currency = bi.due.currency
  const rows = [
    { key: 'tuition', label: 'Tuition', due: bi.due.tuition, received: bi.paid.tuition, pending: bi.pending.tuition },
    { key: 'mess', label: 'Mess', due: bi.due.mess, received: bi.paid.mess, pending: bi.pending.mess },
    { key: 'otac', label: 'Admin', due: bi.due.otac, received: bi.paid.otac, pending: bi.pending.otac },
  ]

  return (
    <div className="max-w-lg rounded-md border bg-background/80 px-3 py-2">
      <div className="grid grid-cols-4 gap-x-3 gap-y-1 text-[11px] tabular-nums">
        <div className="text-muted-foreground font-medium">Component</div>
        <div className={cn('text-right font-medium', FEE_COLOR.total)}>Due</div>
        <div className={cn('text-right font-medium', FEE_COLOR.received)}>Received</div>
        <div className={cn('text-right font-medium', FEE_COLOR.pending)}>Pending</div>
        {rows.map((row) => (
          <div key={row.key} className="contents">
            <div className="font-semibold text-foreground">{row.label}</div>
            <div className={cn('text-right', FEE_COLOR.total)}>
              {formatSplitAmount(row.due, currency, native)}
            </div>
            <div className={cn('text-right', FEE_COLOR.received)}>
              {formatSplitAmount(row.received, currency, native)}
            </div>
            <div className={cn('text-right', row.pending > 0 ? FEE_COLOR.pending : 'text-muted-foreground')}>
              {row.pending === 0 ? '—' : formatSplitAmount(row.pending, currency, native)}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function StudentNameFeeToggle({
  name,
  expanded,
  onToggle,
  className,
}: {
  name: string
  expanded: boolean
  onToggle: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      data-no-drag
      title={expanded ? 'Hide Tuition, Mess and Admin' : 'Show Tuition, Mess and Admin'}
      className={cn(
        'font-semibold hover:text-primary truncate text-left inline-flex items-center gap-0.5 max-w-full',
        expanded && 'text-primary',
        className,
      )}
    >
      <span className="truncate">{name}</span>
      {expanded
        ? <ChevronUp className="h-3 w-3 shrink-0 text-muted-foreground" />
        : <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground" />}
    </button>
  )
}
