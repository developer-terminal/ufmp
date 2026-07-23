import { useEffect, useState } from 'react'
import { useParams, Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Pencil,
  User,
  Building,
  Receipt,
  Calendar,
  CreditCard,
  Shield,
  AlertTriangle,
  ExternalLink,
  FileImage,
  Loader2,
} from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { useStudents } from '@/context/StudentContext'
import { studentRouteId, resolveStudentApiKey } from '@/utils/studentId'
import {
  formatCurrency,
  formatUSD,
  formatINR,
  formatDate,
  getInitials,
  maskPassport,
  DEFAULT_EXCHANGE_RATE,
  formatStudentAmount,
} from '@/utils/format'
import { StatusBadge } from '@/components/common/StatusBadge'
import { apiRequest } from '@/utils/api'
import { normalizeCurrency } from '@/utils/feeCalc'
import type { Student, YearFeeRecord } from '@/types'

function fmtFee(v: number | undefined | null, allowNegative = false): string {
  if (v === undefined || v === null) return '—'
  if (!allowNegative && v === 0) return '$0'
  if (v < 0) return `+$${Math.abs(v).toLocaleString()}`
  return formatUSD(v)
}

function feeColor(v: number | undefined | null, type: 'paid' | 'pending') {
  if (type === 'pending' && v != null && v < 0) return 'text-blue-600'
  if (type === 'paid') return 'text-emerald-600'
  return 'text-amber-600'
}

function YearFeeCell({ value, type }: { value?: number; type: 'paid' | 'pending' | 'fixed' }) {
  const color = type === 'fixed' ? '' : feeColor(value, type === 'paid' ? 'paid' : 'pending')
  return (
    <span className={`font-semibold text-sm ${color}`}>
      {fmtFee(value, type === 'pending')}
    </span>
  )
}

