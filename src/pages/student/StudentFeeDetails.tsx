import { Breadcrumb } from '@/components/common/Breadcrumb'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { currentStudent } from '@/data/mockData'
import { formatUSD, formatDate } from '@/utils/format'
import { useApp } from '@/context/AppContext'

export default function StudentFeeDetails() {
  const { activeStudent, clearanceRequests, addClearanceRequest } = useApp()
  const student = activeStudent || currentStudent

  const approvedRequests = clearanceRequests.filter(
    (r) => r.studentId === student.id && r.status === 'approved'
  )

  const getApprovedRequest = (feeType: string) => {
    return approvedRequests.find((r) => r.feeType === feeType)
  }

  const hasPendingRequest = (feeType: string) => {
    return clearanceRequests.some(
      (r) => r.studentId === student.id && r.feeType === feeType && r.status === 'pending'
    )
  }

  const handleRequestClearance = (feeType: string, pendingAmount: number) => {
    const currency = 'USD'
    addClearanceRequest({
      studentId: student.id,
      studentName: student.name,
      sdmId: student.sdmId,
      feeType,
      amount: pendingAmount,
      currency
    })
  }

  // Calculate totals
  const totalUsdFee = student.totalFee
  let totalUsdPaid = 0
  let totalUsdPending = 0

  student.feeRecords.forEach((fee) => {
    const approved = getApprovedRequest(fee.feeType)
    if (approved) {
      totalUsdPaid += fee.amount
    } else {
      totalUsdPaid += fee.paid
      totalUsdPending += fee.pending
    }
  })

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Fee Details' }]} />
      <div>
        <h1 className="text-2xl font-bold">Fee Details</h1>
        <p className="text-muted-foreground">Complete breakdown of your fee structure</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Total Fee</p><p className="text-xl font-bold">{formatUSD(totalUsdFee)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Total Paid</p><p className="text-xl font-bold text-emerald-600">{formatUSD(totalUsdPaid)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Total Pending</p><p className="text-xl font-bold text-amber-600">{formatUSD(totalUsdPending)}</p></CardContent></Card>
      </div>

      {approvedRequests.length > 0 && (
        <div className="space-y-3">
          {approvedRequests.map((req) => (
            <div
              key={req.id}
              className="p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm"
            >
              <div>
                <span className="font-semibold block sm:inline">{req.feeType} approved! </span>
                Calculated INR Amount: <span className="font-bold">{new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(req.inrAmount || 0)}</span> (Rate: {req.exchangeRate}). Please check your registered email (<span className="underline">{student.email}</span>) for your secure payment link to complete payment.
              </div>
              <Badge variant="success" className="bg-emerald-500 text-white shrink-0 hover:bg-emerald-600 border-0">
                Payment Link Sent
              </Badge>
            </div>
          ))}
        </div>
      )}

      <Card>
        <CardHeader><CardTitle className="text-base">Fee Breakdown</CardTitle></CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fee Type</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead className="text-right">Pending</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {student.feeRecords.map((fee) => {
                const requested = hasPendingRequest(fee.feeType)
                const approvedReq = getApprovedRequest(fee.feeType)

                const displayAmount = formatUSD(fee.amount)

                const displayPaid = approvedReq
                  ? formatUSD(fee.amount)
                  : formatUSD(fee.paid)

                const displayPending = approvedReq
                  ? formatUSD(0)
                  : formatUSD(fee.pending)

                const displayStatus = approvedReq ? 'paid' : fee.status

                return (
                  <TableRow key={fee.id}>
                    <TableCell className="font-medium">{fee.feeType}</TableCell>
                    <TableCell className="text-right">{displayAmount}</TableCell>
                    <TableCell className="text-right text-emerald-600">{displayPaid}</TableCell>
                    <TableCell className="text-right text-amber-600">{displayPending}</TableCell>
                    <TableCell>{formatDate(fee.dueDate)}</TableCell>
                    <TableCell><StatusBadge status={displayStatus} /></TableCell>
                    <TableCell className="text-right">
                      {displayStatus !== 'paid' && fee.pending > 0 ? (
                        <Button
                          size="sm"
                          variant={requested ? 'secondary' : 'outline'}
                          disabled={requested}
                          onClick={() => handleRequestClearance(fee.feeType, fee.pending)}
                        >
                          {requested ? 'Requested' : 'Request to Pay'}
                        </Button>
                      ) : (
                        <div className="flex flex-col items-end">
                          <span className="text-xs text-emerald-600 font-semibold">Cleared</span>
                          <span className="text-[9px] text-muted-foreground font-normal">Check email for payment link</span>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
