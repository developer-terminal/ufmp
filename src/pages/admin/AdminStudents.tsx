import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Eye, Pencil, Trash2, IndianRupee, Plus } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { SearchInput } from '@/components/common/SearchInput'
import { Pagination } from '@/components/common/Pagination'
import { StatusBadge } from '@/components/common/StatusBadge'
import { ExportButtons } from '@/components/common/ExportButtons'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { students, deleteStudent } from '@/data/mockData'
import { formatCurrency, getInitials } from '@/utils/format'
import { useApp } from '@/context/AppContext'
import { MoreHorizontal } from 'lucide-react'

const PAGE_SIZE = 30

export default function AdminStudents() {
  const [search, setSearch] = useState('')
  const [yearFilter, setYearFilter] = useState('all')
  const [branchFilter, setBranchFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const { addToast, logActivity } = useApp()

  const branches = useMemo(() => {
    const set = new Set<string>()
    students.forEach((s) => { if (s.branch) set.add(s.branch) })
    return Array.from(set).sort()
  }, [students])

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    return students.filter((s) => {
      const matchesSearch =
        s.name.toLowerCase().includes(q) ||
        s.sdmId.toLowerCase().includes(q) ||
        s.university.toLowerCase().includes(q) ||
        (s.counsellor && s.counsellor.toLowerCase().includes(q)) ||
        (s.branch && s.branch.toLowerCase().includes(q))

      const matchesYear = yearFilter === 'all' || s.course === yearFilter
      const matchesBranch = branchFilter === 'all' || s.branch === branchFilter

      return matchesSearch && matchesYear && matchesBranch
    })
  }, [search, yearFilter, branchFilter])

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const handleDelete = async () => {
    if (deleteId) {
      const targetStudent = students.find(s => s.id === deleteId)
      deleteStudent(deleteId)
      await logActivity('DELETE_STUDENT', `Deleted student record: ${targetStudent?.name || deleteId} (${targetStudent?.sdmId || ''})`)
      addToast({ title: 'Student deleted', description: 'Student record has been removed.', variant: 'success' })
      setDeleteId(null)
    }
  }

  const exportHeaders = [
    'S.No.', 'Session', 'Course (Year)', 'Branch', 'Counsellor', 'Contact', 'Student Name', 'Admission Type', 'SDM ID', 'Mode', 'Currency',
    'Total Package ($)', 'Paid Collection ($)', 'Paid Collection (INR)', 'Pending Dues ($)', 'Pending Dues (INR)',
    'Inst 1 Date', 'Inst 1 Rate', 'Inst 1 Amount ($)', 'Inst 1 Mode', 'Inst 1 Retain By',
    'Inst 2 Date', 'Inst 2 Rate', 'Inst 2 Amount ($)', 'Inst 2 Mode', 'Inst 2 Retain By',
    'Inst 3 Date', 'Inst 3 Rate', 'Inst 3 Amount ($)', 'Inst 3 Mode', 'Inst 3 Retain By',
    'Status', 'Remark'
  ]

  const formatExportRow = (s: typeof students[0], idx: number) => {
    const inst1 = s.paymentHistory?.[0] || {} as any
    const inst2 = s.paymentHistory?.[1] || {} as any
    const inst3 = s.paymentHistory?.[2] || {} as any
    return [
      idx + 1,
      s.session || '',
      s.course || '',
      s.branch || s.branchName || '',
      s.counsellor || '',
      s.phone || '',
      s.name || '',
      s.admissionType || 'Fresh',
      s.sdmId || '',
      s.packageType || 'Per Year',
      s.currency || 'USD',
      s.totalFee || 0,
      s.paidFee || 0,
      roundInr(s.paidFee * 85.5),
      s.pendingFee || 0,
      roundInr(s.pendingFee * 85.5),
      inst1.date || '', inst1.exchangeRate || '', inst1.amount || '', inst1.mode || '', inst1.retainBy || '',
      inst2.date || '', inst2.exchangeRate || '', inst2.amount || '', inst2.mode || '', inst2.retainBy || '',
      inst3.date || '', inst3.exchangeRate || '', inst3.amount || '', inst3.mode || '', inst3.retainBy || '',
      s.status || 'Studying',
      s.remark || ''
    ]
  }

  function roundInr(val: number) {
    return Math.round(val * 100) / 100
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Breadcrumb items={[{ label: 'Students' }]} />
          <h1 className="text-2xl font-bold mt-2">Student Management</h1>
          <p className="text-muted-foreground">{filtered.length.toLocaleString()} real student records</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportButtons
            data={filtered}
            allData={students}
            filename="mari-state-student-records"
            headers={exportHeaders}
            transformRow={(s, i) => formatExportRow(s, i)}
          />
          <Button asChild><Link to="/admin/students/add"><Plus className="h-4 w-4 mr-2" /> Add Student</Link></Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-4">
            <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1) }} placeholder="Search name, SDM ID, branch, counsellor..." className="max-w-md" />
            <select
              value={yearFilter}
              onChange={(e) => { setYearFilter(e.target.value); setPage(1) }}
              className="h-10 rounded-md border bg-background px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="all">All Years of Study</option>
              <option value="2nd Year">2nd Year</option>
              <option value="3rd Year">3rd Year</option>
              <option value="4th Year">4th Year</option>
              <option value="5th Year">5th Year</option>
              <option value="6th Year">6th Year</option>
            </select>

            {branches.length > 0 && (
              <select
                value={branchFilter}
                onChange={(e) => { setBranchFilter(e.target.value); setPage(1) }}
                className="h-10 rounded-md border bg-background px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="all">All Branches / Teams</option>
                {branches.map(b => <option key={b} value={b}>{b}</option>)}
              </select>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>SDM ID</TableHead>
                  <TableHead className="hidden md:table-cell">University</TableHead>
                  <TableHead className="hidden sm:table-cell">Session</TableHead>
                  <TableHead className="text-right hidden lg:table-cell">Hostel</TableHead>
                  <TableHead className="text-right hidden lg:table-cell">Academic</TableHead>
                  <TableHead className="text-right">Pending</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-10"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginated.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar className="h-8 w-8">
                          <AvatarFallback className="text-xs bg-primary/10 text-primary">{getInitials(s.name)}</AvatarFallback>
                        </Avatar>
                        <span className="font-medium whitespace-nowrap">{s.name}</span>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-sm">{s.sdmId}</TableCell>
                    <TableCell className="hidden md:table-cell max-w-[150px] truncate">{s.university.split(' ').slice(-2).join(' ')}</TableCell>
                    <TableCell className="hidden sm:table-cell">{s.session}</TableCell>
                    <TableCell className="text-right hidden lg:table-cell text-sm">{formatCurrency(s.hostelFee)}</TableCell>
                    <TableCell className="text-right hidden lg:table-cell text-sm">{formatCurrency(s.academicFee)}</TableCell>
                    <TableCell className="text-right font-medium">{formatCurrency(s.pendingFee)}</TableCell>
                    <TableCell><StatusBadge status={s.paymentStatus} /></TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem asChild><Link to={`/admin/students/${s.id}`}><Eye className="h-4 w-4 mr-2" /> View</Link></DropdownMenuItem>
                          <DropdownMenuItem asChild><Link to={`/admin/students/${s.id}/edit`}><Pencil className="h-4 w-4 mr-2" /> Edit</Link></DropdownMenuItem>
                          <DropdownMenuItem asChild><Link to={`/admin/students/${s.id}/fees`}><IndianRupee className="h-4 w-4 mr-2" /> Update Fee</Link></DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setDeleteId(s.id)} className="text-destructive"><Trash2 className="h-4 w-4 mr-2" /> Delete</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} totalItems={filtered.length} pageSize={PAGE_SIZE} />

      <Dialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Student</DialogTitle>
            <DialogDescription>Are you sure you want to delete this student record? This action cannot be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
