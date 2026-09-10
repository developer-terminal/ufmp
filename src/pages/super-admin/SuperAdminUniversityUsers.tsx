import { useState, useEffect } from 'react'
import { Plus, Pencil, Trash2, Building2 } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { apiRequest } from '@/utils/api'
import { getInitials } from '@/utils/format'
import { useApp } from '@/context/AppContext'
import { universities as catalogUniversities } from '@/data/universities'

interface UniversityUser {
  _id?: string
  id?: string
  name: string
  email: string
  universityId?: string
  universityCode?: string
  universityName?: string
  status: 'active' | 'inactive'
}

interface UniversityOption {
  _id: string
  name: string
  code: string
}

const emptyForm = {
  name: '',
  email: '',
  password: '',
  universityId: '',
  universityCode: '',
  universityName: '',
  status: 'active' as 'active' | 'inactive',
}

export default function SuperAdminUniversityUsers() {
  const { addToast } = useApp()
  const [users, setUsers] = useState<UniversityUser[]>([])
  const [universities, setUniversities] = useState<UniversityOption[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [editMode, setEditMode] = useState(false)
  const [selected, setSelected] = useState<UniversityUser | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      const [userData, uniData] = await Promise.all([
        apiRequest<UniversityUser[]>('/api/university-users'),
        apiRequest<UniversityOption[]>('/api/universities'),
      ])
      setUsers(Array.isArray(userData) ? userData.map((u) => ({ ...u, id: u._id || u.id })) : [])
      if (Array.isArray(uniData) && uniData.length > 0) {
        setUniversities(uniData.map((u: any) => ({
          _id: String(u._id || u.id),
          name: u.name,
          code: u.code,
        })))
      } else {
        setUniversities(catalogUniversities.map((u) => ({ _id: u.id, name: u.name, code: u.code })))
      }
    } catch (err: any) {
      addToast({ title: 'Load failed', description: err.message || 'Could not load university users', variant: 'error' })
      setUsers([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const openAdd = () => {
    setEditMode(false)
    setSelected(null)
    setForm(emptyForm)
    setDialogOpen(true)
  }

  const openEdit = (user: UniversityUser) => {
    setEditMode(true)
    setSelected(user)
    setForm({
      name: user.name,
      email: user.email,
      password: '',
      universityId: user.universityId || '',
      universityCode: user.universityCode || '',
      universityName: user.universityName || '',
      status: user.status || 'active',
    })
    setDialogOpen(true)
  }

  const onUniversityPick = (uniId: string) => {
    const uni = universities.find((u) => u._id === uniId)
    if (!uni) return
    setForm((prev) => ({
      ...prev,
      universityId: uni._id,
      universityCode: uni.code,
      universityName: uni.name,
    }))
  }

  const handleSave = async () => {
    if (!form.name.trim() || !form.email.trim()) {
      addToast({ title: 'Missing fields', description: 'Name and email are required', variant: 'error' })
      return
    }
    if (!editMode && !form.password.trim()) {
      addToast({ title: 'Missing password', description: 'Password is required for new users', variant: 'error' })
      return
    }
    if (!form.universityCode && !form.universityName) {
      addToast({ title: 'Select university', description: 'Link this login to a university', variant: 'error' })
      return
    }

    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password.trim() || undefined,
        universityId: form.universityId || undefined,
        universityCode: form.universityCode || undefined,
        universityName: form.universityName || undefined,
        status: form.status,
      }
      if (editMode && selected?.id) {
        await apiRequest(`/api/university-users/${selected.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
        addToast({ title: 'Updated', description: 'University user updated', variant: 'success' })
      } else {
        await apiRequest('/api/university-users', {
          method: 'POST',
          body: JSON.stringify(payload),
        })
        addToast({ title: 'Created', description: 'Share these credentials with the university (view-only access)', variant: 'success' })
      }
      setDialogOpen(false)
      await load()
    } catch (err: any) {
      addToast({ title: 'Save failed', description: err.message || 'Could not save user', variant: 'error' })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!selected?.id) return
    setSaving(true)
    try {
      await apiRequest(`/api/university-users/${selected.id}`, { method: 'DELETE' })
      addToast({ title: 'Deleted', description: 'University user removed', variant: 'success' })
      setDeleteOpen(false)
      setSelected(null)
      await load()
    } catch (err: any) {
      addToast({ title: 'Delete failed', description: err.message || 'Could not delete', variant: 'error' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <Breadcrumb items={[{ label: 'Super Admin', href: '/super-admin' }, { label: 'University Users' }]} />
          <h1 className="text-2xl font-bold mt-1">University Users</h1>
          <p className="text-sm text-muted-foreground">
            Create logins for specific universities. They can only view their own students and fees — no edits.
          </p>
        </div>
        <Button onClick={openAdd}>
          <Plus className="h-4 w-4 mr-2" /> Add University User
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <p className="text-sm text-muted-foreground py-12 text-center">Loading…</p>
          ) : users.length === 0 ? (
            <p className="text-sm text-muted-foreground py-12 text-center">No university users yet. Create one to share with a university.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>University</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-28" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Avatar className="h-8 w-8">
                          <AvatarFallback className="text-xs">{getInitials(u.name)}</AvatarFallback>
                        </Avatar>
                        <div>
                          <div className="font-medium text-sm">{u.name}</div>
                          <div className="text-xs text-muted-foreground">{u.email}</div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">{u.universityName || '—'}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-mono">{u.universityCode || '—'}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={u.status === 'active' ? 'success' : 'secondary'}>{u.status}</Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" onClick={() => openEdit(u)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => { setSelected(u); setDeleteOpen(true) }}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5" />
              {editMode ? 'Edit University User' : 'Add University User'}
            </DialogTitle>
            <DialogDescription>
              Credentials are view-only for the selected university’s students and fees.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label>University</Label>
              <Select
                value={form.universityId || undefined}
                onValueChange={onUniversityPick}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select university" />
                </SelectTrigger>
                <SelectContent>
                  {universities.map((u) => (
                    <SelectItem key={u._id} value={u._id}>
                      {u.name} ({u.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {form.universityName ? (
                <p className="text-xs text-muted-foreground">
                  Linked: {form.universityName} · {form.universityCode}
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label>Display name</Label>
              <Input value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} placeholder="MSU Fee Portal" />
            </div>
            <div className="space-y-1.5">
              <Label>Email (login)</Label>
              <Input type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} placeholder="msu@university.edu" />
            </div>
            <div className="space-y-1.5">
              <Label>{editMode ? 'New password (optional)' : 'Password'}</Label>
              <Input
                type="password"
                value={form.password}
                onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                placeholder={editMode ? 'Leave blank to keep current' : 'Share with university'}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm((p) => ({ ...p, status: v as 'active' | 'inactive' }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={() => void handleSave()} disabled={saving}>
              {saving ? 'Saving…' : editMode ? 'Save changes' : 'Create user'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete university user?</DialogTitle>
            <DialogDescription>
              {selected?.email} will no longer be able to sign in. Student data is not deleted.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={() => void handleDelete()} disabled={saving}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
