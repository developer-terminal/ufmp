import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, ArrowRight } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { useStudents } from '@/context/StudentContext'
import { useApp } from '@/context/AppContext'
import { formatUSD, formatINR, formatDate, DEFAULT_EXCHANGE_RATE } from '@/utils/format'

export default function AdminPaymentHistory() {
  const navigate = useNavigate()
  const { role } = useApp()
  const { students } = useStudents()

  const [search, setSearch] = useState('')
  const [modeFilter, setModeFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')

  const targetPrefix = role === 'super-admin' ? '/super-admin' : '/admin'

  // Extract all payment history entries across all students
  const allPayments = useMemo(() => {
    const list: any[] = []
    students.forEach((student) => {
      (student.paymentHistory || []).forEach((pay, idx) => {
        list.push({
          ...pay,
          studentId: student.id,
          studentName: student.name,
          sdmId: student.sdmId,
          course: student.course,
          session: student.session,
          university: student.university,
          index: idx,
        })
      })
    })
    // Sort by date descending (most recent payments first)
    return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  }, [students])

  // Filter payments
  const filteredPayments = useMemo(() => {
    const q = search.toLowerCase()
    return allPayments.filter((p) => {
      const matchesSearch =
        p.studentName.toLowerCase().includes(q) ||
        p.sdmId.toLowerCase().includes(q) ||
        (p.mode && p.mode.toLowerCase().includes(q)) ||
        (p.retainBy && p.retainBy.toLowerCase().includes(q))

      const matchesMode = modeFilter === 'all' || p.mode === modeFilter
      const matchesStatus = statusFilter === 'all' || (p.status || 'success') === statusFilter

      return matchesSearch && matchesMode && matchesStatus
    })
  }, [allPayments, search, modeFilter, statusFilter])

  // Get distinct payment modes for filter
  const paymentModes = useMemo(() => {
    const set = new Set<string>()
    allPayments.forEach((p) => { if (p.mode) set.add(p.mode) })
    return Array.from(set).sort()
  }, [allPayments])

  const handleRowClick = (studentId: string) => {
    navigate(`${targetPrefix}/students/${studentId}?tab=fees`)
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Payment History' }]} />
      
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Payment Ledger History</h1>
        <p className="text-muted-foreground">Audit log of all payments and installment receipts across all universities</p>
      </div>

      {/* Stats overview */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground font-medium uppercase">Total Payments Logged</CardTitle></CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{allPayments.length}</div>
            <p className="text-xs text-muted-foreground mt-1">Across all universities</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground font-medium uppercase">Successful Collection</CardTitle></CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">
              {formatUSD(allPayments.filter(p => (p.status || 'success') === 'success').reduce((sum, p) => sum + (p.amountUsd || 0), 0))}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Sum of successful payments</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground font-medium uppercase">Pending Clearances</CardTitle></CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-500">
              {allPayments.filter(p => p.status === 'pending').length}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Awaiting confirmation</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters Card */}
      <Card>
        <CardContent className="p-4 flex flex-col md:flex-row gap-4 items-center">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by student name, SDM ID, mode, retain by..."
              className="pl-9 w-full"
            />
          </div>
          
          <div className="flex gap-2 w-full md:w-auto">
            <select
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value)}
              className="h-9 rounded-md border bg-background px-3 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring w-full md:w-40"
            >
              <option value="all">All Modes</option>
              {paymentModes.map(m => <option key={m} value={m}>{m}</option>)}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-md border bg-background px-3 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring w-full md:w-40"
            >
              <option value="all">All Status</option>
              <option value="success">Success</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
            </select>
          </div>
        </CardContent>
      </Card>

      {/* Payments List Card */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Student</TableHead>
                  <TableHead>Installment</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Exchange Rate</TableHead>
                  <TableHead className="text-right">Paid Amount ($ / ₹)</TableHead>
                  <TableHead>Mode</TableHead>
                  <TableHead>Retain By / Office</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPayments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center h-32 text-muted-foreground">
                      No payments found matching your filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredPayments.map((pay, i) => {
                    const rate = pay.exchangeRate || pay.rate || DEFAULT_EXCHANGE_RATE
                    const usd = pay.amountUsd ?? pay.amount
                    const inr = pay.inrAmount ?? (pay.rate && pay.rate > 1 ? pay.amount : Math.round(usd * rate))
                    const instLabel = pay.installmentNumber || pay.installmentNo
                      ? `Installment ${pay.installmentNumber || pay.installmentNo}`
                      : `Installment ${pay.index + 1}`

                    return (
                      <TableRow
                        key={pay.id || i}
                        onClick={() => handleRowClick(pay.studentId)}
                        className="cursor-pointer hover:bg-muted/30 transition-colors"
                      >
                        <TableCell>
                          <div className="font-semibold text-sm">{pay.studentName}</div>
                          <div className="text-[11px] text-muted-foreground font-mono">{pay.sdmId.replace('rus-sdm-', '')}</div>
                        </TableCell>
                        <TableCell className="font-medium text-xs text-primary">{instLabel}</TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">{formatDate(pay.date)}</TableCell>
                        <TableCell className="text-right font-mono text-xs text-muted-foreground whitespace-nowrap">
                          1 USD = ₹{rate.toFixed(2)}
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <div className="font-bold text-sm text-emerald-600">{formatUSD(usd)}</div>
                          <div className="text-[10px] text-emerald-600/70">{formatINR(inr)}</div>
                        </TableCell>
                        <TableCell className="text-xs font-semibold">{pay.mode || '—'}</TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-[150px] truncate">{pay.retainBy || '—'}</TableCell>
                        <TableCell>
                          <Badge variant={(pay.status || 'success') === 'failed' ? 'destructive' : (pay.status || 'success') === 'pending' ? 'secondary' : 'success'} className="text-[10px] px-1.5 py-0.5">
                            {pay.status || 'success'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <ArrowRight className="h-4 w-4 text-muted-foreground" />
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
