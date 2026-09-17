import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, ArrowRight } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { useApp } from '@/context/AppContext'
import { apiRequest } from '@/utils/api'
import { formatUSD, formatDateTime, DEFAULT_EXCHANGE_RATE, formatStudentAmount, displayText, getStudentYearLabel } from '@/utils/format'
import { normalizeCurrency } from '@/utils/feeCalc'
import { isAuditRole } from '@/utils/portal'

interface ApiPayment {
  _id: string
  studentId?: {
    _id?: string
    name?: string
    sdmId?: string
    currency?: string
    university?: string
    universityName?: string
    session?: string
    enrollmentYearOfStudy?: number
    currentYearOfStudy?: number
    yearManualOverride?: number
    yearOfStudy?: string
    course?: string
  } | string
  amountUsd?: number
  amountInr?: number
  exchangeRate?: number
  mode?: string
  status?: string
  description?: string
  createdAt?: string
}

export default function AdminPaymentHistory() {
  const navigate = useNavigate()
  const { role } = useApp()
  const readOnly = isAuditRole(role)
  const [apiPayments, setApiPayments] = useState<ApiPayment[]>([])
  const [search, setSearch] = useState('')
  const [modeFilter, setModeFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [currencyFilter, setCurrencyFilter] = useState('all')

  const targetPrefix = role === 'super-admin' ? '/super-admin' : role === 'audit' ? '/audit' : '/admin'

  useEffect(() => {
    const token = localStorage.getItem('feeflow-token')
    if (!token) return
    apiRequest<ApiPayment[]>('/api/payments')
      .then((data) => setApiPayments(Array.isArray(data) ? data : []))
      .catch(() => setApiPayments([]))
  }, [])

  const allPayments = useMemo(() => {
    return apiPayments.map((pay) => {
      const populated = typeof pay.studentId === 'object' ? pay.studentId : undefined
      const rawId = populated?._id || String(pay.studentId || '')
      return {
        id: pay._id,
        studentId: rawId,
        studentName: populated?.name || 'Unknown',
        sdmId: populated?.sdmId || '',
        university: populated?.university || populated?.universityName || '',
        yearLabel: populated
          ? getStudentYearLabel({
              session: populated.session,
              enrollmentYearOfStudy: populated.enrollmentYearOfStudy,
              currentYearOfStudy: populated.currentYearOfStudy,
              yearManualOverride: populated.yearManualOverride,
              course: populated.course || populated.yearOfStudy,
            })
          : '—',
        amountUsd: pay.amountUsd,
        inrAmount: pay.amountInr,
        rate: pay.exchangeRate,
        exchangeRate: pay.exchangeRate,
        mode: pay.mode,
        status: pay.status || 'success',
        date: pay.createdAt || new Date().toISOString(),
        description: pay.description,
        installmentNo: pay.description?.match(/Installment (\d+)/)?.[1],
        currency: normalizeCurrency(populated?.currency),
      }
    })
  }, [apiPayments])

  const filteredPayments = useMemo(() => {
    const q = search.toLowerCase()
    return allPayments.filter((p) => {
      const matchesSearch =
        p.studentName?.toLowerCase().includes(q) ||
        p.sdmId?.toLowerCase().includes(q) ||
        p.university?.toLowerCase().includes(q) ||
        p.yearLabel?.toLowerCase().includes(q) ||
        (p.mode && p.mode.toLowerCase().includes(q))

      const matchesMode = modeFilter === 'all' || p.mode === modeFilter
      const matchesStatus = statusFilter === 'all' || (p.status || 'success') === statusFilter
      const matchesCurrency = currencyFilter === 'all' || normalizeCurrency(p.currency) === currencyFilter

      return matchesSearch && matchesMode && matchesStatus && matchesCurrency
    })
  }, [allPayments, search, modeFilter, statusFilter, currencyFilter])

  const totalsByCurrency = useMemo(() => {
    const map = new Map<string, number>()
    for (const p of filteredPayments) {
      if ((p.status || 'success') !== 'success') continue
      const c = normalizeCurrency(p.currency)
      const amt = Number(p.amountUsd ?? 0)
      map.set(c, (map.get(c) || 0) + amt)
    }
    return [...map.entries()]
  }, [filteredPayments])

  const paymentModes = useMemo(() => {
    const set = new Set<string>()
    allPayments.forEach((p) => { if (p.mode) set.add(p.mode) })
    return Array.from(set).sort()
  }, [allPayments])

  const handleRowClick = (pay: { studentId?: string; sdmId?: string }) => {
    if (readOnly) return
    const routeId = pay.sdmId
      ? String(pay.sdmId).replace(/^rus-sdm-/i, '')
      : pay.studentId
    if (!routeId) return
    navigate(`${targetPrefix}/students/${routeId}?tab=fees`)
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Report Generation' }, { label: 'Payment History' }]} />

      <div>
        <h1 className="text-2xl font-bold tracking-tight">Payment Ledger History</h1>
        <p className="text-muted-foreground">Audit log of payments from MongoDB and installment receipts</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground font-medium uppercase">Total Payments Logged</CardTitle></CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{allPayments.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground font-medium uppercase">Successful Collection</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-1">
              {totalsByCurrency.length === 0 ? (
                <div className="text-2xl font-bold text-emerald-600">—</div>
              ) : (
                totalsByCurrency.map(([code, amt]) => (
                  <div key={code} className="text-lg font-bold text-emerald-600">
                    {formatStudentAmount(amt, code)}
                  </div>
                ))
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Grouped by currency (not blended)</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground font-medium uppercase">Pending Clearances</CardTitle></CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-500">
              {allPayments.filter(p => p.status === 'pending').length}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-4 flex flex-col md:flex-row gap-4 items-center">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by student name, SDM ID, university, year, mode..." className="pl-9 w-full" />
          </div>
          <div className="flex gap-2 w-full md:w-auto">
            <select value={modeFilter} onChange={(e) => setModeFilter(e.target.value)} className="h-9 rounded-md border bg-background px-3 text-sm w-full md:w-40">
              <option value="all">All Modes</option>
              {paymentModes.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-9 rounded-md border bg-background px-3 text-sm w-full md:w-40">
              <option value="all">All Status</option>
              <option value="success">Success</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
            </select>
            <select value={currencyFilter} onChange={(e) => setCurrencyFilter(e.target.value)} className="h-9 rounded-md border bg-background px-3 text-sm w-full md:w-40">
              <option value="all">All Currencies</option>
              <option value="USD">USD</option>
              <option value="INR">INR</option>
              <option value="RUB">RUB</option>
            </select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Student</TableHead>
                  <TableHead>University</TableHead>
                  <TableHead>Year</TableHead>
                  <TableHead>Installment</TableHead>
                  <TableHead>Date & Time</TableHead>
                  <TableHead className="text-right">Exchange Rate</TableHead>
                  <TableHead className="text-right">Received Amount ($)</TableHead>
                  <TableHead>Mode</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPayments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center h-32 text-muted-foreground">
                      No payments found matching your filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredPayments.map((pay, i) => {
                    const rate = pay.exchangeRate || pay.rate || DEFAULT_EXCHANGE_RATE
                    const usd = pay.amountUsd ?? 0
                    const instLabel = pay.installmentNo ? `Installment ${pay.installmentNo}` : pay.description || 'Payment'

                    return (
                      <TableRow
                        key={pay.id || i}
                        onClick={() => handleRowClick(pay)}
                        className={readOnly ? 'hover:bg-muted/30 transition-colors' : 'cursor-pointer hover:bg-muted/30 transition-colors'}
                      >
                        <TableCell>
                          <div className="font-semibold text-sm">{pay.studentName}</div>
                          <div className="text-[11px] text-muted-foreground font-mono">{String(pay.sdmId || '').replace('rus-sdm-', '')}</div>
                        </TableCell>
                        <TableCell className="text-xs max-w-[12rem]">
                          <div className="font-medium leading-snug">{displayText(pay.university)}</div>
                        </TableCell>
                        <TableCell className="text-xs whitespace-nowrap">{pay.yearLabel || '—'}</TableCell>
                        <TableCell className="font-medium text-xs text-primary">{instLabel}</TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">{formatDateTime(pay.date)}</TableCell>
                        <TableCell className="text-right font-mono text-xs text-muted-foreground whitespace-nowrap">1 USD = ₹{rate.toFixed(2)}</TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <div className="font-bold text-sm text-emerald-600">{formatUSD(usd)}</div>
                        </TableCell>
                        <TableCell className="text-xs font-semibold">{pay.mode || '—'}</TableCell>
                        <TableCell>
                          <Badge variant={(pay.status || 'success') === 'failed' ? 'destructive' : (pay.status || 'success') === 'pending' ? 'secondary' : 'success'} className="text-[10px] px-1.5 py-0.5">
                            {pay.status || 'success'}
                          </Badge>
                        </TableCell>
                        <TableCell>{readOnly ? null : <ArrowRight className="h-4 w-4 text-muted-foreground" />}</TableCell>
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
