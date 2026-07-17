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
import { students } from '@/data/mockData'
import { formatCurrency, getInitials } from '@/utils/format'
import { useApp } from '@/context/AppContext'
import { MoreHorizontal } from 'lucide-react'

const PAGE_SIZE = 10

export default function AdminStudents() {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const { addToast } = useApp()

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    return students.filter((s) =>
      s.name.toLowerCase().includes(q) ||
      s.sdmId.toLowerCase().includes(q) ||
      s.university.toLowerCase().includes(q)
    )
  }, [search])

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE)
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const handleDelete = () => {
    addToast({ title: 'Student deleted', description: 'Student record has been removed (UI only).', variant: 'success' })
    setDeleteId(null)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Breadcrumb items={[{ label: 'Students' }]} />
          <h1 className="text-2xl font-bold mt-2">Student Management</h1>
          <p className="text-muted-foreground">{filtered.length.toLocaleString()} students</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportButtons
            data={filtered}
            filename="student-records.csv"
            headers={['SDM ID', 'Name', 'Email', 'Phone', 'Passport', 'University', 'Course', 'Session', 'Total Fee', 'Paid Fee', 'Pending Fee', 'Payment Status', 'Status']}
            transformRow={(s) => [
              s.sdmId,
              s.name,
              s.email,
              s.phone,
              s.passportNumber,
              s.university,
              s.course,
              s.session,
              s.totalFee,
              s.paidFee,
              s.pendingFee,
              s.paymentStatus,
              s.status
            ]}
          />
          <Button asChild><Link to="/admin/students/add"><Plus className="h-4 w-4 mr-2" /> Add Student</Link></Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-4">
          <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1) }} placeholder="Search by name, SDM ID, university..." className="max-w-md" />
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
