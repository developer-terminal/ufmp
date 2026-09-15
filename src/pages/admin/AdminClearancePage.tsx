import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Check,
  X,
  ShieldAlert,
  BadgeIndianRupee,
  Calendar,
  History,
  ClipboardList,
  Search,
  FileImage,
  Receipt,
  Eye,
} from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { SecureFileLink } from '@/components/common/SecureFileLink'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { useApp } from '@/context/AppContext'
import { useStudentList } from '@/hooks/useStudentList'
import { useStudentStats } from '@/hooks/useStudentStats'
import { studentRouteId, resolveStudentApiKey } from '@/utils/studentId'
import { formatDate, formatINR, formatStudentAmount, DEFAULT_EXCHANGE_RATE } from '@/utils/format'
import { normalizeCurrency } from '@/utils/feeCalc'
import { apiRequest } from '@/utils/api'
import { retainByLabel } from '@/utils/feeAddOns'
import type { Student } from '@/types'

export default function AdminClearancePage() {
  const { clearanceRequests, processClearanceRequest, addToast } = useApp()
  const { stats } = useStudentStats({})
  const [activeTab, setActiveTab] = useState('ledger')
  const [rates, setRates] = useState<Record<string, string>>({})
  const [ledgerSearch, setLedgerSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selected, setSelected] = useState<Student | null>(null)
  const [loadingSelected, setLoadingSelected] = useState(false)

  const { items: filteredStudents } = useStudentList({
    q: debouncedSearch,
    page: 1,
    limit: 40,
  })

  const handleRateChange = (reqId: string, value: string) => {
    if (value === '' || /^\d*\.?\d*$/.test(value)) {
      setRates((prev) => ({ ...prev, [reqId]: value }))
    }
  }

  const handleApprove = (reqId: string) => {
    const rate = Number(rates[reqId])
    if (!rate || rate <= 0) {
      addToast({ title: 'Invalid Rate', description: 'Please enter a valid exchange rate for this transaction.', variant: 'error' })
      return
    }
    processClearanceRequest(reqId, rate, 'approved')
    setRates((prev) => {
      const copy = { ...prev }
      delete copy[reqId]
      return copy
    })
  }

  const handleReject = (reqId: string) => {
    processClearanceRequest(reqId, 0, 'rejected')
  }

  const formatCurrency = (amount: number, currency: 'USD' | 'RUB') => {
    return `${currency} ${amount.toLocaleString()}`
  }

  const formatInr = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount)
  }

  const pendingRequests = clearanceRequests.filter((r) => r.status === 'pending')
  const processedRequests = clearanceRequests.filter((r) => r.status !== 'pending')
  const totalPendingCount = pendingRequests.length
  const totalInrCleared = processedRequests
    .filter((r) => r.status === 'approved' && r.inrAmount)
    .reduce((sum, r) => sum + (r.inrAmount || 0), 0)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(ledgerSearch.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [ledgerSearch])

  useEffect(() => {
    if (!selectedId && filteredStudents[0]) {
      setSelectedId(filteredStudents[0].id)
    }
  }, [filteredStudents, selectedId])

  useEffect(() => {
    if (!selectedId) {
      setSelected(null)
      return
    }
    const row = filteredStudents.find((s) => s.id === selectedId)
    const apiKey = row
      ? resolveStudentApiKey(row, selectedId)
      : selectedId.replace(/^rus-sdm-/i, '')
    setLoadingSelected(true)
    apiRequest<Student>(`/api/students/${encodeURIComponent(apiKey)}`)
      .then((data) => setSelected(data))
      .catch(() => setSelected(null))
      .finally(() => setLoadingSelected(false))
  }, [selectedId])

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumb items={[{ label: 'Clearance Section' }]} />
        <h1 className="text-2xl font-bold mt-2">Clearance & Fee Ledger</h1>
        <p className="text-muted-foreground">
          Review full fee structure history, payment proofs, and process clearance requests
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Pending Requests</CardTitle>
            <ShieldAlert className="h-4 w-4 text-warning" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalPendingCount}</div>
            <p className="text-xs text-muted-foreground">Waiting for exchange rate approval</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">INR Total Cleared</CardTitle>
            <BadgeIndianRupee className="h-4 w-4 text-success" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatInr(totalInrCleared)}</div>
            <p className="text-xs text-muted-foreground">Approved clearance volume</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Students in Ledger</CardTitle>
            <Receipt className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalStudents.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">Search any student for fee + proof history</p>
          </CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="flex flex-wrap h-auto gap-1">
          <TabsTrigger value="ledger"><Receipt className="h-4 w-4 mr-2" /> Fee Ledger & Proofs</TabsTrigger>
          <TabsTrigger value="pending"><ClipboardList className="h-4 w-4 mr-2" /> Pending Approvals ({pendingRequests.length})</TabsTrigger>
          <TabsTrigger value="processed"><History className="h-4 w-4 mr-2" /> Clearance History ({processedRequests.length})</TabsTrigger>
        </TabsList>

        {/* Fee Ledger */}
        <TabsContent value="ledger" className="mt-6">
          <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
            <Card className="h-fit">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Find Student</CardTitle>
                <CardDescription>Search by name, SDM ID, or branch</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    className="pl-9"
                    placeholder="e.g. PRITY or 13200"
                    value={ledgerSearch}
                    onChange={(e) => {
                      setLedgerSearch(e.target.value)
                      setSelectedId(null)
                    }}
                  />
                </div>
                <div className="max-h-[520px] overflow-y-auto space-y-1 pr-1">
                  {filteredStudents.length === 0 ? (
                    <p className="text-sm text-muted-foreground p-3 text-center">No students match.</p>
                  ) : (
                    filteredStudents.map((s) => {
                      const active = selected?.id === s.id
                      const cur = normalizeCurrency(s.currency)
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setSelectedId(s.id)}
                          className={`w-full text-left rounded-md border px-3 py-2 transition-colors ${
                            active ? 'border-primary bg-primary/5' : 'hover:bg-secondary/50'
                          }`}
                        >
                          <div className="font-semibold text-sm truncate">{s.name}</div>
                          <div className="text-[11px] font-mono text-muted-foreground">
                            {(s.sdmId || '').replace(/^rus-sdm-/i, '')}
                          </div>
                          <div className="flex justify-between text-[11px] mt-1">
                            <span className="text-emerald-600">Recv {formatStudentAmount(s.paidFee, cur)}</span>
                            <span className={s.pendingFee < 0 ? 'text-blue-600' : 'text-amber-600'}>
                              Pend {formatStudentAmount(s.pendingFee, cur)}
                            </span>
                          </div>
                        </button>
                      )
                    })
                  )}
                </div>
              </CardContent>
            </Card>

            <div className="space-y-4">
              {loadingSelected && !selected ? (
                <Card className="p-12 text-center text-muted-foreground text-sm">
                  Loading student ledger…
                </Card>
              ) : !selected ? (
                <Card className="p-12 text-center text-muted-foreground text-sm">
                  Select a student to view complete fee structure and proofs.
                </Card>
              ) : (
                <>
                  <Card>
                    <CardContent className="p-5">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div>
                          <h2 className="text-xl font-bold">{selected.name}</h2>
                          <p className="text-sm font-mono text-muted-foreground mt-0.5">{selected.sdmId}</p>
                          <p className="text-xs text-muted-foreground mt-1">
                            {selected.course} · {selected.session} · {normalizeCurrency(selected.currency)}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <Button variant="outline" size="sm" asChild>
                            <Link to={`/admin/students/${studentRouteId(selected)}?tab=fees`}>
                              <Eye className="h-4 w-4 mr-1.5" /> Full Profile
                            </Link>
                          </Button>
                          <Button size="sm" asChild>
                            <Link to={`/admin/students/${studentRouteId(selected)}/fees`}>
                              Update Fee
                            </Link>
                          </Button>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-3 mt-4">
                        <div className="rounded-lg bg-secondary/50 p-3">
                          <div className="text-[10px] uppercase text-muted-foreground">Fixed</div>
                          <div className="font-bold">{formatStudentAmount(selected.totalFee, selected.currency)}</div>
                        </div>
                        <div className="rounded-lg bg-emerald-500/10 p-3">
                          <div className="text-[10px] uppercase text-emerald-700">Received</div>
                          <div className="font-bold text-emerald-700">{formatStudentAmount(selected.paidFee, selected.currency)}</div>
                        </div>
                        <div className="rounded-lg bg-amber-500/10 p-3">
                          <div className="text-[10px] uppercase text-amber-700">Pending</div>
                          <div className={`font-bold ${selected.pendingFee < 0 ? 'text-blue-600' : 'text-amber-700'}`}>
                            {formatStudentAmount(selected.pendingFee, selected.currency)}
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div>
                          <CardTitle className="text-base">Installment History & Proofs</CardTitle>
                          <CardDescription>All recorded payments for this student</CardDescription>
                        </div>
                        <Badge variant="outline">{selected.paymentHistory?.length || 0} entries</Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="p-0 overflow-x-auto">
                      {!selected.paymentHistory?.length ? (
                        <div className="p-8 text-center text-sm text-muted-foreground">
                          No installment history for this student yet.
                        </div>
                      ) : (
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>#</TableHead>
                              <TableHead>Date</TableHead>
                              <TableHead className="text-right">Amount</TableHead>
                              <TableHead className="text-right">INR</TableHead>
                              <TableHead>Mode</TableHead>
                              <TableHead>Retain By</TableHead>
                              <TableHead className="text-center">Proof</TableHead>
                              <TableHead>Status</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {selected.paymentHistory.map((pay, idx) => {
                              const cur = normalizeCurrency(selected.currency)
                              const rate = pay.exchangeRate || pay.rate || DEFAULT_EXCHANGE_RATE
                              const amt = cur === 'INR'
                                ? Number(pay.inrAmount ?? pay.amount ?? 0)
                                : Number(pay.amountUsd ?? pay.amount ?? 0)
                              const inr = Number(pay.inrAmount ?? Math.round(amt * rate))
                              return (
                                <TableRow key={pay.id || idx}>
                                  <TableCell className="font-bold text-xs text-primary whitespace-nowrap">
                                    Inst. {pay.installmentNumber || pay.installmentNo || idx + 1}
                                  </TableCell>
                                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                    <span className="inline-flex items-center gap-1">
                                      <Calendar className="h-3 w-3" />
                                      {formatDate(pay.date)}
                                    </span>
                                  </TableCell>
                                  <TableCell className="text-right font-semibold text-emerald-600 whitespace-nowrap">
                                    {formatStudentAmount(amt, cur)}
                                  </TableCell>
                                  <TableCell className="text-right text-xs text-muted-foreground whitespace-nowrap">
                                    {formatINR(inr)}
                                  </TableCell>
                                  <TableCell className="text-xs">{pay.mode}</TableCell>
                                  <TableCell className="text-xs text-muted-foreground max-w-[120px] truncate">
                                    {retainByLabel(pay.retainBy) || '—'}
                                  </TableCell>
                                  <TableCell className="text-center">
                                    {pay.receiptUrl ? (
                                      <SecureFileLink
                                        href={pay.receiptUrl}
                                        fileName={`receipt-${pay.installmentNo || ''}.pdf`}
                                        className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline bg-primary/5 px-2 py-1 rounded border border-primary/20"
                                      >
                                        <FileImage className="h-3 w-3" />
                                        View
                                      </SecureFileLink>
                                    ) : (
                                      <span className="text-xs text-muted-foreground">No proof</span>
                                    )}
                                  </TableCell>
                                  <TableCell>
                                    <Badge variant={pay.status === 'failed' ? 'destructive' : 'success'}>
                                      {pay.status || 'success'}
                                    </Badge>
                                  </TableCell>
                                </TableRow>
                              )
                            })}
                          </TableBody>
                        </Table>
                      )}
                    </CardContent>
                  </Card>
                </>
              )}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="pending" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Pending Fee Requests</CardTitle>
              <CardDescription>Enter the conversion rate to calculate and clear student fees in INR</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {pendingRequests.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground text-sm">No pending clearance requests.</div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student</TableHead>
                      <TableHead>SDM ID</TableHead>
                      <TableHead>Fee Type</TableHead>
                      <TableHead>Fee Amount</TableHead>
                      <TableHead className="w-40">Rate of the Day</TableHead>
                      <TableHead className="w-44 text-right">Calculated INR</TableHead>
                      <TableHead className="w-32 text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pendingRequests.map((req) => {
                      const rate = rates[req.id] || ''
                      const calculatedInr = rate ? Math.round(req.amount * Number(rate)) : 0
                      return (
                        <TableRow key={req.id}>
                          <TableCell className="font-medium">{req.studentName}</TableCell>
                          <TableCell><Badge variant="outline">{req.sdmId}</Badge></TableCell>
                          <TableCell>{req.feeType}</TableCell>
                          <TableCell className="font-semibold text-primary">
                            {formatCurrency(req.amount, req.currency)}
                          </TableCell>
                          <TableCell>
                            <div className="relative flex items-center">
                              <span className="absolute left-2.5 text-xs text-muted-foreground font-semibold">
                                {req.currency === 'USD' ? '₹/$' : '₹/₽'}
                              </span>
                              <Input
                                className="pl-10 h-8 text-sm"
                                type="text"
                                placeholder="e.g. 84.5"
                                value={rate}
                                onChange={(e) => handleRateChange(req.id, e.target.value)}
                              />
                            </div>
                          </TableCell>
                          <TableCell className="text-right font-bold text-success text-base">
                            {calculatedInr > 0 ? formatInr(calculatedInr) : '—'}
                          </TableCell>
                          <TableCell className="text-right space-x-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={!rate || Number(rate) <= 0}
                              className="h-8 w-8 text-success hover:bg-success/10"
                              onClick={() => handleApprove(req.id)}
                            >
                              <Check className="h-4.5 w-4.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive hover:bg-destructive/10"
                              onClick={() => handleReject(req.id)}
                            >
                              <X className="h-4.5 w-4.5" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="processed" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Clearance History</CardTitle>
              <CardDescription>Records of approved conversions and rejected requests</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {processedRequests.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground text-sm">No processed clearance records found.</div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student</TableHead>
                      <TableHead>Fee Type</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Conversion Rate</TableHead>
                      <TableHead>Calculated INR</TableHead>
                      <TableHead>Processed Date</TableHead>
                      <TableHead className="text-right">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {processedRequests.map((req) => (
                      <TableRow key={req.id}>
                        <TableCell>
                          <div>
                            <div className="font-medium">{req.studentName}</div>
                            <div className="text-[10px] text-muted-foreground">{req.sdmId}</div>
                          </div>
                        </TableCell>
                        <TableCell>{req.feeType}</TableCell>
                        <TableCell className="font-semibold">
                          {formatCurrency(req.amount, req.currency)}
                        </TableCell>
                        <TableCell>
                          {req.status === 'approved' ? `₹ ${req.exchangeRate}` : '—'}
                        </TableCell>
                        <TableCell className="font-bold text-success">
                          {req.inrAmount ? formatInr(req.inrAmount) : '—'}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1 text-muted-foreground text-xs">
                            <Calendar className="h-3.5 w-3.5" />
                            {req.clearedDate ? new Date(req.clearedDate).toLocaleDateString() : '—'}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge variant={req.status === 'approved' ? 'success' : 'destructive'}>
                            {req.status === 'approved' ? 'Approved' : 'Rejected'}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
