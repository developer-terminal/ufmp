import { useEffect } from 'react'
import { Bell } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/common/EmptyState'
import { useStaffEditNotifications } from '@/hooks/useStaffEditNotifications'

export default function AdminEditNotifications() {
  const { items, loading, refresh, activeCount, unreadCount, markSeen } = useStaffEditNotifications()

  useEffect(() => {
    if (items.some((item) => !item.seen)) {
      void markSeen()
    }
  }, [items, markSeen])

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Breadcrumb items={[{ label: 'Notifications' }]} />
          <h1 className="text-2xl font-bold mt-2">My Edit Requests</h1>
          <p className="text-muted-foreground">
            Requests you raised for Super Admin approval. After approval, only you can make that change.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void refresh()}>
          Refresh
        </Button>
      </div>

      {loading && items.length === 0 ? (
        <div className="text-muted-foreground">Loading notifications...</div>
      ) : items.length === 0 ? (
        <EmptyState
          title="No pending or approved requests"
          description="When you request to edit a student or fee totals, it will appear here until Super Admin acts — and again after approval so you can finish the change."
        />
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {activeCount} active request{activeCount === 1 ? '' : 's'}
            {unreadCount > 0 ? ` · ${unreadCount} unread` : ''}
          </p>
          {items.map((item) => (
            <Card
              key={item.id}
              className={
                !item.seen
                  ? 'border-primary/40 bg-primary/5'
                  : item.status === 'approved'
                    ? 'border-emerald-500/40 bg-emerald-500/5'
                    : 'border-amber-500/40 bg-amber-500/5'
              }
            >
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <div className={`mt-0.5 rounded-full p-2 ${item.status === 'approved' ? 'bg-emerald-500/20 text-emerald-700' : 'bg-amber-500/20 text-amber-700'}`}>
                    <Bell className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">{item.title}</p>
                      {!item.seen && (
                        <Badge className="bg-destructive text-white border-0 text-[10px]">New</Badge>
                      )}
                      <Badge className={item.status === 'approved'
                        ? 'bg-emerald-600 text-white border-0 text-[10px]'
                        : 'bg-amber-600 text-white border-0 text-[10px]'}
                      >
                        {item.status === 'approved' ? 'Approved' : 'Pending'}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">{item.description}</p>
                    <div className="mt-3">
                      <Button size="sm" variant="outline" asChild>
                        <Link to={item.href}>Open</Link>
                      </Button>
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
