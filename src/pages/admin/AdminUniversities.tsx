import { useState } from 'react'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useApp } from '@/context/AppContext'
import { useUniversities } from '@/context/UniversityContext'
import type { University, UniversityYearFee } from '@/types'

const emptyForm = {
  name: '',
  code: '',
  location: 'Russia',
  currencyNote: 'Tuition in USD, local charges in RUB',
  totalUsd: '',
  totalRub: '',
  tuitionUsd: '',
  tuitionRub: '',
  hostelRub: '',
  insuranceRub: '',
  otherRub: '',
  messFee: '',
  adminCharge: '',
}

type UniversityForm = typeof emptyForm

export default function AdminUniversities() {
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editMode, setEditMode] = useState(false)
  const [selectedUniversity, setSelectedUniversity] = useState<University | null>(null)
  const [form, setForm] = useState<UniversityForm>(emptyForm)
  const { addToast, countries } = useApp()
  const { universities, addUniversity, updateUniversity, deleteUniversity } = useUniversities()

  const handleSave = () => {
    const number = (value: string) => Number(value) || 0
    const yearFee = (): UniversityYearFee => ({
      year: 1,
      tuitionFee: form.tuitionUsd ? number(form.tuitionUsd) : undefined,
      tuitionFeeRub: form.tuitionRub ? number(form.tuitionRub) : undefined,
      hostelFeeRub: form.hostelRub ? number(form.hostelRub) : undefined,
      medicalInsuranceRub: form.insuranceRub ? number(form.insuranceRub) : undefined,
      otherChargesRub: number(form.otherRub),
      messFee: number(form.messFee),
      adminCharge: number(form.adminCharge),
      totalFee: { usd: form.totalUsd ? number(form.totalUsd) : undefined, rub: form.totalRub ? number(form.totalRub) : undefined },
    })
    const years = Array.from({ length: 6 }, (_, index) => ({ ...yearFee(), year: index + 1 }))
    const university: University = {
      id: selectedUniversity?.id ?? form.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
      name: form.name,
      code: form.code,
      location: form.location,
      studentsCount: selectedUniversity?.studentsCount ?? 0,
      status: 'active',
      session: '2026-27',
      currencyNote: form.currencyNote,
      grandTotal: { usd: form.totalUsd ? number(form.totalUsd) : undefined, rub: form.totalRub ? number(form.totalRub) : undefined },
      years,
    }
    if (editMode) updateUniversity(university)
    else addUniversity(university)
    addToast({ title: editMode ? 'University updated' : 'University added', variant: 'success' })
    setDialogOpen(false)
  }

  const openAdd = () => {
    setEditMode(false)
    setSelectedUniversity(null)
    setForm(emptyForm)
    setDialogOpen(true)
  }

  const openEdit = (university: University) => {
    const firstYear = university.years[0]
    setEditMode(true)
    setSelectedUniversity(university)
    setForm({
      name: university.name,
      code: university.code,
      location: university.location,
      currencyNote: university.currencyNote,
      totalUsd: String(university.grandTotal.usd ?? ''),
      totalRub: String(university.grandTotal.rub ?? ''),
      tuitionUsd: String(typeof firstYear.tuitionFee === 'number' ? firstYear.tuitionFee : ''),
      tuitionRub: String(firstYear.tuitionFeeRub ?? ''),
      hostelRub: String(firstYear.hostelFeeRub ?? ''),
      insuranceRub: String(firstYear.medicalInsuranceRub ?? ''),
      otherRub: String(firstYear.otherChargesRub),
      messFee: String(firstYear.messFee),
      adminCharge: String(firstYear.adminCharge),
    })
    setDialogOpen(true)
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Breadcrumb items={[{ label: 'Universities' }]} />
          <h1 className="text-2xl font-bold mt-2">University Management</h1>
        </div>
        <Button onClick={openAdd}><Plus className="h-4 w-4 mr-2" /> Add University</Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>University Name</TableHead>
                <TableHead>Location</TableHead>
                <TableHead className="text-right">Students</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-24">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {universities.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="font-mono font-medium">{u.code}</TableCell>
                  <TableCell>{u.name}</TableCell>
                  <TableCell className="text-muted-foreground">{u.location}</TableCell>
                  <TableCell className="text-right">{u.studentsCount}</TableCell>
                  <TableCell><Badge variant="success">{u.status}</Badge></TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(u)}><Pencil className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" onClick={() => { deleteUniversity(u.id); addToast({ title: 'University deleted', variant: 'success' }) }}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editMode ? 'Edit University' : 'Add University'}</DialogTitle></DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2"><Label>University Name</Label><Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></div>
            <div className="space-y-2"><Label>Code</Label><Input value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} placeholder="KSU" /></div>
            <div className="space-y-2">
              <Label>Location</Label>
              <Select value={form.location} onValueChange={(v) => setForm({ ...form, location: v })}>
                <SelectTrigger><SelectValue placeholder="Select country" /></SelectTrigger>
                <SelectContent>
                  {countries.map((country: string) => <SelectItem key={country} value={country}>{country}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 sm:col-span-2"><Label>Currency Note</Label><Input value={form.currencyNote} onChange={(event) => setForm({ ...form, currencyNote: event.target.value })} /></div>
            <div className="space-y-2"><Label>Grand Total (USD)</Label><Input type="number" value={form.totalUsd} onChange={(event) => setForm({ ...form, totalUsd: event.target.value })} /></div>
            <div className="space-y-2"><Label>Grand Total (RUB)</Label><Input type="number" value={form.totalRub} onChange={(event) => setForm({ ...form, totalRub: event.target.value })} /></div>
            <div className="space-y-2"><Label>Tuition Fee (USD)</Label><Input type="number" value={form.tuitionUsd} onChange={(event) => setForm({ ...form, tuitionUsd: event.target.value })} /></div>
            <div className="space-y-2"><Label>Tuition Fee (RUB)</Label><Input type="number" value={form.tuitionRub} onChange={(event) => setForm({ ...form, tuitionRub: event.target.value })} /></div>
            <div className="space-y-2"><Label>Hostel Fee (RUB)</Label><Input type="number" value={form.hostelRub} onChange={(event) => setForm({ ...form, hostelRub: event.target.value })} /></div>
            <div className="space-y-2"><Label>Medical Insurance (RUB)</Label><Input type="number" value={form.insuranceRub} onChange={(event) => setForm({ ...form, insuranceRub: event.target.value })} /></div>
            <div className="space-y-2"><Label>Other Charges (RUB)</Label><Input type="number" value={form.otherRub} onChange={(event) => setForm({ ...form, otherRub: event.target.value })} /></div>
            <div className="space-y-2"><Label>Mess Fee</Label><Input type="number" value={form.messFee} onChange={(event) => setForm({ ...form, messFee: event.target.value })} /></div>
            <div className="space-y-2"><Label>Admin Charge</Label><Input type="number" value={form.adminCharge} onChange={(event) => setForm({ ...form, adminCharge: event.target.value })} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave}>{editMode ? 'Update' : 'Add'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
