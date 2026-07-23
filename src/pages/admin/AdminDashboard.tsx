import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Users, Clock, Wallet, BookOpen, Globe } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { StatCard } from '@/components/common/StatCard'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatCurrency, formatDate, getYearLabel } from '@/utils/format'
import { useApp } from '@/context/AppContext'
import { useStudents } from '@/context/StudentContext'

export default function AdminDashboard() {
  const { activities } = useApp()
  const { students: liveStudents } = useStudents()

  const adminStudents = useMemo(() => {
    return liveStudents.filter((s) => !s.adminId || s.adminId === 'admin-1')
  }, [liveStudents])

  const adminStats = useMemo(() => {
    const totalStudents = adminStudents.length

    // Split pending fees by currency
    const pendingUSD = adminStudents
      .filter(st => st.pendingFee > 0 && (st.currency || 'USD').toUpperCase() === 'USD')
      .reduce((sum, st) => sum + st.pendingFee, 0)
    const pendingINR = adminStudents
      .filter(st => st.pendingFee > 0 && (st.currency || '').toUpperCase() === 'INR')
      .reduce((sum, st) => sum + st.pendingFee, 0)
    const pendingFees = pendingUSD + pendingINR

    // Total fixed fee split by currency
    const totalFixed = adminStudents.reduce((sum, st) => sum + Math.abs(st.totalFee || 0), 0)
    const fixedUSD = adminStudents
      .filter(st => (st.currency || 'USD').toUpperCase() === 'USD')
      .reduce((sum, st) => sum + Math.abs(st.totalFee || 0), 0)
    const fixedINR = adminStudents
      .filter(st => (st.currency || '').toUpperCase() === 'INR')
      .reduce((sum, st) => sum + Math.abs(st.totalFee || 0), 0)

    const totalExcess = adminStudents.reduce((sum, st) => sum + (st.pendingFee < 0 ? Math.abs(st.pendingFee) : 0), 0)
    const totalCollection = adminStudents.reduce((sum, st) => sum + st.paidFee, 0)

    const todayStr = new Date().toISOString().split('T')[0]
    const todayCollection = adminStudents.reduce((sum, st) => {
      const todayPayments = (st.paymentHistory || []).filter((p) => p.date && p.date.startsWith(todayStr))
      return sum + todayPayments.reduce((pSum, p) => pSum + p.amount, 0)
    }, 0)

    return {
      totalStudents,
      pendingFees,
      pendingUSD,
      pendingINR,
      totalFixed,
      fixedUSD,
      fixedINR,
      totalExcess,
      totalCollection,
      todayCollection,
    }
  }, [adminStudents])

  const [selectedCountry, setSelectedCountry] = useState<string>('Russia')
  const [visibleCount, setVisibleCount] = useState<number>(10)

  const universitySummary = useMemo(() => {
    const groups: Record<
      string,
      {
        university: string
        session: string
        pendingCount: number
        pendingAmount: number
        paidCount: number
        paidAmount: number
        country: string
      }
    > = {}

    adminStudents.forEach((st) => {
      // Attribute existing universities dynamically
      const country = st.university === 'Lincoln American University' ? 'Guyana' : 'Russia'
      if (selectedCountry !== 'all' && country !== selectedCountry) return

      const key = `${st.university}-${st.session}`
      if (!groups[key]) {
        groups[key] = {
          university: st.university,
          session: st.session || '—',
          pendingCount: 0,
          pendingAmount: 0,
          paidCount: 0,
          paidAmount: 0,
          country,
        }
      }

      if (st.pendingFee > 0) {
        groups[key].pendingCount++
        groups[key].pendingAmount += st.pendingFee
      } else if (st.pendingFee <= 0 && st.totalFee > 0) {
        groups[key].paidCount++
        groups[key].paidAmount += st.paidFee || 0
      }
    })

    return Object.values(groups).sort((a, b) => a.university.localeCompare(b.university))
  }, [adminStudents, selectedCountry])

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Dashboard' }]} />
      <div>
        <h1 className="text-2xl font-bold">Admin Dashboard</h1>
        <p className="text-muted-foreground">Overview of your assigned students</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Link to="/admin/students" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Total Students" value={adminStats.totalStudents} icon={Users} variant="primary" />
        </Link>
        <Link to="/admin/students?filter=pending" className="block transition-transform hover:-translate-y-0.5">
          <StatCard
            title="Pending Fee (USD)"
            value={`$${adminStats.pendingUSD.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`}
            icon={Clock}
            variant="warning"
          />
        </Link>
        <Link to="/admin/students?filter=pending" className="block transition-transform hover:-translate-y-0.5">
          <StatCard
            title="Pending Fee (INR)"
            value={adminStats.pendingINR > 0 ? `₹${adminStats.pendingINR.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}` : '—'}
            icon={Clock}
            variant="warning"
          />
        </Link>
        <Link to="/admin/reports" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Total Collection" value={formatCurrency(adminStats.totalCollection)} icon={Wallet} variant="success" />
        </Link>
        <Link to="/admin/students?filter=excess" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Excess Amount" value={formatCurrency(adminStats.totalExcess)} icon={Wallet} variant="primary" />
        </Link>
        <StatCard
          title="Total Fixed Fee"
          value={`$${adminStats.fixedUSD.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`}
          subtitle={adminStats.fixedINR > 0 ? `+ ₹${adminStats.fixedINR.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} INR` : undefined}
          icon={BookOpen}
          variant="primary"
        />
      </div>

      {/* ── University Summary Section ── */}
      <Card className="border border-slate-100 dark:border-slate-800/80 shadow-sm">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b">
          <div>
            <CardTitle className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Globe className="h-5 w-5 text-indigo-500" />
              University Wise Overview
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground mt-1">
              Live statistics grouped by university and academic session
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-muted-foreground whitespace-nowrap uppercase tracking-wider">Select Country:</span>
            <Select value={selectedCountry} onValueChange={(v) => { setSelectedCountry(v); setVisibleCount(10); }}>
              <SelectTrigger className="w-40 h-9 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Countries</SelectItem>
                <SelectItem value="Russia">Russia</SelectItem>
                <SelectItem value="Guyana">Guyana</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/50 dark:bg-slate-900/30">
                  <TableHead className="font-semibold text-slate-700 dark:text-slate-300">University Name</TableHead>
                  <TableHead className="font-semibold text-slate-700 dark:text-slate-300 text-center">Total Students, Count of pending amount</TableHead>
                  <TableHead className="font-semibold text-slate-700 dark:text-slate-300 text-center">Total Students, Count of Paid Amount</TableHead>
                  <TableHead className="font-semibold text-slate-700 dark:text-slate-300">Session</TableHead>
                  <TableHead className="font-semibold text-slate-700 dark:text-slate-300 text-center">Year of Study</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {universitySummary.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-muted-foreground text-sm">
                      No records found for the selected country filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  universitySummary.slice(0, visibleCount).map((row, idx) => (
                    <TableRow key={`${row.university}-${row.session}-${idx}`} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/10">
                      <TableCell className="font-semibold text-slate-800 dark:text-slate-200">{row.university}</TableCell>
                      <TableCell className="text-center">
                        <Link
                          to={`/admin/students?university=${encodeURIComponent(row.university)}&session=${encodeURIComponent(row.session)}&filter=pending`}
                          className="inline-flex items-center justify-center px-3 py-1.5 text-xs font-semibold rounded-full bg-amber-500/10 text-amber-600 hover:bg-amber-500/20 dark:bg-amber-500/20 dark:text-amber-400 border border-amber-500/10 hover:border-amber-500/30 transition-all duration-200"
                        >
                          {row.pendingCount} | {formatCurrency(row.pendingAmount)}
                        </Link>
                      </TableCell>
                      <TableCell className="text-center">
                        <Link
                          to={`/admin/students?university=${encodeURIComponent(row.university)}&session=${encodeURIComponent(row.session)}&filter=paid`}
                          className="inline-flex items-center justify-center px-3 py-1.5 text-xs font-semibold rounded-full bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 dark:bg-emerald-500/20 dark:text-emerald-400 border border-emerald-500/10 hover:border-emerald-500/30 transition-all duration-200"
                        >
                          {row.paidCount} | {formatCurrency(row.paidAmount)}
                        </Link>
                      </TableCell>
                      <TableCell className="text-slate-600 dark:text-slate-400 font-medium">{row.session}</TableCell>
                      <TableCell className="text-center">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 whitespace-nowrap">
                          {getYearLabel(row.session)}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          {universitySummary.length > visibleCount && (
            <div className="p-3 border-t text-center">
              <button
                onClick={() => setVisibleCount((prev) => prev + 10)}
                className="text-xs font-bold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 hover:underline cursor-pointer"
              >
                View More Universities
              </button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Recent Activities</CardTitle>
          <Link to="/admin/students" className="text-sm text-primary hover:underline">View all students</Link>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {activities.map((a) => (
              <div key={a.id} className="flex items-start gap-3 pb-4 border-b last:border-0 last:pb-0">
                <div className="mt-1 h-2 w-2 rounded-full bg-primary shrink-0" />
                <div className="flex-1">
                  <p className="text-sm font-medium">{a.action}</p>
                  <p className="text-xs text-muted-foreground">{a.description}</p>
                </div>
                <span className="text-xs text-muted-foreground whitespace-nowrap">{formatDate(a.timestamp)}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
