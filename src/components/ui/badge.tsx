import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/utils/cn'
import { titleCaseNode } from '@/utils/titleCase'

const badgeVariants = cva(
  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground',
        secondary: 'border-transparent bg-secondary text-secondary-foreground',
        destructive: 'border-transparent bg-destructive/10 text-destructive',
        outline: 'text-foreground',
        success: 'border-transparent bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
        warning: 'border-transparent bg-amber-500/10 text-amber-600 dark:text-amber-400',
        info: 'border-transparent bg-blue-500/10 text-blue-600 dark:text-blue-400',
        paid: 'border-transparent bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
        pending: 'border-transparent bg-amber-500/10 text-amber-600 dark:text-amber-400',
        partial: 'border-transparent bg-blue-500/10 text-blue-600 dark:text-blue-400',
        overdue: 'border-transparent bg-red-500/10 text-red-600 dark:text-red-400',
      },
    },
    defaultVariants: { variant: 'default' },
  }
)

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, children, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props}>{titleCaseNode(children)}</div>
}
