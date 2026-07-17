import type { PaymentStatus } from '@/types'
import { Badge } from '@/components/ui/badge'

const statusMap: Record<PaymentStatus, { label: string; variant: 'paid' | 'pending' | 'partial' | 'overdue' }> = {
  paid: { label: 'Paid', variant: 'paid' },
  pending: { label: 'Pending', variant: 'pending' },
  partial: { label: 'Partial', variant: 'partial' },
  overdue: { label: 'Overdue', variant: 'overdue' },
}

export function StatusBadge({ status }: { status: PaymentStatus }) {
  const config = statusMap[status]
  return <Badge variant={config.variant}>{config.label}</Badge>
}
