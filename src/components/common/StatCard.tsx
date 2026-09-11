import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/utils/cn'
import { Card, CardContent } from '@/components/ui/card'
import { titleCaseText } from '@/utils/titleCase'

export interface StatCardField {
  label: string
  value: string
}

interface StatCardProps {
  title: string
  value?: ReactNode
  subtitle?: string
  /** Exact amount under a compact headline; italic, not title-cased. */
  exactAmount?: ReactNode
  /** Extra line under the value; not title-cased (use for exact labels). */
  caption?: ReactNode
  fields?: StatCardField[]
  breakdown?: StatCardField[]
  icon: LucideIcon
  trend?: { value: number; label: string }
  /** primary = default indigo; info = blue (totals); success = green (paid); danger = red (pending) */
  variant?: 'default' | 'primary' | 'info' | 'success' | 'warning' | 'danger'
  className?: string
}

const variantStyles = {
  default: 'bg-card',
  primary: 'bg-primary/5 border-primary/20',
  info: 'bg-blue-500/5 border-blue-500/20',
  success: 'bg-emerald-500/5 border-emerald-500/20',
  warning: 'bg-amber-500/5 border-amber-500/20',
  danger: 'bg-red-500/5 border-red-500/20',
}

const iconStyles = {
  default: 'bg-muted text-muted-foreground',
  primary: 'bg-primary/10 text-primary',
  info: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  success: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  warning: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  danger: 'bg-red-500/10 text-red-600 dark:text-red-400',
}

const valueStyles = {
  default: 'text-foreground',
  primary: 'text-primary',
  info: 'text-blue-600 dark:text-blue-400',
  success: 'text-emerald-600 dark:text-emerald-400',
  warning: 'text-amber-600 dark:text-amber-400',
  danger: 'text-red-600 dark:text-red-400',
}

const titleStyles = {
  default: 'text-muted-foreground',
  primary: 'text-primary/80',
  info: 'text-blue-600/80 dark:text-blue-400/80',
  success: 'text-emerald-600/80 dark:text-emerald-400/80',
  warning: 'text-amber-600/80 dark:text-amber-400/80',
  danger: 'text-red-600/80 dark:text-red-400/80',
}

export function StatCard({ title, value, subtitle, exactAmount, caption, fields, breakdown, icon: Icon, trend, variant = 'default', className }: StatCardProps) {
  const hasFields = Boolean(fields && fields.length > 0)
  const hasBreakdown = Boolean(breakdown && breakdown.length > 0)

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="h-full">
      <Card className={cn('h-full overflow-hidden transition-shadow hover:shadow-md border flex flex-col justify-between', variantStyles[variant], className)}>
        <CardContent className="p-5 h-full flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2 min-w-0 flex-1">
              <p className={cn('text-xs font-semibold uppercase tracking-wider leading-snug', titleStyles[variant])}>
                {titleCaseText(title)}
              </p>
              {(value != null && value !== '') || (exactAmount != null && exactAmount !== '') ? (
                <div className="space-y-1">
                  {value != null && value !== '' && (
                    <div className={cn('text-2xl font-bold tracking-tight leading-none break-words', valueStyles[variant])}>
                      {value}
                    </div>
                  )}
                  {exactAmount != null && exactAmount !== '' && (
                    <p className="text-[11px] italic text-muted-foreground leading-snug">
                      {exactAmount}
                    </p>
                  )}
                </div>
              ) : null}
              {hasFields && (
                <div className={cn('space-y-1.5', value != null && value !== '' ? 'pt-0.5' : '')}>
                  {fields!.map((field, index) => (
                    <div
                      key={`${field.label}-${index}`}
                      className={cn(
                        'flex items-baseline justify-between gap-3',
                        index === 0 && !value ? 'text-2xl font-bold tracking-tight' : 'text-sm',
                      )}
                    >
                      <span className={cn(
                        'shrink-0 uppercase tracking-wider',
                        index === 0 && !value
                          ? cn('text-xs font-semibold', titleStyles[variant])
                          : 'text-[11px] font-medium text-muted-foreground',
                      )}
                      >
                        {titleCaseText(field.label)}
                      </span>
                      <span className={cn(
                        'text-right break-words',
                        index === 0 && !value ? cn('font-bold', valueStyles[variant]) : 'font-semibold tabular-nums',
                      )}
                      >
                        {field.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {hasBreakdown && (
                <div className="space-y-0.5 pt-1.5">
                  {breakdown!.map((item, index) => (
                    <div
                      key={`${item.label}-${index}`}
                      className="flex items-baseline justify-between gap-3 text-[11px] italic text-muted-foreground"
                    >
                      <span className="shrink-0">{titleCaseText(item.label)}</span>
                      <span className={cn('text-right tabular-nums not-italic font-medium', valueStyles[variant], 'opacity-90')}>
                        {item.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {subtitle && <p className="text-xs text-muted-foreground">{titleCaseText(subtitle)}</p>}
              {caption != null && caption !== '' && (
                <p className="text-[11px] leading-snug text-muted-foreground pt-0.5">{caption}</p>
              )}
              {trend && (
                <p className={cn('text-xs font-medium', trend.value >= 0 ? 'text-emerald-600' : 'text-red-600')}>
                  {trend.value >= 0 ? '+' : ''}{trend.value}% {titleCaseText(trend.label)}
                </p>
              )}
            </div>
            <div className={cn('rounded-xl p-3 shrink-0 flex items-center justify-center', iconStyles[variant])}>
              <Icon className="h-5 w-5" />
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  )
}
