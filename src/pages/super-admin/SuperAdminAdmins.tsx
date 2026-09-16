import { useState, useEffect, useMemo } from 'react'
import { Plus, Pencil, Trash2, Shield } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { ExportButtons } from '@/components/common/ExportButtons'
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
import { Checkbox } from '@/components/ui/checkbox'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { apiRequest } from '@/utils/api'
import { getInitials } from '@/utils/format'
import { useApp } from '@/context/AppContext'
import { universities as catalogUniversities } from '@/data/universities'

interface AdminUser {
  _id?: string
  id?: string
  name: string
  email: string
  role: 'admin' | 'super-admin' | 'audit'
  status: 'active' | 'inactive'
  password?: string
  permissions?: {
    canEditStudents?: boolean
    canUpdateFees?: boolean
    canDeleteStudents?: boolean
    canManageUniversities?: boolean
    canViewReports?: boolean
    canProcessClearance?: boolean
  }
  managedUniversityCodes?: string[]
  managedLocations?: string[]
}

const defaultPermissions = {
  canEditStudents: true,
  canUpdateFees: true,
  canDeleteStudents: true,
  canManageUniversities: true,
  canViewReports: true,
  canProcessClearance: true,
}

const emptyForm = {
  name: '',
  email: '',
  password: '',
  role: 'admin' as 'admin' | 'super-admin' | 'audit',
  status: 'active' as 'active' | 'inactive',
  permissions: { ...defaultPermissions },
  managedUniversityCodes: '',
  managedLocations: [] as string[],
}

