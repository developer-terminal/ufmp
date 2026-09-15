import { motion } from 'framer-motion'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/utils/cn'
import { Card, CardContent } from '@/components/ui/card'
import { titleCaseText } from '@/utils/titleCase'
import type { StatCardField } from '@/components/common/StatCard'

type SplitVariant = 'primary' | 'info'

interface SplitStatCardProps {
  title?: string
  /** Large total shown under the title, above the Amount / Students split. */
  headline?: string
  headlineCaption?: string
  leftLabel: string
  leftValue: string | number
  leftCaption?: string
  rightLabel: string
  rightValue: string | number
  rightCaption?: string
  icon: LucideIcon
  className?: string
  variant?: SplitVariant
  /** Smaller values for currency amounts. */
  compactValues?: boolean
  breakdown?: StatCardField[]
}

const variantStyles: Record<SplitVariant, {
  card: string
  icon: string
  label: string
  value: string
  divider: string
}> = {
  primary: {
    card: 'border-primary/20 bg-primary/5',
    icon: 'bg-primary/10 text-primary',
    label: 'text-primary/80',
    value: 'text-primary',
    divider: 'divide-primary/15',
  },
  info: {
    card: 'border-blue-500/20 bg-blue-500/5',
    icon: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
    label: 'text-blue-600/80 dark:text-blue-400/80',
    value: 'text-blue-600 dark:text-blue-400',
    divider: 'divide-blue-500/15',
  },
}

export function SplitStatCard({
  title,
  headline,
  headlineCaption,
  leftLabel,
  leftValue,
  leftCaption,
  rightLabel,
  rightValue,
  rightCaption,
  icon: Icon,
  className,
  variant = 'primary',
  compactValues = false,
  breakdown,
}: SplitStatCardProps) {
  const styles = variantStyles[variant]
  const hasBreakdown = Boolean(breakdown && breakdown.length > 0)

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="h-full"
    >
      <Card
        className={cn(
          'h-full overflow-hidden border transition-shadow hover:shadow-md',
          styles.card,
          className,
        )}
      >
        <CardContent className="p-5 h-full flex flex-col justify-start gap-4">
          <div className="flex items-start justify-between gap-3">
            {title ? (
              <p className={cn('text-xs font-semibold uppercase tracking-wider leading-snug min-w-0 pt-0.5', styles.label)}>
                {titleCaseText(title)}
              </p>
            ) : (
              <p className={cn('text-xs font-semibold uppercase tracking-wider leading-snug min-w-0 pt-0.5', styles.label)}>
                {`${titleCaseText(leftLabel)} & ${titleCaseText(rightLabel)}`}
              </p>
            )}
            <div className={cn('rounded-xl p-3 shrink-0', styles.icon)}>
              <Icon className="h-5 w-5" />
            </div>
          </div>

          {headline ? (
            <div className="space-y-1 min-w-0">
              <p className={cn('text-2xl font-bold tracking-tight leading-none break-words', styles.value)}>
                {headline}
              </p>
              {headlineCaption ? (
                <p className="text-[11px] italic text-muted-foreground leading-snug">{headlineCaption}</p>
              ) : null}
            </div>
          ) : null}

          <div className={cn('grid grid-cols-2 divide-x min-w-0', styles.divider)}>
            <div className="flex flex-col items-center justify-center text-center px-2 py-1 min-w-0">
              <p className={cn('text-[11px] font-semibold uppercase tracking-wider leading-snug', styles.label)}>
                {titleCaseText(leftLabel)}
              </p>
              <p className={cn(
                'mt-2 font-bold tracking-tight tabular-nums leading-tight break-words max-w-full',
                compactValues ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl',
                styles.value,
              )}
              >
                {leftValue}
              </p>
              {leftCaption ? (
                <p className={cn('mt-1.5 text-xs font-semibold tabular-nums leading-snug break-words max-w-full', styles.value)}>
                  {leftCaption}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col items-center justify-center text-center px-2 py-1 min-w-0">
              <p className={cn('text-[11px] font-semibold uppercase tracking-wider leading-snug', styles.label)}>
                {titleCaseText(rightLabel)}
              </p>
              <p className={cn(
                'mt-2 font-bold tracking-tight tabular-nums leading-tight break-words max-w-full',
                compactValues ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl',
                styles.value,
              )}
              >
                {rightValue}
              </p>
              {rightCaption ? (
                <p className={cn('mt-1.5 text-xs font-semibold tabular-nums leading-snug break-words max-w-full', styles.value)}>
                  {rightCaption}
                </p>
              ) : null}
            </div>
          </div>

          {hasBreakdown && (
            <div className="space-y-0.5 pt-1">
              {breakdown!.map((item, index) => (
                <div
                  key={`${item.label}-${index}`}
                  className="flex items-baseline justify-between gap-3 text-[11px] italic text-muted-foreground"
                >
                  <span className="shrink-0">{titleCaseText(item.label)}</span>
                  <span className={cn('text-right tabular-nums not-italic font-medium', styles.value, 'opacity-90')}>
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  )
}
