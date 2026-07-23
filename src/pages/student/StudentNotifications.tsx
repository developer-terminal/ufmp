import { Breadcrumb } from '@/components/common/Breadcrumb'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/common/EmptyState'
import { useStudentSelf } from '@/hooks/useStudentSelf'

export default function StudentNotifications() {
  const { student, loading, error } = useStudentSelf()

  if (loading) return <div className="text-muted-foreground">Loading notifications...</div>
  if (!student || error) {
    return <EmptyState title="Notifications unavailable" description={error || 'Please log in again.'} />
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Breadcrumb items={[{ label: 'Notifications' }]} />
          <h1 className="text-2xl font-bold mt-2">Notifications</h1>
          <p className="text-muted-foreground">Updates related to your fee account</p>
        </div>
      </div>

      <Card>
        <CardContent className="p-8 text-center text-muted-foreground">
          No notifications yet. Fee updates and clearance decisions will appear here.
        </CardContent>
      </Card>
    </div>
  )
}
