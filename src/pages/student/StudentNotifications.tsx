import { Bell, CheckCheck } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/common/EmptyState'
import { formatDate, formatStudentAmount } from '@/utils/format'
import { normalizeCurrency } from '@/utils/feeCalc'
import { useStudentSelf } from '@/hooks/useStudentSelf'
import { useStudentNotifications } from '@/hooks/useStudentNotifications'

export default function StudentNotifications() {
  const { student, loading, error } = useStudentSelf()
  const { notifications, unreadCount, loading: loadingNotes, markRead, markAllRead } = useStudentNotifications()

  if (loading || loadingNotes) return <div className="text-muted-foreground">Loading notifications...</div>
  if (!student || error) {
    return <EmptyState title="Notifications unavailable" description={error || 'Please log in again.'} />
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Breadcrumb items={[{ label: 'Notifications' }]} />
          <h1 className="text-2xl font-bold mt-2">Notifications</h1>
          <p className="text-muted-foreground">Fee reminders and account updates</p>
        </div>
        {unreadCount > 0 && (
          <Button variant="outline" size="sm" onClick={() => void markAllRead()}>
            <CheckCheck className="h-4 w-4 mr-1.5" /> Mark all read
          </Button>
        )}
      </div>

      {notifications.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            No notifications yet. When admin sends a fee reminder, it will appear here and on your dashboard.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => (
            <Card key={n.id} className={!n.read ? 'border-amber-500/40 bg-amber-500/5' : undefined}>
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <div className={`mt-0.5 rounded-full p-2 ${!n.read ? 'bg-amber-500/20 text-amber-700' : 'bg-muted text-muted-foreground'}`}>
                    <Bell className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">{n.title}</p>
                      {!n.read && <Badge className="bg-amber-600 text-white border-0 text-[10px]">New</Badge>}
                      {n.kind === 'fee_reminder' && (
                        <Badge variant="outline" className="text-[10px]">Fee Reminder</Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground mt-1 whitespace-pre-line">{n.message}</p>
                    <div className="flex flex-wrap items-center gap-3 mt-3 text-xs text-muted-foreground">
                      <span>{formatDate(n.date)}</span>
                      {n.amount ? (
                        <span className="font-semibold text-amber-700 dark:text-amber-400">
                          Pending: {formatStudentAmount(n.amount, normalizeCurrency(n.currency))}
                        </span>
                      ) : null}
                      {!n.read && (
                        <Button size="sm" variant="ghost" className="h-7 px-2 ml-auto" onClick={() => void markRead(n.id)}>
                          Mark read
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
