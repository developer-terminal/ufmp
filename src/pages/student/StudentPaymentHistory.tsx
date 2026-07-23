import { Breadcrumb } from '@/components/common/Breadcrumb'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { EmptyState } from '@/components/common/EmptyState'
import { formatUSD, formatDate } from '@/utils/format'
import { CheckCircle, Clock } from 'lucide-react'
import { useStudentSelf } from '@/hooks/useStudentSelf'

export default function StudentPaymentHistory() {
  const { student, loading, error } = useStudentSelf()

  if (loading) return <div className="text-muted-foreground">Loading payment history...</div>
  if (!student || error) {
    return <EmptyState title="Payment history unavailable" description={error || 'Please log in again.'} />
  }

  const payments = student.paymentHistory || []

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Payment History' }]} />
      <div>
        <h1 className="text-2xl font-bold">Payment History</h1>
        <p className="text-muted-foreground">Track all your fee payments</p>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Timeline</CardTitle></CardHeader>
        <CardContent>
          <div className="relative space-y-0">
            {payments.map((p, i) => (
              <div key={p.id} className="flex gap-4 pb-8 last:pb-0">
                <div className="relative flex flex-col items-center">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 z-10">
                    <CheckCircle className="h-5 w-5 text-primary" />
                  </div>
                  {i < payments.length - 1 && <div className="absolute top-10 h-full w-px bg-border" />}
                </div>
                <div className="flex-1 pt-1">
                  <div className="flex items-center justify-between">
                    <p className="font-medium">{p.description}</p>
                    <p className="font-semibold text-emerald-600">{formatUSD(p.amount)}</p>
                  </div>
                  <div className="flex items-center gap-3 mt-1 text-sm text-muted-foreground">
                    <span>{formatDate(p.date)}</span>
                    <span>·</span>
                    <span>{p.mode}</span>
                    <span>·</span>
                    <span className="font-mono text-xs">{p.receiptNo}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">All Transactions</CardTitle></CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Receipt No</TableHead>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Mode</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payments.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-mono text-sm">{p.receiptNo}</TableCell>
                  <TableCell>{formatDate(p.date)}</TableCell>
                  <TableCell className="text-right font-medium">{formatUSD(p.amount)}</TableCell>
                  <TableCell>{p.mode}</TableCell>
                  <TableCell>
                    <Badge variant={p.status === 'success' ? 'success' : p.status === 'pending' ? 'warning' : 'destructive'}>
                      {p.status === 'success' ? <CheckCircle className="h-3 w-3 mr-1 inline" /> : <Clock className="h-3 w-3 mr-1 inline" />}
                      {p.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
