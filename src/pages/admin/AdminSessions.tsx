import { Plus, Pencil, Trash2 } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { sessions } from '@/data/mockData'
import { useApp } from '@/context/AppContext'

export default function AdminSessions() {
  const { addToast } = useApp()

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Breadcrumb items={[{ label: 'Sessions' }]} />
          <h1 className="text-2xl font-bold mt-2">Session Management</h1>
          <p className="text-muted-foreground">Manage admission sessions</p>
        </div>
        <Button onClick={() => addToast({ title: 'Session added', variant: 'success' })}><Plus className="h-4 w-4 mr-2" /> Add Session</Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Session</TableHead>
                <TableHead>Start Year</TableHead>
                <TableHead>End Year</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-24">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sessions.map((s: any) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">{s.name}</TableCell>
                  <TableCell>{s.startYear}</TableCell>
                  <TableCell>{s.endYear}</TableCell>
                  <TableCell>
                    <Badge variant={s.status === 'active' ? 'success' : s.status === 'upcoming' ? 'info' : 'secondary'}>{s.status}</Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon"><Pencil className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" onClick={() => addToast({ title: 'Session deleted', variant: 'success' })}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                    </div>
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
