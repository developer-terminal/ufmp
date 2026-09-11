import { motion } from 'framer-motion'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/utils/cn'
import { Card, CardContent } from '@/components/ui/card'
import { titleCaseText } from '@/utils/titleCase'
import type { StatCardField } from '@/components/common/StatCard'

type SplitVariant = 'primary' | 'info'

interface SplitStatCardProps {
  title?: string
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
        <CardContent className="relative p-5 h-full flex flex-col justify-between gap-3">
          <div className={cn('absolute right-4 top-4 rounded-xl p-3', styles.icon)}>
            <Icon className="h-5 w-5" />
          </div>

          {title ? (
            <p className={cn('text-xs font-semibold uppercase tracking-wider leading-snug pr-14', styles.label)}>
              {titleCaseText(title)}
            </p>
          ) : null}

          <div className={cn('grid grid-cols-2 divide-x pr-14', styles.divider)}>
            <div className="flex flex-col items-center justify-center text-center px-2 py-1">
              <p className={cn('text-[11px] font-semibold uppercase tracking-wider leading-snug', styles.label)}>
                {titleCaseText(leftLabel)}
              </p>
              <p className={cn(
                'mt-2 font-bold tracking-tight tabular-nums leading-none break-words',
                compactValues ? 'text-lg sm:text-xl' : 'text-3xl',
                styles.value,
              )}
              >
                {leftValue}
              </p>
              {leftCaption ? (
                <p className="mt-1 text-[11px] italic text-muted-foreground leading-snug">{leftCaption}</p>
              ) : null}
            </div>
            <div className="flex flex-col items-center justify-center text-center px-2 py-1">
              <p className={cn('text-[11px] font-semibold uppercase tracking-wider leading-snug', styles.label)}>
                {titleCaseText(rightLabel)}
              </p>
              <p className={cn(
                'mt-2 font-bold tracking-tight tabular-nums leading-none break-words',
                compactValues ? 'text-lg sm:text-xl' : 'text-3xl',
                styles.value,
              )}
              >
                {rightValue}
              </p>
              {rightCaption ? (
                <p className="mt-1 text-[11px] italic text-muted-foreground leading-snug">{rightCaption}</p>
              ) : null}
            </div>
          </div>

          {hasBreakdown && (
            <div className="space-y-0.5 pt-1 pr-14">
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