export default function SuperAdminAdmins() {
  const { addToast, countries } = useApp()
  const locationOptions = useMemo(() => {
    const set = new Set(
      [...countries, ...catalogUniversities.map((item) => item.location)].filter(Boolean),
    )
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [countries])
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([])
  const [loading, setLoading] = useState(true)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [editMode, setEditMode] = useState(false)
  const [selectedAdmin, setSelectedAdmin] = useState<AdminUser | null>(null)
  const [form, setForm] = useState(emptyForm)

  const fetchAdminUsers = async () => {
    setLoading(true)
    try {
      if (localStorage.getItem('feeflow-token')) {
        const data = await apiRequest<AdminUser[]>('/api/admin-users')
        if (Array.isArray(data) && data.length > 0) {
          setAdminUsers(data.map(u => ({ ...u, id: u._id || u.id })))
          setLoading(false)
          return
        }
      }
    } catch (err: any) {
      console.warn('Failed to fetch admin users from API:', err.message)
      setAdminUsers([])
    }
    setLoading(false)
  }

  useEffect(() => {
    void fetchAdminUsers()
  }, [])

  const openAddDialog = () => {
    setEditMode(false)
    setSelectedAdmin(null)
    setForm(emptyForm)
    setDialogOpen(true)
  }

  const openEditDialog = (admin: AdminUser) => {
    setEditMode(true)
    setSelectedAdmin(admin)
    setForm({
      name: admin.name,
      email: admin.email,
      password: '',
      role: admin.role,
      status: admin.status || 'active',
      permissions: admin.permissions ? { ...defaultPermissions, ...admin.permissions } : { ...defaultPermissions },
      managedUniversityCodes: (admin.managedUniversityCodes || []).join(', '),
      managedLocations: admin.managedLocations || [],
    })
    setDialogOpen(true)
  }

  const openDeleteDialog = (admin: AdminUser) => {
    setSelectedAdmin(admin)
    setDeleteOpen(true)
  }

  const handlePermissionChange = (key: keyof typeof defaultPermissions, value: boolean) => {
    setForm((prev) => ({
      ...prev,
      permissions: {
        ...prev.permissions,
        [key]: value,
      }
    }))
  }

  const handleSave = async () => {
    if (!form.name.trim() || !form.email.trim()) {
      addToast({ title: 'Validation error', description: 'Name and Email are required.', variant: 'error' })
      return
    }
    if (!editMode && !form.password) {
      addToast({ title: 'Validation error', description: 'Password is required for new admin.', variant: 'error' })
      return
    }
    if (form.role === 'audit' && form.managedLocations.length === 0) {
      addToast({ title: 'Validation error', description: 'Select at least one country for this audit user.', variant: 'error' })
      return
    }

    const payload = {
      ...form,
      managedUniversityCodes: form.role === 'admin' ? form.managedUniversityCodes : '',
      managedLocations: form.role === 'audit' ? form.managedLocations : [],
      permissions: form.role === 'audit'
        ? {
            canEditStudents: false,
            canUpdateFees: false,
            canDeleteStudents: false,
            canManageUniversities: false,
            canViewReports: true,
            canProcessClearance: false,
          }
        : form.permissions,
    }

    try {
      if (localStorage.getItem('feeflow-token')) {
        if (editMode && selectedAdmin) {
          const targetId = selectedAdmin._id || selectedAdmin.id
          const updated = await apiRequest<AdminUser>(`/api/admin-users/${targetId}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
          addToast({ title: 'Admin Updated', description: `${updated.name} access & details updated.`, variant: 'success' })
        } else {
          const created = await apiRequest<AdminUser>('/api/admin-users', {
            method: 'POST',
            body: JSON.stringify(payload),
          })
          addToast({ title: 'Admin Created', description: `${created.name} (${created.email}) created successfully.`, variant: 'success' })
        }
        await fetchAdminUsers()
        setDialogOpen(false)
        return
      }
    } catch (err: any) {
      console.error('Failed to save admin user:', err.message)
      addToast({ title: 'API Error', description: err.message || 'Could not save admin user.', variant: 'error' })
    }

    // Local fallback update
    if (editMode && selectedAdmin) {
      setAdminUsers((prev: AdminUser[]) => prev.map((a: AdminUser) =>
        a.id === selectedAdmin.id
          ? { ...a, ...payload, managedUniversityCodes: payload.managedUniversityCodes ? payload.managedUniversityCodes.split(',').map((s) => s.trim()).filter(Boolean) : (a.managedUniversityCodes ?? []) }
          : a,
      ))
      addToast({ title: 'Admin Updated', description: `${form.name} updated locally.`, variant: 'success' })
    } else {
      const newAdmin: AdminUser = {
        id: `admin-${Date.now()}`,
        name: form.name,
        email: form.email,
        role: form.role,
        status: form.status,
        permissions: payload.permissions,
        managedUniversityCodes: form.managedUniversityCodes
          ? form.managedUniversityCodes.split(',').map((s) => s.trim()).filter(Boolean)
          : [],
        managedLocations: payload.managedLocations,
      }
      setAdminUsers((prev: AdminUser[]) => [newAdmin, ...prev])
      addToast({ title: 'Admin Created', description: `${form.name} created locally.`, variant: 'success' })
    }
    setDialogOpen(false)
  }

  const handleDelete = async () => {
    if (!selectedAdmin) return
    const targetId = selectedAdmin._id || selectedAdmin.id

    try {
      if (localStorage.getItem('feeflow-token') && targetId) {
        await apiRequest(`/api/admin-users/${targetId}`, { method: 'DELETE' })
        addToast({ title: 'Admin Removed', description: `${selectedAdmin.name} has been deleted from DB.`, variant: 'success' })
        await fetchAdminUsers()
        setDeleteOpen(false)
        setSelectedAdmin(null)
        return
      }
    } catch (err: any) {
      console.error('Delete failed:', err.message)
    }

    setAdminUsers((prev: AdminUser[]) => prev.filter((a: AdminUser) => (a._id || a.id) !== targetId))
    addToast({ title: 'Admin Removed', description: `${selectedAdmin.name} removed locally.`, variant: 'success' })
    setDeleteOpen(false)
    setSelectedAdmin(null)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Breadcrumb items={[{ label: 'Admins' }]} />
          <h1 className="text-2xl font-bold mt-2">Admin & Audit Users</h1>
          <p className="text-muted-foreground">{adminUsers.length} staff accounts — admins can edit; audit users are read-only with country scope</p>
        </div>
        <div className="flex items-center gap-3">
          <ExportButtons />
          <Button onClick={openAddDialog} className="shadow-sm">
            <Plus className="h-4 w-4 mr-2" /> Add User
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Admin User</TableHead>
                <TableHead>Email ID</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Access Permissions</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-24 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Loading admin accounts...</TableCell>
                </TableRow>
              ) : adminUsers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">No admin users found.</TableCell>
                </TableRow>
              ) : (
                adminUsers.map((a) => {
                  const perms = a.permissions || defaultPermissions
                  return (
                    <TableRow key={a._id || a.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className="h-9 w-9 border border-indigo-100 dark:border-indigo-900">
                            <AvatarFallback className="text-xs bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-400 font-bold">
                              {getInitials(a.name)}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <span className="font-bold text-sm block">{a.name}</span>
                            <span className="text-[10px] text-muted-foreground font-mono">ID: {a._id || a.id}</span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm font-medium">{a.email}</TableCell>
                      <TableCell>
                        <Badge
                          variant={a.role === 'super-admin' ? 'default' : a.role === 'audit' ? 'secondary' : 'outline'}
                          className="capitalize"
                        >
                          {a.role === 'super-admin' ? 'Super Admin' : a.role === 'audit' ? 'Audit' : 'Admin'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {a.role === 'audit' ? (
                          <div className="flex flex-wrap gap-1 max-w-xs">
                            {(a.managedLocations || []).length === 0 ? (
                              <span className="text-xs text-muted-foreground">No country assigned</span>
                            ) : (
                              (a.managedLocations || []).map((loc) => (
                                <Badge key={loc} variant="outline" className="text-[9px] py-0">{loc}</Badge>
                              ))
                            )}
                            <Badge variant="secondary" className="text-[9px] py-0">Read-only · Export</Badge>
                          </div>
                        ) : (
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {perms.canEditStudents && <Badge variant="secondary" className="text-[9px] py-0">Edit Students</Badge>}
                          {perms.canUpdateFees && <Badge variant="secondary" className="text-[9px] py-0 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400">Update Fees</Badge>}
                          {perms.canDeleteStudents && <Badge variant="secondary" className="text-[9px] py-0 bg-rose-50 text-rose-700 dark:bg-rose-950/30 dark:text-rose-400">Delete Students</Badge>}
                          {perms.canManageUniversities && <Badge variant="secondary" className="text-[9px] py-0">Universities</Badge>}
                          {perms.canViewReports && <Badge variant="secondary" className="text-[9px] py-0">Reports</Badge>}
                        </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={a.status === 'active' ? 'success' : 'secondary'} className="capitalize">
                          {a.status || 'active'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" onClick={() => openEditDialog(a)} title="Edit Admin & Access">
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => openDeleteDialog(a)} title="Remove Admin">
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Dialog for Add / Edit Admin */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-indigo-600" />
              {editMode ? 'Edit staff access' : 'Add staff user'}
            </DialogTitle>
            <DialogDescription>
              Create an administrator, super administrator, or read-only audit user scoped to selected countries.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Full Name</Label>
                <Input
                  placeholder="e.g. Gaurav Sharma"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Email Address</Label>
                <Input
                  type="email"
                  placeholder="admin@ufm.tech"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{editMode ? 'Reset Password (optional)' : 'Password'}</Label>
                <Input
                  type="password"
                  placeholder={editMode ? 'Leave blank to keep current' : 'Enter password'}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Account Status</Label>
                <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as any })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>System Role</Label>
              <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v as any })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Administrator (Admin)</SelectItem>
                  <SelectItem value="super-admin">Super Administrator (Super Admin)</SelectItem>
                  <SelectItem value="audit">Audit (read-only dashboard & reports)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {form.role === 'audit' && (
              <div className="space-y-2">
                <Label>Assigned countries</Label>
                <p className="text-xs text-muted-foreground">
                  This user only sees dashboard, reports, and payment history for universities in the selected countries. Export is allowed; editing is not.
                </p>
                <div className="grid grid-cols-2 gap-2 rounded-md border p-3">
                  {locationOptions.length === 0 ? (
                    <p className="text-xs text-muted-foreground col-span-2">No countries in master data. Add countries under Modifications first.</p>
                  ) : (
                    locationOptions.map((location) => (
                      <label key={location} className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                        <Checkbox
                          checked={form.managedLocations.includes(location)}
                          onCheckedChange={(checked) => {
                            setForm((prev) => ({
                              ...prev,
                              managedLocations: checked
                                ? [...prev.managedLocations, location]
                                : prev.managedLocations.filter((item) => item !== location),
                            }))
                          }}
                        />
                        <span>{location}</span>
                      </label>
                    ))
                  )}
                </div>
              </div>
            )}

            {form.role === 'admin' && (
              <div className="space-y-2">
                <Label>Managed university codes</Label>
                <Input
                  placeholder="MARSU, OSMU (leave empty for all)"
                  value={form.managedUniversityCodes}
                  onChange={(e) => setForm({ ...form, managedUniversityCodes: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">Comma-separated university codes. Leave empty to allow all universities.</p>
              </div>
            )}

            {form.role !== 'audit' && (
            <div className="space-y-3 border-t pt-3">
              <Label className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Selected Access Rights & Permissions
              </Label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <Checkbox
                    checked={form.permissions.canEditStudents}
                    onCheckedChange={(c) => handlePermissionChange('canEditStudents', !!c)}
                  />
                  <span>Can Edit Student Profiles</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <Checkbox
                    checked={form.permissions.canUpdateFees}
                    onCheckedChange={(c) => handlePermissionChange('canUpdateFees', !!c)}
                  />
                  <span>Can Update Fees & Installments</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <Checkbox
                    checked={form.permissions.canDeleteStudents}
                    onCheckedChange={(c) => handlePermissionChange('canDeleteStudents', !!c)}
                  />
                  <span className="text-rose-600 font-semibold">Can Delete Student Records</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <Checkbox
                    checked={form.permissions.canManageUniversities}
                    onCheckedChange={(c) => handlePermissionChange('canManageUniversities', !!c)}
                  />
                  <span>Can Manage Universities</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <Checkbox
                    checked={form.permissions.canViewReports}
                    onCheckedChange={(c) => handlePermissionChange('canViewReports', !!c)}
                  />
                  <span>Can Access Reports & Export</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <Checkbox
                    checked={form.permissions.canProcessClearance}
                    onCheckedChange={(c) => handlePermissionChange('canProcessClearance', !!c)}
                  />
                  <span>Can Approve Clearance Requests</span>
                </label>
              </div>
            </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave}>{editMode ? 'Update User' : 'Create User'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Delete Dialog */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove Admin Account?</DialogTitle>
            <DialogDescription>
              Are you sure you want to remove <strong>{selectedAdmin?.name}</strong> ({selectedAdmin?.email})? This action will revoke their login access immediately.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete}>Remove Account</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
