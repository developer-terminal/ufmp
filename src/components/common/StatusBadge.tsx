import type { PaymentStatus } from '@/types'
import { Badge } from '@/components/ui/badge'

type DisplayStatus = PaymentStatus | 'none'

const statusMap: Record<DisplayStatus, { label: string; variant: 'paid' | 'pending' | 'partial' | 'overdue' | 'secondary' }> = {
  paid: { label: 'Received', variant: 'paid' },
  pending: { label: 'Pending', variant: 'pending' },
  partial: { label: 'Partial', variant: 'partial' },
  overdue: { label: 'Pending', variant: 'pending' },
  none: { label: 'No Fees', variant: 'secondary' },
}

export function StatusBadge({ status }: { status: DisplayStatus }) {
  const config = statusMap[status] ?? statusMap.none
  return <Badge variant={config.variant}>{config.label}</Badge>
}
