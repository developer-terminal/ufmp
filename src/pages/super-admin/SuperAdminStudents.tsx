import { useState, useMemo } from 'react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { SearchInput } from '@/components/common/SearchInput'
import { Pagination } from '@/components/common/Pagination'
import { ExportButtons } from '@/components/common/ExportButtons'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { students } from '@/data/mockData'
import { formatCurrency, getInitials } from '@/utils/format'

const PAGE_SIZE = 15

export default function SuperAdminStudents() {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [sortField, setSortField] = useState<'name' | 'pendingFee'>('name')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    let result = students.filter((s) =>
      s.name.toLowerCase().includes(q) || s.sdmId.toLowerCase().includes(q) || s.university.toLowerCase().includes(q)
    )
    result.sort((a, b) => {
      const cmp = sortField === 'name' ? a.name.localeCompare(b.name) : a.pendingFee - b.pendingFee
      return sortDir === 'asc' ? cmp : -cmp
    })
    return result
  }, [search, sortField, sortDir])

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE)
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const toggleSort = (field: typeof sortField) => {
    if (sortField === field) setSortDir((d) => d === 'asc' ? 'desc' : 'asc')
    else { setSortField(field); setSortDir('asc') }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Breadcrumb items={[{ label: 'All Students' }]} />
          <h1 className="text-2xl font-bold mt-2">All Students</h1>
          <p className="text-muted-foreground">{filtered.length.toLocaleString()} students across all universities</p>
        </div>
        <ExportButtons />
      </div>

      <Card>
        <CardContent className="p-4">
          <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1) }} placeholder="Search students..." className="max-w-md" />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto max-h-[600px]">
            <Table>
              <TableHeader className="sticky top-0 bg-card z-10">
                <TableRow>
                  <TableHead className="cursor-pointer" onClick={() => toggleSort('name')}>Student {sortField === 'name' && (sortDir === 'asc' ? '↑' : '↓')}</TableHead>
                  <TableHead>SDM ID</TableHead>
                  <TableHead>University</TableHead>
                  <TableHead>Session</TableHead>
                  <TableHead className="text-right">Total Fee</TableHead>
                  <TableHead className="text-right cursor-pointer" onClick={() => toggleSort('pendingFee')}>Pending {sortField === 'pendingFee' && (sortDir === 'asc' ? '↑' : '↓')}</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Active</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginated.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar className="h-8 w-8"><AvatarFallback className="text-xs bg-primary/10 text-primary">{getInitials(s.name)}</AvatarFallback></Avatar>
                        <span className="font-medium whitespace-nowrap">{s.name}</span>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-sm">{s.sdmId}</TableCell>
                    <TableCell className="text-sm max-w-[140px] truncate">{s.university.split(' ').slice(-2).join(' ')}</TableCell>
                    <TableCell>{s.session}</TableCell>
                    <TableCell className="text-right">{formatCurrency(s.totalFee)}</TableCell>
                    <TableCell className="text-right font-medium">{formatCurrency(s.pendingFee)}</TableCell>
                    <TableCell><StatusBadge status={s.paymentStatus} /></TableCell>
                    <TableCell><Badge variant={s.status === 'active' ? 'success' : 'secondary'}>{s.status}</Badge></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} totalItems={filtered.length} pageSize={PAGE_SIZE} />
    </div>
  )
}
