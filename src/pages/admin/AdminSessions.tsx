import { useState } from 'react'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useApp } from '@/context/AppContext'
import { isAuditRole } from '@/utils/portal'
import { useSessions, makeSessionFromStartYear } from '@/context/SessionContext'
import { useStudentStats } from '@/hooks/useStudentStats'
import { SESSION_DURATION_YEARS } from '@/constants'
import type { Session } from '@/types'

const emptyForm = {
  startYear: String(new Date().getFullYear()),
  status: 'upcoming' as Session['status'],
}

export default function AdminSessions() {
  const { addToast, role } = useApp()
  const readOnly = isAuditRole(role)
  const { sessions, addSession, updateSession, deleteSession } = useSessions()
  const { stats } = useStudentStats({})

  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [editMode, setEditMode] = useState(false)
  const [selected, setSelected] = useState<Session | null>(null)
  const [form, setForm] = useState(emptyForm)

  const startYear = Number(form.startYear) || new Date().getFullYear()
  const endYear = startYear + SESSION_DURATION_YEARS
  const sessionName = `${startYear}-${endYear}`

  const studentCountBySession = (session: Session) =>
    stats.bySession.find((row) => row.session === session.name || row.session === session.id)?.totalStudents || 0

  const openAdd = () => {
    setEditMode(false)
    setSelected(null)
    const existingYears = new Set(sessions.map((s) => s.startYear))
    let nextYear = new Date().getFullYear()
    while (existingYears.has(nextYear)) {
      nextYear += 1
    }
    setForm({
      startYear: String(nextYear),
      status: 'upcoming',
    })
    setDialogOpen(true)
  }

  const openEdit = (session: Session) => {
    setEditMode(true)
    setSelected(session)
    setForm({ startYear: String(session.startYear), status: session.status })
    setDialogOpen(true)
  }

  const openDelete = (session: Session) => {
    setSelected(session)
    setDeleteOpen(true)
  }

  const handleSave = () => {
    if (startYear < 2000 || startYear > 2100) {
      addToast({ title: 'Invalid start year', description: 'Enter a valid 4-digit start year.', variant: 'error' })
      return
    }

    const session = makeSessionFromStartYear(startYear, form.status)

    if (editMode && selected) {
      updateSession({ ...session, id: selected.id, name: session.name })
      addToast({ title: 'Session updated', description: `${session.name} has been updated.`, variant: 'success' })
    } else {
      if (sessions.some((s) => s.id === session.id)) {
        updateSession(session)
        addToast({ title: 'Session updated', description: `${session.name} status has been updated.`, variant: 'success' })
      } else {
        addSession(session)
        addToast({ title: 'Session added', description: `${session.name} (${SESSION_DURATION_YEARS}-year batch) added.`, variant: 'success' })
      }
    }

    setDialogOpen(false)
  }

  const handleDelete = () => {
    if (!selected) return
    const count = studentCountBySession(selected)
    if (count > 0) {
      addToast({
        title: 'Cannot delete',
        description: `${count} students are assigned to ${selected.name}. Reassign them first.`,
        variant: 'error',
      })
      setDeleteOpen(false)
      return
    }
    deleteSession(selected.id)
    addToast({ title: 'Session deleted', description: `${selected.name} removed.`, variant: 'success' })
    setDeleteOpen(false)
    setSelected(null)
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Breadcrumb items={[{ label: 'Academic Session' }]} />
          <h1 className="text-2xl font-bold mt-2">Academic Session</h1>
          <p className="text-muted-foreground">
            {readOnly ? 'View academic batches and student counts' : 'Academic Batches'}
          </p>
        </div>
        {!readOnly && <Button onClick={openAdd}><Plus className="h-4 w-4 mr-2" /> Add Session</Button>}
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Session (Batch)</TableHead>
                <TableHead>Start Year</TableHead>
                <TableHead>End Year</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead>Students</TableHead>
                <TableHead>Status</TableHead>
                {!readOnly && <TableHead className="w-24">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {sessions.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">{s.name}</TableCell>
                  <TableCell>{s.startYear}</TableCell>
                  <TableCell>{s.endYear}</TableCell>
                  <TableCell>{s.endYear - s.startYear} years</TableCell>
                  <TableCell>{studentCountBySession(s)}</TableCell>
                  <TableCell>
                    <Badge variant={s.status === 'active' ? 'success' : s.status === 'upcoming' ? 'info' : 'secondary'}>
                      {s.status}
                    </Badge>
                  </TableCell>
                  {!readOnly && (
                  <TableCell>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(s)}><Pencil className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" onClick={() => openDelete(s)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                    </div>
                  </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen && !readOnly} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editMode ? 'Edit Session' : 'Add Session'}</DialogTitle>
            <DialogDescription>
              Each session is a {SESSION_DURATION_YEARS}-year MBBS batch (e.g. 2024-2030).
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="space-y-2">
              <Label>Admission Start Year</Label>
              <Input
                type="number"
                min={2000}
                max={2100}
                value={form.startYear}
                onChange={(e) => setForm({ ...form, startYear: e.target.value })}
                disabled={editMode}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Batch Name</Label>
                <Input value={sessionName} readOnly className="bg-muted/50" />
              </div>
              <div className="space-y-2">
                <Label>End Year</Label>
                <Input value={endYear} readOnly className="bg-muted/50" />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as Session['status'] })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="upcoming">Upcoming</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave}>{editMode ? 'Update' : 'Add Session'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteOpen && !readOnly} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete session?</DialogTitle>
            <DialogDescription>
              Remove batch {selected?.name}. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
