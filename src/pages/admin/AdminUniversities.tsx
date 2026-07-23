import { useState, useMemo } from 'react'
import { Plus, Pencil, Trash2, Building2, Wallet, Clock } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { StatCard } from '@/components/common/StatCard'
import { ExportButtons } from '@/components/common/ExportButtons'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useApp } from '@/context/AppContext'
import { useUniversities } from '@/context/UniversityContext'
import { useStudents } from '@/context/StudentContext'
import { formatUSD, formatINR, DEFAULT_EXCHANGE_RATE } from '@/utils/format'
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
  const { students } = useStudents()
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

  const stats = useMemo(() => {
    let totalCollected = 0
    let totalPending = 0
    let totalExpected = 0

    const list = universities.map(u => {
      const uStudents = students.filter(s => s.universityId === u.id || s.university.toLowerCase() === u.name.toLowerCase())
      const paid = uStudents.reduce((sum, s) => sum + s.paidFee, 0)
      const pending = uStudents.reduce((sum, s) => sum + (s.pendingFee > 0 ? s.pendingFee : 0), 0)
      const expected = uStudents.reduce((sum, s) => sum + s.totalFee, 0)

      totalCollected += paid
      totalPending += pending
      totalExpected += expected

      const rate = expected > 0 ? Math.round((paid / expected) * 100) : (paid > 0 ? 100 : 0)

      return {
        ...u,
        actualStudentCount: Math.max(u.studentsCount, uStudents.length),
        paidFee: paid,
        pendingFee: pending,
        expectedFee: expected,
        collectionRate: rate
      }
    })

    return { list, totalCollected, totalPending, totalExpected }
  }, [universities])

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Breadcrumb items={[{ label: 'Universities' }]} />
          <h1 className="text-2xl font-bold mt-2">University & Fee Collection Management</h1>
          <p className="text-muted-foreground">Detailed university fee structures, package totals, and realtime collection analytics</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportButtons
            data={stats.list}
            filename="university-fee-collection-report"
            headers={['Code', 'University Name', 'Location', 'Students Count', 'Package Total ($)', 'Paid Collection ($)', 'Paid Collection (INR)', 'Pending Amount ($)', 'Pending Amount (INR)', 'Collection Rate (%)']}
            transformRow={(u) => [
              u.code,
              u.name,
              u.location,
              u.actualStudentCount,
              u.grandTotal.usd ? `$${u.grandTotal.usd}` : 'N/A',
              u.paidFee,
              u.paidFee * DEFAULT_EXCHANGE_RATE,
              u.pendingFee,
              u.pendingFee * DEFAULT_EXCHANGE_RATE,
              `${u.collectionRate}%`
            ]}
          />
          <Button onClick={openAdd}><Plus className="h-4 w-4 mr-2" /> Add University</Button>
        </div>
      </div>

      {/* University Fee Collection Overview Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Active Universities" value={universities.length} icon={Building2} variant="primary" />
        <StatCard
          title="Total Expected Fees"
          value={formatUSD(stats.totalExpected)}
          subtitle={formatINR(stats.totalExpected * DEFAULT_EXCHANGE_RATE)}
          icon={Wallet}
        />
        <StatCard
          title="Total Paid Collection"
          value={formatUSD(stats.totalCollected)}
          subtitle={formatINR(stats.totalCollected * DEFAULT_EXCHANGE_RATE)}
          icon={Wallet}
          variant="success"
        />
        <StatCard
          title="Total Pending Fees"
          value={formatUSD(stats.totalPending)}
          subtitle={formatINR(stats.totalPending * DEFAULT_EXCHANGE_RATE)}
          icon={Clock}
          variant="warning"
        />
      </div>

      {/* University Fee Collection Table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">University-Wise Fee Collection Ledger</CardTitle>
          <CardDescription>Live tracking of student intake, fee packages, paid collection, and outstanding dues per university</CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>University Name</TableHead>
                <TableHead>Location</TableHead>
                <TableHead className="text-right">Students</TableHead>
                <TableHead className="text-right">Package Total ($)</TableHead>
                <TableHead className="text-right">Paid Collection ($ / ₹)</TableHead>
                <TableHead className="text-right">Pending Dues ($ / ₹)</TableHead>
                <TableHead className="text-center">Collection Status</TableHead>
                <TableHead className="w-24 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stats.list.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="font-mono font-bold text-xs">{u.code}</TableCell>
                  <TableCell>
                    <div className="font-medium text-sm">{u.name}</div>
                    <div className="text-[11px] text-muted-foreground">{u.currencyNote}</div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">{u.location}</TableCell>
                  <TableCell className="text-right font-medium">{u.actualStudentCount}</TableCell>
                  <TableCell className="text-right whitespace-nowrap font-medium text-sm">
                    {u.grandTotal.usd ? formatUSD(u.grandTotal.usd) : 'Variable'}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <div className="font-semibold text-sm text-emerald-600">{formatUSD(u.paidFee)}</div>
                    <div className="text-[11px] text-emerald-600/70">{formatINR(u.paidFee * DEFAULT_EXCHANGE_RATE)}</div>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <div className="font-semibold text-sm text-amber-600">{formatUSD(u.pendingFee)}</div>
                    <div className="text-[11px] text-amber-600/70">{formatINR(u.pendingFee * DEFAULT_EXCHANGE_RATE)}</div>
                  </TableCell>
                  <TableCell className="text-center whitespace-nowrap">
                    <Badge variant={u.collectionRate >= 80 ? 'success' : u.collectionRate >= 50 ? 'warning' : 'outline'} className="font-mono text-xs">
                      {u.collectionRate}% Paid
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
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
