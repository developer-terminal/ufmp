import { useState } from 'react'
import { Check, X, ShieldAlert, BadgeIndianRupee, Calendar, History, ClipboardList } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { useApp } from '@/context/AppContext'

export default function AdminClearancePage() {
  const { clearanceRequests, processClearanceRequest, addToast } = useApp()
  const [activeTab, setActiveTab] = useState('pending')

  // Dynamic rates dictionary keying request ID to typed exchange rate
  const [rates, setRates] = useState<Record<string, string>>({})

  const handleRateChange = (reqId: string, value: string) => {
    // Only allow positive numbers or decimal values
    if (value === '' || /^\d*\.?\d*$/.test(value)) {
      setRates((prev) => ({ ...prev, [reqId]: value }))
    }
  }

  const handleApprove = (reqId: string) => {
    const rateStr = rates[reqId]
    const rate = Number(rateStr)

    if (!rate || rate <= 0) {
      addToast({ title: 'Invalid Rate', description: 'Please enter a valid exchange rate for this transaction.', variant: 'error' })
      return
    }

    processClearanceRequest(reqId, rate, 'approved')
    // Clear state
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
      maximumFractionDigits: 0
    }).format(amount)
  }

  const pendingRequests = clearanceRequests.filter((r) => r.status === 'pending')
  const processedRequests = clearanceRequests.filter((r) => r.status !== 'pending')

  // Calculations for summary stats
  const totalPendingCount = pendingRequests.length
  const totalInrCleared = processedRequests
    .filter((r) => r.status === 'approved' && r.inrAmount)
    .reduce((sum, r) => sum + (r.inrAmount || 0), 0)

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumb items={[{ label: 'Clearance Section' }]} />
        <h1 className="text-2xl font-bold mt-2">Clearance Section</h1>
        <p className="text-muted-foreground">Approve student fee clearance requests and calculate equivalent INR values</p>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Pending Requests</CardTitle>
            <ShieldAlert className="h-4 w-4 text-warning" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalPendingCount}</div>
            <p className="text-xs text-muted-foreground">Requests waiting for currency exchange rates</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">INR Total Cleared</CardTitle>
            <BadgeIndianRupee className="h-4 w-4 text-success" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatInr(totalInrCleared)}</div>
            <p className="text-xs text-muted-foreground">Cumulative volume cleared in Indian Rupees</p>
          </CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="pending"><ClipboardList className="h-4 w-4 mr-2" /> Pending Approvals ({pendingRequests.length})</TabsTrigger>
          <TabsTrigger value="processed"><History className="h-4 w-4 mr-2" /> Clearance History ({processedRequests.length})</TabsTrigger>
        </TabsList>

        {/* Tab 1: Pending Requests */}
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

        {/* Tab 2: Clearance History */}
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
                          {req.status === 'approved' 
                            ? `${req.currency === 'USD' ? '₹ ' : '₹ '}${req.exchangeRate}` 
                            : '—'
                          }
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
