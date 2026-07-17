import { useParams, Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Pencil, User, Building, Receipt, Calendar, CreditCard, Shield, AlertTriangle } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { getStudentById } from '@/data/mockData'
import { formatCurrency, formatDate, getInitials, maskPassport } from '@/utils/format'
import { StatusBadge } from '@/components/common/StatusBadge'

export default function AdminViewStudent() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const student = id ? getStudentById(id) : undefined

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

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Total Fee</p>
              <h3 className="text-xl font-bold mt-1">{formatCurrency(student.totalFee)}</h3>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><Receipt className="h-5 w-5" /></div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Paid Fee</p>
              <h3 className="text-xl font-bold mt-1 text-emerald-600">{formatCurrency(student.paidFee)}</h3>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600"><CreditCard className="h-5 w-5" /></div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Pending Fee</p>
              <h3 className="text-xl font-bold mt-1 text-amber-600">{formatCurrency(student.pendingFee)}</h3>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600"><Calendar className="h-5 w-5" /></div>
          </CardContent>
        </Card>
      </div>

      {/* Tab Panels */}
      <Tabs defaultValue="profile">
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
          {/* Fee Records Table */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center justify-between">
                <span>Fee Breakdown & Records</span>
                <Badge variant="outline">{student.feeRecords.length} Categories</Badge>
              </CardTitle>
              <CardDescription>Individual components of due fees</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fee Component</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="text-right">Paid</TableHead>
                    <TableHead className="text-right">Pending</TableHead>
                    <TableHead>Due Date</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {student.feeRecords.map((rec) => (
                    <TableRow key={rec.id}>
                      <TableCell className="font-medium">{rec.feeType}</TableCell>
                      <TableCell className="text-right">{formatCurrency(rec.amount)}</TableCell>
                      <TableCell className="text-right text-emerald-600">{formatCurrency(rec.paid)}</TableCell>
                      <TableCell className="text-right text-amber-600">{formatCurrency(rec.pending)}</TableCell>
                      <TableCell>{formatDate(rec.dueDate)}</TableCell>
                      <TableCell><StatusBadge status={rec.status} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Payment Receipts History */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center justify-between">
                <span>Transaction & Receipts History</span>
                <Badge variant="outline">{student.paymentHistory.length} Receipts</Badge>
              </CardTitle>
              <CardDescription>History of payments made by student</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {student.paymentHistory.length === 0 ? (
                <div className="p-6 text-center text-muted-foreground text-sm">No payment history found.</div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Receipt No</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Payment Mode</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {student.paymentHistory.map((pay) => (
                      <TableRow key={pay.id}>
                        <TableCell className="font-mono font-medium text-xs text-primary">{pay.receiptNo}</TableCell>
                        <TableCell>{formatDate(pay.date)}</TableCell>
                        <TableCell className="text-sm">{pay.description}</TableCell>
                        <TableCell className="text-xs font-medium">{pay.mode}</TableCell>
                        <TableCell className="text-right font-medium text-emerald-600">{formatCurrency(pay.amount)}</TableCell>
                        <TableCell>
                          <Badge variant={pay.status === 'success' ? 'success' : pay.status === 'failed' ? 'destructive' : 'secondary'}>
                            {pay.status}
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
