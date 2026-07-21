import { useParams, Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Pencil, User, Building, Receipt, Calendar, CreditCard, Shield, AlertTriangle } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { getStudentById as getLocalStudentById } from '@/data/mockData'
import { useStudents } from '@/context/StudentContext'
import { formatCurrency, formatUSD, formatINR, formatDate, getInitials, maskPassport, DEFAULT_EXCHANGE_RATE } from '@/utils/format'
import { StatusBadge } from '@/components/common/StatusBadge'
import type { YearFeeRecord } from '@/types'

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
  const { getStudentById } = useStudents()
  const student = id ? (getStudentById(id) || getLocalStudentById(id)) : undefined
  const defaultTab = searchParams.get('tab') || 'profile'

  if (!student) {
    return (
      <div className="space-y-6">
        <Breadcrumb items={[{ label: 'Students', href: '/admin/students' }, { label: 'View Student' }]} />
        <Card className="flex flex-col items-center justify-center p-12 text-center">
          <AlertTriangle className="h-12 w-12 text-destructive mb-4" />
          <h2 className="text-xl font-semibold">Student Not Found</h2>
          <p className="text-muted-foreground mt-1 max-w-sm">
            We couldn't find a student record with the ID "{id}". It may have been deleted or the link is invalid.
          </p>
          <Button className="mt-4" onClick={() => navigate('/admin/students')}>
            Back to Student List
          </Button>
        </Card>
      </div>
    )
  }

  const paidPercentage = Math.round((student.paidFee / student.totalFee) * 100) || 0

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
            <Link to={`/admin/students/${student.id}/fees`}><CreditCard className="h-4 w-4 mr-2" /> Update Fee</Link>
          </Button>
          <Button asChild>
            <Link to={`/admin/students/${student.id}/edit`}><Pencil className="h-4 w-4 mr-2" /> Edit Student</Link>
          </Button>
        </div>
      </div>

      {/* Main Student Header Card */}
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
                </div>
                <p className="text-sm font-mono text-muted-foreground mt-0.5">{student.sdmId}</p>
                <p className="text-xs text-muted-foreground mt-1">Course: <span className="font-semibold text-foreground">{student.course}</span> | Session: <span className="font-semibold text-foreground">{student.session}</span></p>
                {(student.branch || student.counsellor) && (
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {student.branch && <>Branch: <span className="font-semibold text-foreground">{student.branch}</span></>}
                    {student.branch && student.counsellor && ' · '}
                    {student.counsellor && <>Counsellor: <span className="font-semibold text-foreground">{student.counsellor}</span></>}
                  </p>
                )}
              </div>
            </div>

            <div className="w-full md:w-64 space-y-2">
              <div className="flex justify-between text-xs font-medium">
                <span>Fee Progress</span>
                <span className="text-primary font-bold">{paidPercentage}% Paid</span>
              </div>
              <div className="h-2 w-full bg-secondary rounded-full overflow-hidden">
                <div className="h-full bg-primary" style={{ width: `${paidPercentage}%` }} />
              </div>
              <div className="flex justify-between text-[10px] text-muted-foreground">
                <span>Paid: {formatCurrency(student.paidFee)}</span>
                <span>Total: {formatCurrency(student.totalFee)}</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Fee Overview Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Total Package Fee</p>
              <h3 className="text-xl font-bold mt-1">{formatUSD(student.totalFee)}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">{formatINR(student.totalFee * DEFAULT_EXCHANGE_RATE)}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><Receipt className="h-5 w-5" /></div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Total Paid Amount</p>
              <h3 className="text-xl font-bold text-emerald-600 mt-1">{formatUSD(student.paidFee)}</h3>
              <p className="text-xs text-emerald-600/70 mt-0.5">{formatINR(student.paidFee * DEFAULT_EXCHANGE_RATE)}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600"><CreditCard className="h-5 w-5" /></div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">
                {student.pendingFee < 0 ? 'Excess Amount' : 'Total Pending Fee'}
              </p>
              <h3 className={['text-xl font-bold mt-1', student.pendingFee < 0 ? 'text-blue-600 dark:text-blue-400' : 'text-amber-600'].join(' ')}>
                {student.pendingFee < 0 ? `-${formatUSD(Math.abs(student.pendingFee))}` : formatUSD(student.pendingFee)}
              </h3>
              <p className={['text-xs mt-0.5', student.pendingFee < 0 ? 'text-blue-600/70 dark:text-blue-400/70' : 'text-amber-600/70'].join(' ')}>
                {student.pendingFee < 0 ? `-${formatINR(Math.abs(student.pendingFee) * DEFAULT_EXCHANGE_RATE)}` : formatINR(student.pendingFee * DEFAULT_EXCHANGE_RATE)}
              </p>
            </div>
            <div className={['flex h-10 w-10 items-center justify-center rounded-lg', student.pendingFee < 0 ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/30 dark:text-blue-400' : 'bg-amber-50 text-amber-600'].join(' ')}>
              <Calendar className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tab Panels */}
      <Tabs key={defaultTab} defaultValue={defaultTab}>
        <TabsList>
          <TabsTrigger value="profile"><User className="h-4 w-4 mr-2" /> Profile Details</TabsTrigger>
          <TabsTrigger value="fees"><Receipt className="h-4 w-4 mr-2" /> Fee Records & History</TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="mt-6 space-y-6">
          <div className="grid gap-6 md:grid-cols-2">
            {/* Personal Details */}
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2"><User className="h-4 w-4 text-primary" /> Personal Information</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4 border-b pb-3">
                  <div><p className="text-xs text-muted-foreground">Full Name</p><p className="text-sm font-medium mt-0.5">{student.name}</p></div>
                  <div><p className="text-xs text-muted-foreground">Email Address</p><p className="text-sm font-medium mt-0.5 truncate">{student.email}</p></div>
                </div>
                <div className="grid grid-cols-2 gap-4 border-b pb-3">
                  <div><p className="text-xs text-muted-foreground">Phone Number</p><p className="text-sm font-medium mt-0.5">{student.phone}</p></div>
                  <div><p className="text-xs text-muted-foreground">Passport Number</p><p className="text-sm font-medium mt-0.5">{maskPassport(student.passportNumber)}</p></div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div><p className="text-xs text-muted-foreground">SDM ID</p><p className="text-sm font-medium mt-0.5 font-mono">{student.sdmId}</p></div>
                  <div><p className="text-xs text-muted-foreground">Admission Type</p><p className="text-sm font-medium mt-0.5 capitalize">{student.admissionType || 'Fresh'}</p></div>
                </div>
              </CardContent>
            </Card>

            {/* Hostel Allocation */}
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2"><Building className="h-4 w-4 text-primary" /> Hostel & Location Details</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4 border-b pb-3">
                  <div><p className="text-xs text-muted-foreground">Hostel Block</p><p className="text-sm font-medium mt-0.5">{student.hostelBlock || '—'}</p></div>
                  <div><p className="text-xs text-muted-foreground">Room Number</p><p className="text-sm font-medium mt-0.5">{student.hostelRoom || '—'}</p></div>
                </div>
                <div className="grid grid-cols-2 gap-4 border-b pb-3">
                  <div><p className="text-xs text-muted-foreground">University Name</p><p className="text-sm font-medium mt-0.5">{student.university}</p></div>
                  <div><p className="text-xs text-muted-foreground">Resident State/City</p><p className="text-sm font-medium mt-0.5">{[student.city, student.state].filter(Boolean).join(', ') || '—'}</p></div>
                </div>
                <div><p className="text-xs text-muted-foreground">Residential Address</p><p className="text-sm font-medium mt-0.5">{student.address || '—'}</p></div>
              </CardContent>
            </Card>

            {/* Parent & Guardian Contact details */}
            <Card className="md:col-span-2">
              <CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2"><Shield className="h-4 w-4 text-primary" /> Parent & Guardian Details</CardTitle></CardHeader>
              <CardContent className="grid gap-6 md:grid-cols-3">
                <div className="space-y-2 p-3 bg-muted/30 rounded-lg">
                  <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Primary Guardian</p>
                  <div><p className="text-[10px] text-muted-foreground">Name (Relation)</p><p className="text-sm font-medium">{student.guardianName} ({student.guardianRelation})</p></div>
                  <div><p className="text-[10px] text-muted-foreground">Phone Number</p><p className="text-sm font-medium">{student.guardianPhone}</p></div>
                </div>
                <div className="space-y-2 p-3 bg-muted/30 rounded-lg">
                  <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Father Info</p>
                  <div><p className="text-[10px] text-muted-foreground">Name</p><p className="text-sm font-medium">{student.fatherName || '—'}</p></div>
                  <div><p className="text-[10px] text-muted-foreground">Phone / Email</p><p className="text-sm font-medium truncate">{student.fatherPhone || '—'} {student.fatherEmail ? `(${student.fatherEmail})` : ''}</p></div>
                </div>
                <div className="space-y-2 p-3 bg-muted/30 rounded-lg">
                  <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Mother Info</p>
                  <div><p className="text-[10px] text-muted-foreground">Name</p><p className="text-sm font-medium">{student.motherName || '—'}</p></div>
                  <div><p className="text-[10px] text-muted-foreground">Phone / Email</p><p className="text-sm font-medium truncate">{student.motherPhone || '—'} {student.motherEmail ? `(${student.motherEmail})` : ''}</p></div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="fees" className="mt-6 space-y-6">
          {/* Year-wise Fee Breakdown from Excel yearFees array */}
          {student.yearFees && student.yearFees.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center justify-between">
                  <span>Year-Wise Fee Breakdown (2024-25 / 2025-26)</span>
                  <Badge variant="outline">{student.yearFees.length} Academic Years</Badge>
                </CardTitle>
                <CardDescription>Tuition and combined package fees per academic year in USD ($)</CardDescription>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Academic Year</TableHead>
                      <TableHead className="text-right">Tuition Fixed</TableHead>
                      <TableHead className="text-right">Tuition Received</TableHead>
                      <TableHead className="text-right">Tuition Pending</TableHead>
                      <TableHead className="text-right">Combined Fixed</TableHead>
                      <TableHead className="text-right">Combined Received</TableHead>
                      <TableHead className="text-right">Combined Pending</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {student.yearFees.map((yf: YearFeeRecord) => (
                      <TableRow key={yf.academicYear}>
                        <TableCell className="font-bold text-xs whitespace-nowrap">{yf.academicYear}</TableCell>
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
              </CardContent>
            </Card>
          )}

          {/* Fee Records Table */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center justify-between">
                <span>Year-Wise & Package Fee Ledger</span>
                <Badge variant="outline">{student.feeRecords.length} Records</Badge>
              </CardTitle>
              <CardDescription>Multi-year fee structure and payment breakdown in USD ($) and INR (₹)</CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Year / Academic Session</TableHead>
                    <TableHead>Fee Component / Package</TableHead>
                    <TableHead className="text-center">Exchange Rate</TableHead>
                    <TableHead className="text-right">Total Fee ($ / ₹)</TableHead>
                    <TableHead className="text-right">Paid Amount ($ / ₹)</TableHead>
                    <TableHead className="text-right">Pending Fee ($ / ₹)</TableHead>
                    <TableHead>Due Date</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {student.feeRecords.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-sm text-muted-foreground py-6">
                        No legacy fee records — see year-wise breakdown above.
                      </TableCell>
                    </TableRow>
                  ) : student.feeRecords.map((rec) => {
                    const rate = rec.exchangeRate || DEFAULT_EXCHANGE_RATE
                    const usdAmount = rec.amount
                    const inrAmount = rec.inrAmount || usdAmount * rate
                    const usdPaid = rec.paid
                    const inrPaid = rec.inrPaid || usdPaid * rate
                    const usdPending = rec.pending
                    const inrPending = rec.inrPending || usdPending * rate

                    return (
                      <TableRow key={rec.id}>
                        <TableCell className="font-semibold text-xs whitespace-nowrap">
                          {rec.yearLabel || `Year ${student.enrollmentYearOfStudy || 1} (${student.session})`}
                        </TableCell>
                        <TableCell className="font-medium text-sm">{rec.feeType}</TableCell>
                        <TableCell className="text-center font-mono text-xs text-muted-foreground whitespace-nowrap">
                          1 USD = ₹{rate.toFixed(2)}
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <div className="font-semibold text-sm">{formatUSD(usdAmount)}</div>
                          <div className="text-[11px] text-muted-foreground">{formatINR(inrAmount)}</div>
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <div className="font-semibold text-sm text-emerald-600">{formatUSD(usdPaid)}</div>
                          <div className="text-[11px] text-emerald-600/70">{formatINR(inrPaid)}</div>
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <div className="font-semibold text-sm text-amber-600">{formatUSD(usdPending)}</div>
                          <div className="text-[11px] text-amber-600/70">{formatINR(inrPending)}</div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{formatDate(rec.dueDate)}</TableCell>
                        <TableCell><StatusBadge status={rec.status} /></TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Payment Receipts History */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center justify-between">
                <span>1st–7th Installments & Payment Receipts History</span>
                <Badge variant="outline">{student.paymentHistory.length} Installments</Badge>
              </CardTitle>
              <CardDescription>Installment ledger with date, USD/INR conversion rate, payment mode, and office retain attribution</CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {student.paymentHistory.length === 0 ? (
                <div className="p-6 text-center text-muted-foreground text-sm">No payment history or installment receipts found.</div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Installment</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-center">Exchange Rate</TableHead>
                      <TableHead className="text-right">Paid Amount ($ / ₹)</TableHead>
                      <TableHead>Mode</TableHead>
                      <TableHead>Retain By / Office</TableHead>
                      <TableHead className="text-center">Proof</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {student.paymentHistory.map((pay, idx) => {
                      const rate = pay.exchangeRate || pay.rate || DEFAULT_EXCHANGE_RATE
                      const usdAmt = pay.amountUsd ?? pay.amount
                      const inrAmt = pay.inrAmount ?? (pay.rate && pay.rate > 1 ? pay.amount : Math.round(usdAmt * rate))
                      const instLabel = pay.installmentNumber || pay.installmentNo
                        ? `Installment ${pay.installmentNumber || pay.installmentNo}`
                        : (pay.feeType || `Installment ${idx + 1}`)

                      return (
                        <TableRow key={pay.id}>
                          <TableCell className="font-bold text-xs text-primary whitespace-nowrap">{instLabel}</TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{formatDate(pay.date)}</TableCell>
                          <TableCell className="text-center font-mono text-xs text-muted-foreground whitespace-nowrap">
                            1 USD = ₹{rate.toFixed(2)}
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            <div className="font-semibold text-sm text-emerald-600">{formatUSD(usdAmt)}</div>
                            <div className="text-[11px] text-emerald-600/70">{formatINR(inrAmt)}</div>
                          </TableCell>
                          <TableCell className="text-xs font-medium whitespace-nowrap">{pay.mode}</TableCell>
                          <TableCell className="text-xs text-muted-foreground max-w-[150px] truncate">{pay.retainBy || 'Main Office'}</TableCell>
                          <TableCell className="text-center whitespace-nowrap">
                            {pay.receiptUrl ? (
                              <a
                                href={pay.receiptUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline bg-primary/5 px-2 py-0.5 rounded border border-primary/20"
                              >
                                View Proof
                              </a>
                            ) : (
                              <span className="text-muted-foreground text-xs">—</span>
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
        </TabsContent>
      </Tabs>
    </div>
  )
}
