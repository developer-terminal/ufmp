import { Breadcrumb } from '@/components/common/Breadcrumb'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { currentStudent, notifications } from '@/data/mockData'
import { formatDate } from '@/utils/format'
import { useApp } from '@/context/AppContext'
import { Info, AlertTriangle, CheckCircle, AlertCircle } from 'lucide-react'

const typeIcons = { info: Info, warning: AlertTriangle, success: CheckCircle, error: AlertCircle }
const typeColors = { info: 'info', warning: 'warning', success: 'success', error: 'destructive' } as const

export default function StudentNotifications() {
  const { activeStudent, clearanceRequests } = useApp()
  const student = activeStudent || currentStudent

  const hasApprovedTuition = clearanceRequests.some(
    (r) => r.studentId === student.id && r.feeType === 'Tuition Fee' && r.status === 'approved'
  )

  const filteredNotifications = notifications.filter((n) => {
    if (hasApprovedTuition && n.id === 'n1') {
      return false
    }
    return true
  })

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Breadcrumb items={[{ label: 'Notifications' }]} />
          <h1 className="text-2xl font-bold mt-2">Notifications</h1>
        </div>
        <Button variant="outline" size="sm">Mark all as read</Button>
      </div>

      <div className="space-y-3">
        {filteredNotifications.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground text-sm">No notifications.</div>
        ) : (
          filteredNotifications.map((n) => {
            const Icon = typeIcons[n.type]
            return (
              <Card key={n.id} className={!n.read ? 'border-primary/30 bg-primary/5' : ''}>
                <CardContent className="p-4">
                  <div className="flex gap-4">
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-${n.type === 'info' ? 'blue' : n.type === 'warning' ? 'amber' : n.type === 'success' ? 'emerald' : 'red'}-500/10`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <p className="font-medium">{n.title}</p>
                        <Badge variant={typeColors[n.type]}>{n.type}</Badge>
                        {!n.read && <span className="h-2 w-2 rounded-full bg-primary" />}
                      </div>
                      <p className="text-sm text-muted-foreground">{n.message}</p>
                      <p className="text-xs text-muted-foreground mt-2">{formatDate(n.date)}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })
        )}
      </div>
    </div>
  )
}
