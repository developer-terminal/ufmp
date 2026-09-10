import { Link } from 'react-router-dom'
import { Users, Clock, Wallet, Building2, Eye } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { StatCard } from '@/components/common/StatCard'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useApp } from '@/context/AppContext'
import { useStudentList } from '@/hooks/useStudentList'
import { useStudentStats } from '@/hooks/useStudentStats'
import { formatStudentAmount, getStudentYearLabel } from '@/utils/format'
import { activeStudentCount, rusticatedStudentCaption } from '@/utils/dashboardFees'
import { studentRouteId } from '@/utils/studentId'
import { listStudentFees } from '@/utils/studentFees'
import { type SupportedCurrency } from '@/utils/feeCalc'
import type { CurrencyTotals } from '@/types/studentList'

function formatMultiCurrency(totals: CurrencyTotals): string {
  const parts: string[] = []
  if (totals.USD) parts.push(`${formatStudentAmount(totals.USD, 'USD')} USD`)
  if (totals.INR) parts.push(`${formatStudentAmount(totals.INR, 'INR')} INR`)
  if (totals.RUB) parts.push(`${formatStudentAmount(totals.RUB, 'RUB')} RUB`)
  return parts.length > 0 ? parts.join(' · ') : `${formatStudentAmount(0, 'USD')} USD`
}

function multiCurrencySubtitle(totals: CurrencyTotals, primary: SupportedCurrency): string | undefined {
  const others = (['USD', 'INR', 'RUB'] as SupportedCurrency[])
    .filter((c) => c !== primary && totals[c] !== 0)
    .map((c) => `${formatStudentAmount(totals[c], c)} ${c}`)
  return others.length ? others.join(' · ') : undefined
}

function primaryCurrencyValue(totals: CurrencyTotals): { value: string; subtitle?: string } {
  const entries = (['USD', 'INR', 'RUB'] as SupportedCurrency[])
    .map((c) => ({ c, v: totals[c] }))
    .filter((e) => e.v !== 0)
  if (entries.length === 0) {
    return { value: `${formatStudentAmount(0, 'USD')} USD` }
  }
  entries.sort((a, b) => Math.abs(b.v) - Math.abs(a.v))
  const primary = entries[0].c
  return {
    value: `${formatStudentAmount(totals[primary], primary)} ${primary}`,
    subtitle: multiCurrencySubtitle(totals, primary),
  }
}

export default function UniversityDashboard() {
  const { currentUser } = useApp()
  const { stats, loading: statsLoading } = useStudentStats({})
  const { items: recent, loading: listLoading } = useStudentList({ page: 1, limit: 8 })
  const loading = statsLoading || listLoading

  const uniName = currentUser?.universityName || 'Your University'
  const uniCode = currentUser?.universityCode
  const rusticatedCount = stats.rusticatedCount || 0
  const studentsCount = activeStudentCount(stats.totalStudents, rusticatedCount)

  const collectedDisplay = primaryCurrencyValue(stats.paid)
  const fixedDisplay = primaryCurrencyValue(stats.fixed)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <Breadcrumb items={[{ label: 'University Portal' }]} />
          <h1 className="text-2xl font-bold mt-1">Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Read-only view for{' '}
            <span className="font-semibold text-foreground">{uniName}</span>
            {uniCode ? (
              <Badge variant="outline" className="ml-2 font-mono text-[10px]">{uniCode}</Badge>
            ) : null}
          </p>
        </div>
        <Badge variant="secondary" className="w-fit">View only — no edits</Badge>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Students"
          value={String(studentsCount)}
          caption={rusticatedStudentCaption(rusticatedCount)}
          icon={Users}
        />
        <StatCard title="Pending Students" value={String(stats.pendingCount)} icon={Clock} variant="danger" />
        <StatCard
          title="Collected (Paid)"
          value={collectedDisplay.value}
          subtitle={collectedDisplay.subtitle}
          icon={Wallet}
          variant="success"
        />
        <StatCard
          title="Fixed Fees"
          value={fixedDisplay.value}
          subtitle={fixedDisplay.subtitle}
          icon={Building2}
          variant="info"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Pending amount</CardDescription>
            <CardTitle className="text-xl text-red-700 dark:text-red-400 leading-snug">
              {formatMultiCurrency(stats.pending)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Fully paid</CardDescription>
            <CardTitle className="text-xl text-emerald-700">{stats.paidCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Excess / overpayment</CardDescription>
            <CardTitle className="text-xl text-blue-700 leading-snug">
              {formatMultiCurrency(stats.excess)}
              <span className="block text-sm font-medium text-muted-foreground mt-1">
                {stats.excessCount} student{stats.excessCount === 1 ? '' : 's'}
              </span>
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Recent students</CardTitle>
            <CardDescription>Same fee logic as admin — Pending (&gt; 0) and Excess (&lt; 0) are split</CardDescription>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link to="/university/students">View all</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground py-8 text-center">Loading…</p>
          ) : recent.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No students linked to this university yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Year</TableHead>
                  <TableHead className="text-right">Fixed</TableHead>
                  <TableHead className="text-right">Paid</TableHead>
                  <TableHead className="text-right">Pending</TableHead>
                  <TableHead className="text-right">Excess</TableHead>
                  <TableHead className="w-16" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {recent.map((s) => {
                  const { fixed, received, pending, currency: cur } = listStudentFees(s)
                  const pendingDue = pending > 0 ? pending : 0
                  const excessAmt = pending < 0 ? Math.abs(pending) : 0
                  return (
                    <TableRow key={s.id}>
                      <TableCell>
                        <div className="font-medium">{s.name}</div>
                        <div className="text-xs font-mono text-muted-foreground">{s.sdmId}</div>
                      </TableCell>
                      <TableCell className="text-sm">{getStudentYearLabel(s)}</TableCell>
                      <TableCell className="text-sm text-right">{formatStudentAmount(fixed, cur)}</TableCell>
                      <TableCell className="text-sm text-right text-emerald-700">{formatStudentAmount(received, cur)}</TableCell>
                      <TableCell className="text-sm text-right text-amber-700">
                        {pendingDue > 0 ? formatStudentAmount(pendingDue, cur) : '—'}
                      </TableCell>
                      <TableCell className="text-sm text-right text-blue-600">
                        {excessAmt > 0 ? formatStudentAmount(excessAmt, cur) : '—'}
                      </TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon" asChild>
                          <Link to={`/university/students/${studentRouteId(s)}`}><Eye className="h-4 w-4" /></Link>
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
    </div>
  )
}