export default function AdminViewStudent() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { getStudentById, refreshStudents } = useStudents()
  const contextStudent = id ? getStudentById(id) : undefined
  const [liveStudent, setLiveStudent] = useState<Student | null>(null)
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const defaultTab = searchParams.get('tab') || 'profile'

  const student = liveStudent || contextStudent

  useEffect(() => {
    if (!id) {
      setLoading(false)
      return
    }
    const token = localStorage.getItem('feeflow-token')
    if (!token) {
      setLoading(false)
      setFetchError('Not authenticated')
      return
    }

    const apiKey = contextStudent
      ? resolveStudentApiKey(contextStudent, id)
      : id.replace(/^rus-sdm-/i, '')

    setLoading(true)
    setFetchError(null)
    apiRequest<Student>(`/api/students/${encodeURIComponent(apiKey)}`)
      .then((data) => {
        setLiveStudent(data)
        void refreshStudents()
      })
      .catch((err: Error) => {
        setFetchError(err.message || 'Student not found')
        if (!contextStudent) setLiveStudent(null)
      })
      .finally(() => setLoading(false))
  }, [id, contextStudent?.id, contextStudent?.sdmId])

  if (loading && !student) {
    return (
      <div className="flex items-center justify-center p-16 text-muted-foreground gap-2">
        <Loader2 className="h-5 w-5 animate-spin" />
        Loading student…
      </div>
    )
  }

  if (!student) {
    return (
      <div className="space-y-6">
        <Breadcrumb items={[{ label: 'Students', href: '/admin/students' }, { label: 'View Student' }]} />
        <Card className="flex flex-col items-center justify-center p-12 text-center">
          <AlertTriangle className="h-12 w-12 text-destructive mb-4" />
          <h2 className="text-xl font-semibold">Student Not Found</h2>
          <p className="text-muted-foreground mt-1 max-w-md">
            {fetchError || `We couldn't find a student with ID "${id}". The record may have been merged after a data re-import — open the student from the list using their SDM ID.`}
          </p>
          <Button className="mt-4" onClick={() => navigate('/admin/students')}>
            Back to Student List
          </Button>
        </Card>
      </div>
    )
  }

  const currency = normalizeCurrency(student.currency)
  const paidPercentage = student.totalFee > 0
    ? Math.min(100, Math.round((student.paidFee / student.totalFee) * 100))
    : 0
  const proofs = (student.paymentHistory || []).filter((p) => p.receiptUrl)
  const yearFees = (student.yearFees || []) as YearFeeRecord[]

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" asChild>
            <Link to="/admin/students"><ArrowLeft className="h-4 w-4" /></Link>
          </Button>
          <div>
            <Breadcrumb items={[{ label: 'Students', href: '/admin/students' }, { label: student.name }]} />
            <h1 className="text-2xl font-bold mt-1">Student Details</h1>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link to={`/admin/students/${studentRouteId(student)}/fees`}><CreditCard className="h-4 w-4 mr-2" /> Update Fee</Link>
          </Button>
          <Button asChild>
            <Link to={`/admin/students/${studentRouteId(student)}/edit`}><Pencil className="h-4 w-4 mr-2" /> Edit Student</Link>
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <Avatar className="h-16 w-16">
                <AvatarFallback className="text-xl bg-primary/10 text-primary">{getInitials(student.name)}</AvatarFallback>
              </Avatar>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xl font-bold">{student.name}</h2>
                  <Badge variant={student.status === 'active' ? 'success' : 'secondary'}>{student.status}</Badge>
                  <StatusBadge status={student.paymentStatus} />
                  <Badge variant="outline">{currency}</Badge>
                </div>
                <p className="text-sm font-mono text-muted-foreground mt-0.5">{student.sdmId}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Course: <span className="font-semibold text-foreground">{student.course}</span>
                  {' | '}
                  Session: <span className="font-semibold text-foreground">{student.session}</span>
                </p>
                {(student.branch || student.counsellor) && (
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {student.branch && <>Branch: <span className="font-semibold text-foreground">{student.branch}</span></>}
                    {student.branch && student.counsellor && ' · '}
                    {student.counsellor && <>Counsellor: <span className="font-semibold text-foreground">{student.counsellor}</span></>}
                  </p>
                )}
              </div>
            </div>

            <div className="w-full md:w-72 space-y-3">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-secondary/60 p-2">
                  <div className="text-[10px] uppercase text-muted-foreground">Fixed</div>
                  <div className="font-bold text-sm">{formatStudentAmount(student.totalFee, currency)}</div>
                </div>
                <div className="rounded-lg bg-emerald-500/10 p-2">
                  <div className="text-[10px] uppercase text-emerald-700">Received</div>
                  <div className="font-bold text-sm text-emerald-700">{formatStudentAmount(student.paidFee, currency)}</div>
                </div>
                <div className="rounded-lg bg-amber-500/10 p-2">
                  <div className="text-[10px] uppercase text-amber-700">Pending</div>
                  <div className="font-bold text-sm text-amber-700">{formatStudentAmount(student.pendingFee, currency)}</div>
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-medium">
                  <span>Fee Progress</span>
                  <span className="text-primary font-bold">{paidPercentage}% Paid</span>
                </div>
                <div className="h-2 w-full bg-secondary rounded-full overflow-hidden">
                  <div className="h-full bg-primary" style={{ width: `${Math.max(0, paidPercentage)}%` }} />
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue={defaultTab}>
        <TabsList className="flex flex-wrap h-auto gap-1">
          <TabsTrigger value="profile"><User className="h-4 w-4 mr-1.5" /> Profile</TabsTrigger>
          <TabsTrigger value="academic"><Building className="h-4 w-4 mr-1.5" /> Academic</TabsTrigger>
          <TabsTrigger value="fees"><Receipt className="h-4 w-4 mr-1.5" /> Fee Structure</TabsTrigger>
          <TabsTrigger value="docs"><Shield className="h-4 w-4 mr-1.5" /> Documents</TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="mt-6 space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Personal Information</CardTitle></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 text-sm">
              <div><span className="text-muted-foreground">Email</span><p className="font-medium">{student.email || '—'}</p></div>
              <div><span className="text-muted-foreground">Phone</span><p className="font-medium">{student.phone || student.contactNumber || '—'}</p></div>
              <div><span className="text-muted-foreground">Passport</span><p className="font-medium font-mono">{maskPassport(student.passportNumber)}</p></div>
              <div><span className="text-muted-foreground">Guardian</span><p className="font-medium">{student.guardianName || student.fatherName || '—'}</p></div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="academic" className="mt-6 space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Academic Details</CardTitle></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 text-sm">
              <div><span className="text-muted-foreground">University</span><p className="font-medium">{student.university}</p></div>
              <div><span className="text-muted-foreground">Course / Year</span><p className="font-medium">{student.course}</p></div>
              <div><span className="text-muted-foreground">Session</span><p className="font-medium">{student.session}</p></div>
              <div><span className="text-muted-foreground">Branch</span><p className="font-medium">{student.branch || student.branchName || '—'}</p></div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="fees" className="mt-6 space-y-6">
          {/* Fee summary strip */}
          <div className="grid gap-3 sm:grid-cols-3">
            <Card className="border-l-4 border-l-primary">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Fixed Fee</p>
                <p className="text-2xl font-bold mt-1">{formatStudentAmount(student.totalFee, currency)}</p>
              </CardContent>
            </Card>
            <Card className="border-l-4 border-l-emerald-500">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Received</p>
                <p className="text-2xl font-bold mt-1 text-emerald-600">{formatStudentAmount(student.paidFee, currency)}</p>
              </CardContent>
            </Card>
            <Card className="border-l-4 border-l-amber-500">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Pending</p>
                <p className={`text-2xl font-bold mt-1 ${student.pendingFee < 0 ? 'text-blue-600' : 'text-amber-600'}`}>
                  {formatStudentAmount(student.pendingFee, currency)}
                </p>
                {student.pendingFee < 0 && (
                  <p className="text-[11px] text-blue-600 mt-1">Credit / excess received</p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Year-wise structure */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Year-wise Fee Structure</CardTitle>
              <CardDescription>Fixed / received / pending by academic year</CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {yearFees.length === 0 ? (
                <div className="p-6 text-sm text-muted-foreground text-center">
                  No year-wise breakdown stored. Totals above reflect the current fee structure.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Academic Year</TableHead>
                      <TableHead className="text-right">Tuition Fixed</TableHead>
                      <TableHead className="text-right">Received</TableHead>
                      <TableHead className="text-right">Pending</TableHead>
                      <TableHead className="text-right">Combined Fixed</TableHead>
                      <TableHead className="text-right">Combined Recv</TableHead>
                      <TableHead className="text-right">Combined Pending</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {yearFees.map((yf, idx) => (
                      <TableRow key={`${yf.academicYear}-${idx}`}>
                        <TableCell className="font-medium">{yf.academicYear || `Year ${idx + 1}`}</TableCell>
                        <TableCell className="text-right"><YearFeeCell value={yf.tuitionFixed} type="fixed" /></TableCell>
                        <TableCell className="text-right"><YearFeeCell value={yf.tuitionReceived} type="paid" /></TableCell>
                        <TableCell className="text-right"><YearFeeCell value={yf.tuitionPending} type="pending" /></TableCell>
                        <TableCell className="text-right"><YearFeeCell value={yf.combinedFixed} type="fixed" /></TableCell>
                        <TableCell className="text-right"><YearFeeCell value={yf.combinedReceived} type="paid" /></TableCell>
                        <TableCell className="text-right"><YearFeeCell value={yf.combinedPending} type="pending" /></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Installment ledger + proofs */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Installment & Proof History</CardTitle>
                  <CardDescription>
                    Complete payment ledger with exchange rates and attached receipts
                  </CardDescription>
                </div>
                <div className="flex gap-2">
                  <Badge variant="outline">{student.paymentHistory?.length || 0} installments</Badge>
                  <Badge variant="secondary">{proofs.length} proofs</Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {!student.paymentHistory?.length ? (
                <div className="p-8 text-center text-muted-foreground text-sm">
                  No installment history yet. Use <strong>Update Fee</strong> to add payments and attach proof.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>#</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-center">Rate</TableHead>
                      <TableHead className="text-right">Amount ({currency})</TableHead>
                      <TableHead className="text-right">INR</TableHead>
                      <TableHead>Mode</TableHead>
                      <TableHead>Retain By</TableHead>
                      <TableHead className="text-center">Proof</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {student.paymentHistory.map((pay, idx) => {
                      const rate = pay.exchangeRate || pay.rate || DEFAULT_EXCHANGE_RATE
                      const usdAmt = pay.amountUsd ?? (currency === 'INR' ? 0 : pay.amount)
                      const inrAmt = pay.inrAmount ?? (currency === 'INR' ? pay.amount : Math.round((usdAmt || 0) * rate))
                      const instNo = pay.installmentNumber || pay.installmentNo || idx + 1
                      return (
                        <TableRow key={pay.id || `inst-${idx}`}>
                          <TableCell className="font-bold text-primary text-xs whitespace-nowrap">
                            Inst. {instNo}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              {formatDate(pay.date)}
                            </span>
                          </TableCell>
                          <TableCell className="text-center font-mono text-xs text-muted-foreground whitespace-nowrap">
                            ₹{Number(rate).toFixed(2)}/$
                          </TableCell>
                          <TableCell className="text-right font-semibold text-emerald-600 whitespace-nowrap">
                            {currency === 'INR'
                              ? formatINR(inrAmt || 0)
                              : formatStudentAmount(usdAmt || 0, currency)}
                          </TableCell>
                          <TableCell className="text-right text-xs text-muted-foreground whitespace-nowrap">
                            {formatINR(inrAmt || 0)}
                          </TableCell>
                          <TableCell className="text-xs font-medium whitespace-nowrap">{pay.mode}</TableCell>
                          <TableCell className="text-xs text-muted-foreground max-w-[140px] truncate">
                            {pay.retainBy || '—'}
                          </TableCell>
                          <TableCell className="text-center">
                            {pay.receiptUrl ? (
                              <a
                                href={pay.receiptUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline bg-primary/5 px-2 py-1 rounded border border-primary/20"
                              >
                                <FileImage className="h-3 w-3" />
                                View
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            ) : (
                              <span className="text-muted-foreground text-xs">No proof</span>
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

          {proofs.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Attached Proofs</CardTitle>
                <CardDescription>Payment receipts uploaded with installments</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {proofs.map((pay, idx) => (
                  <a
                    key={pay.id || idx}
                    href={pay.receiptUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-start gap-3 rounded-lg border p-3 hover:bg-secondary/40 transition-colors"
                  >
                    <div className="h-10 w-10 rounded-md bg-primary/10 flex items-center justify-center shrink-0">
                      <FileImage className="h-5 w-5 text-primary" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        Installment {pay.installmentNumber || pay.installmentNo || idx + 1}
                      </p>
                      <p className="text-xs text-muted-foreground">{formatDate(pay.date)} · {pay.mode}</p>
                      <p className="text-xs text-primary mt-1 inline-flex items-center gap-1">
                        Open attachment <ExternalLink className="h-3 w-3" />
                      </p>
                    </div>
                  </a>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Legacy fee records if any */}
          {(student.feeRecords?.length || 0) > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Legacy Fee Records</CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Type</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead className="text-right">Paid</TableHead>
                      <TableHead className="text-right">Pending</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {student.feeRecords.map((rec) => (
                      <TableRow key={rec.id}>
                        <TableCell className="font-medium text-sm">{rec.feeType}</TableCell>
                        <TableCell className="text-right">{formatCurrency(rec.amount)}</TableCell>
                        <TableCell className="text-right text-emerald-600">{formatCurrency(rec.paid)}</TableCell>
                        <TableCell className="text-right text-amber-600">{formatCurrency(rec.pending)}</TableCell>
                        <TableCell><StatusBadge status={rec.status} /></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="docs" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Documents</CardTitle>
              <CardDescription>Passport and other uploaded documents</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Document vault coming soon. Payment proofs are listed under the Fee Structure tab.
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
