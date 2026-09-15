import { Breadcrumb } from '@/components/common/Breadcrumb'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/common/EmptyState'
import { formatStudentAmount, getStudentYearLabel } from '@/utils/format'
import { normalizeCurrency } from '@/utils/feeCalc'
import { getStudentFeeSummary } from '@/utils/studentFees'
import { useStudentSelf } from '@/hooks/useStudentSelf'

export default function StudentFeeDetails() {
  const { student, loading, error } = useStudentSelf()

  if (loading) return <div className="text-muted-foreground">Loading fee details...</div>
  if (!student || error) {
    return <EmptyState title="Fee details unavailable" description={error || 'Please log in again.'} />
  }

  const summary = getStudentFeeSummary(student)
  const currency = normalizeCurrency(student.currency)
  const pendingByYear = summary.yearLogs.filter((row) => row.pending > 0)

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Fee Details' }]} />
      <div>
        <h1 className="text-2xl font-bold">Fee Details</h1>
        <p className="text-muted-foreground">
          {getStudentYearLabel(student)} · complete year-wise fee log · current fee year {summary.feeYear}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase font-medium">Current Fee</p>
            <p className="text-xl font-bold mt-1">{formatStudentAmount(summary.currentFee, currency)}</p>
            <p className="text-[11px] text-muted-foreground mt-1">Year {summary.feeYear}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase font-medium">Previous Year Fee</p>
            <p className="text-xl font-bold mt-1">{formatStudentAmount(summary.previousYearFee, currency)}</p>
            <p className="text-[11px] text-muted-foreground mt-1">
              {summary.previousYearLabel === '—' ? 'No previous year' : `Year ${summary.previousYearLabel}`}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase font-medium">Dues</p>
            <p className="text-xl font-bold text-red-600 dark:text-red-400 mt-1">{formatStudentAmount(summary.pending, currency)}</p>
            <p className="text-[11px] text-muted-foreground mt-1">Total outstanding</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase font-medium">Current Pending</p>
            <p className="text-xl font-bold text-red-600 dark:text-red-400 mt-1">{formatStudentAmount(summary.currentPending, currency)}</p>
            <p className="text-[11px] text-muted-foreground mt-1">{summary.feeYear}</p>
          </CardContent>
        </Card>
      </div>

      {(student.messOptedIn || student.otacOptedIn || (student.messCharges || 0) > 0 || (student.otac || 0) > 0) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Mess and Admin</CardTitle>
            <CardDescription>Add-on fees included in your total due.</CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Component</TableHead>
                  <TableHead className="text-right">Due</TableHead>
                  <TableHead className="text-right">Received</TableHead>
                  <TableHead className="text-right">Pending</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell>Mess</TableCell>
                  <TableCell className="text-right">{formatStudentAmount(student.messCharges || 0, currency)}</TableCell>
                  <TableCell className="text-right text-emerald-600">{formatStudentAmount(student.messReceived || 0, currency)}</TableCell>
                  <TableCell className="text-right text-red-600">{formatStudentAmount(student.messPending || 0, currency)}</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>Admin</TableCell>
                  <TableCell className="text-right">{formatStudentAmount(student.otac || 0, currency)}</TableCell>
                  <TableCell className="text-right text-emerald-600">{formatStudentAmount(student.otacReceived || 0, currency)}</TableCell>
                  <TableCell className="text-right text-red-600">{formatStudentAmount(student.otacPending || 0, currency)}</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Total Due Fee Log</CardTitle>
          <CardDescription>
            Year, previous year fee, current fee, dues, and pending amount for each academic year.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {summary.yearLogs.length === 0 ? (
            <div className="p-6 text-sm text-muted-foreground">
              No year-wise fee rows yet. Overall dues: {formatStudentAmount(summary.pending, currency)}.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Year</TableHead>
                  <TableHead className="text-right">Previous Year Fee</TableHead>
                  <TableHead className="text-right">Current Fee</TableHead>
                  <TableHead className="text-right text-emerald-600">Received</TableHead>
                  <TableHead className="text-right text-red-600">Dues</TableHead>
                  <TableHead className="text-right text-red-600">Pending Fee</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {summary.yearLogs.map((row) => (
                  <TableRow key={row.academicYear}>
                    <TableCell className="font-semibold">{row.academicYear}</TableCell>
                    <TableCell className="text-right font-medium">
                      {formatStudentAmount(row.previousYearFee, currency)}
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      {formatStudentAmount(row.currentFee, currency)}
                    </TableCell>
                    <TableCell className="text-right text-emerald-600 font-medium">
                      {formatStudentAmount(row.received, currency)}
                    </TableCell>
                    <TableCell className="text-right font-medium text-red-600 dark:text-red-400">
                      {formatStudentAmount(row.dues, currency)}
                    </TableCell>
                    <TableCell className="text-right font-medium text-red-600 dark:text-red-400">
                      <span className="whitespace-nowrap">
                        {row.academicYear}: {formatStudentAmount(row.pending, currency)}
                      </span>
                    </TableCell>
                    <TableCell>
                      {row.kind === 'current' ? (
                        <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-0">Current</Badge>
                      ) : row.pending > 0 ? (
                        <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-0">Pending</Badge>
                      ) : (
                        <StatusBadge status="paid" />
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Pending Fee by Year</CardTitle>
          <CardDescription>Outstanding amount tagged to each academic year.</CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {pendingByYear.length === 0 ? (
            <div className="p-6 text-sm text-muted-foreground">No pending fee. All years are cleared.</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Year</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Pending Fee</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pendingByYear.map((row) => (
                  <TableRow key={`pending-${row.academicYear}`}>
                    <TableCell className="font-semibold">{row.academicYear}</TableCell>
                    <TableCell>
                      {row.kind === 'current' ? (
                        <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-0">Current year</Badge>
                      ) : (
                        <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-400 border-0">Previous year dues</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-semibold text-amber-600">
                      {row.academicYear}: {formatStudentAmount(row.pending, currency)}
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow>
                  <TableCell className="font-semibold">Total</TableCell>
                  <TableCell />
                  <TableCell className="text-right font-bold">
                    {formatStudentAmount(pendingByYear.reduce((sum, row) => sum + row.pending, 0), currency)}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
