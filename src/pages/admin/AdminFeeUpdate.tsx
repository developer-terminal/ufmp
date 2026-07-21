import { useForm } from 'react-hook-form'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { Receipt, ArrowLeft } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { getStudentById as getLocalStudentById, updateStudent } from '@/data/mockData'
import { formatUSD, formatINR, DEFAULT_EXCHANGE_RATE } from '@/utils/format'
import { useApp } from '@/context/AppContext'
import { useStudents } from '@/context/StudentContext'
import { EmptyState } from '@/components/common/EmptyState'
import { apiRequest } from '@/utils/api'
import { useState, useEffect, useMemo } from 'react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'

export default function AdminFeeUpdate() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { addToast, logActivity } = useApp()
  const { getStudentById, source, refreshStudents } = useStudents()
  const student = getStudentById(id ?? '') || getLocalStudentById(id ?? '')

  const firstAvailableInstNo = useMemo(() => {
    const savedNos = (student?.paymentHistory || []).map((p: any) => p.installmentNo || p.installmentNumber)
    for (let i = 1; i <= 7; i++) {
      if (!savedNos.includes(i)) return i
    }
    return 1
  }, [student])

  // ─── Local state for Installments ──────────────────────────────────────────
  const [history, setHistory] = useState<any[]>(student?.paymentHistory || [])
  const [selectedInstNo, setSelectedInstNo] = useState<number>(1)

  useEffect(() => {
    if (firstAvailableInstNo) {
      setSelectedInstNo(firstAvailableInstNo)
    }
  }, [firstAvailableInstNo])

  const [instDate, setInstDate] = useState<string>('')
  const [instRate, setInstRate] = useState<number>(DEFAULT_EXCHANGE_RATE)
  const [instAmount, setInstAmount] = useState<number>(0)
  const [instCurrency, setInstCurrency] = useState<'USD' | 'INR'>('USD')
  const [instMode, setInstMode] = useState<string>('Online')
  const [instRetainBy, setInstRetainBy] = useState<string>('')
  const [instStatus, setInstStatus] = useState<'success' | 'pending' | 'failed'>('success')
  const [instReceiptUrl, setInstReceiptUrl] = useState<string>('')

  // Load selected installment details when selectedInstNo changes
  useEffect(() => {
    if (!student) return
    const inst = history.find((p) => (p.installmentNo === selectedInstNo || p.installmentNumber === selectedInstNo))
    if (inst) {
      setInstDate(inst.date ? inst.date.substring(0, 10) : '')
      const rateVal = inst.rate || inst.exchangeRate || DEFAULT_EXCHANGE_RATE
      setInstRate(rateVal)
      
      const hasRate = rateVal && rateVal > 1
      if (hasRate) {
        setInstAmount(inst.amount || inst.inrAmount || 0)
        setInstCurrency('INR')
      } else {
        setInstAmount(inst.amountUsd || inst.amount || 0)
        setInstCurrency('USD')
      }
      setInstMode(inst.mode || 'Online')
      setInstRetainBy(inst.retainBy || '')
      setInstStatus(inst.status || 'success')
      setInstReceiptUrl(inst.receiptUrl || '')
    } else {
      setInstDate('')
      setInstRate(DEFAULT_EXCHANGE_RATE)
      setInstAmount(0)
      setInstCurrency('USD')
      setInstMode('Online')
      setInstRetainBy('')
      setInstStatus('success')
      setInstReceiptUrl('')
    }
  }, [selectedInstNo, history, student])

  const { register, handleSubmit, setValue, watch } = useForm({
    defaultValues: student ? {
      academicFee: student.academicFee || 0,
      hostelFee: student.hostelFee || 0,
      messCharges: student.messCharges || 0,
      exchangeRate: DEFAULT_EXCHANGE_RATE,
      paymentStatus: student.paymentStatus,
      remarks: student.remark || '',
    } : {},
  })

  if (!student) {
    return <EmptyState title="Student not found" actionLabel="Back to Students" onAction={() => navigate('/admin/students')} />
  }

  const handleUpdateInstallment = () => {
    const rateVal = Number(instRate) || DEFAULT_EXCHANGE_RATE
    const inputAmt = Number(instAmount) || 0
    let amountUsd = 0
    let inrAmount = 0

    if (instCurrency === 'INR') {
      inrAmount = inputAmt
      amountUsd = rateVal > 0 ? Math.round((inrAmount / rateVal) * 100) / 100 : 0
    } else {
      amountUsd = inputAmt
      inrAmount = Math.round(amountUsd * rateVal)
    }

    const newInst = {
      id: `inst-${selectedInstNo}-${Date.now()}`,
      installmentNo: selectedInstNo,
      installmentNumber: selectedInstNo,
      date: instDate,
      rate: rateVal,
      exchangeRate: rateVal,
      amount: instCurrency === 'INR' ? inrAmount : amountUsd,
      amountUsd: amountUsd,
      inrAmount: inrAmount,
      mode: instMode,
      retainBy: instRetainBy,
      status: instStatus,
      receiptUrl: instReceiptUrl,
    }

    setHistory((prev) => {
      const filtered = prev.filter((p) => p.installmentNo !== selectedInstNo && p.installmentNumber !== selectedInstNo)
      return [...filtered, newInst].sort((a, b) => (a.installmentNo || 0) - (b.installmentNo || 0))
    })

    addToast({
      title: 'Installment updated',
      description: `Installment ${selectedInstNo} details saved to preview.`,
      variant: 'success',
    })
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    // Limit file size to 2MB to keep base64 string manageable
    if (file.size > 2 * 1024 * 1024) {
      addToast({
        title: 'File too large',
        description: 'Please upload an image smaller than 2MB.',
        variant: 'error',
      })
      return
    }

    const reader = new FileReader()
    reader.onloadend = () => {
      setInstReceiptUrl(reader.result as string)
      addToast({
        title: 'Proof uploaded',
        description: 'Payment receipt proof saved successfully.',
        variant: 'success',
      })
    }
    reader.readAsDataURL(file)
  }

  const handleClearInstallment = () => {
    setHistory((prev) => {
      return prev.filter((p) => p.installmentNo !== selectedInstNo && p.installmentNumber !== selectedInstNo)
    })
    addToast({
      title: 'Installment cleared',
      description: `Installment ${selectedInstNo} has been removed.`,
      variant: 'info',
    })
  }

  const rate = Number(watch('exchangeRate')) || DEFAULT_EXCHANGE_RATE
  const academicFee = Number(watch('academicFee')) || 0
  const hostelFee = Number(watch('hostelFee')) || 0
  const messCharges = Number(watch('messCharges')) || 0
  const totalUsd = academicFee + hostelFee + messCharges
  const totalInr = totalUsd * rate

  const paidFee = useMemo(() => {
    return history
      .filter((p) => p.status === 'success' || !p.status)
      .reduce((sum, p) => sum + (p.amountUsd || 0), 0)
  }, [history])

  const pendingFee = totalUsd - paidFee

  const onSubmit = async (data: any) => {
    const updatedStudent = {
      ...student,
      academicFee: Number(data.academicFee) || 0,
      hostelFee: Number(data.hostelFee) || 0,
      messCharges: Number(data.messCharges) || 0,
      paymentStatus: data.paymentStatus,
      remark: data.remarks,
      totalFee: totalUsd,
      paidFee: paidFee,
      pendingFee: pendingFee,
      paymentHistory: history,
      installments: history,
    }

    try {
      if (source === 'api' && localStorage.getItem('feeflow-token')) {
        await apiRequest(`/api/students/${student.id}`, {
          method: 'PATCH',
          body: JSON.stringify(updatedStudent),
        })
        await refreshStudents()
        await logActivity('UPDATE_FEE', `Updated fee structure & installments for ${student.name} (${student.sdmId})`)
        addToast({ title: 'Fee updated', description: `Fee details for ${student.name} have been updated in MongoDB.`, variant: 'success' })
        navigate('/admin/students')
        return
      }
    } catch (err: any) {
      console.error('API update failed, falling back to local:', err.message)
    }

    updateStudent(student.id, updatedStudent)
    await logActivity('UPDATE_FEE', `Updated fee structure & installments for ${student.name} (${student.sdmId})`)
    addToast({ title: 'Fee updated', description: `Fee details for ${student.name} have been updated locally.`, variant: 'success' })
    navigate('/admin/students')
  }

  const generateReceipt = () => {
    addToast({ title: 'Receipt generated', description: 'Receipt RCP' + Math.floor(Math.random() * 999999) + ' created.', variant: 'success' })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" asChild>
          <Link to="/admin/students"><ArrowLeft className="h-4 w-4" /></Link>
        </Button>
        <Breadcrumb items={[{ label: 'Students', href: '/admin/students' }, { label: student.name }, { label: 'Update Fee' }]} />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Fee Update</h1>
          <p className="text-muted-foreground">{student.name} · {student.sdmId}</p>
        </div>
        <Button onClick={generateReceipt}><Receipt className="h-4 w-4 mr-2" /> Generate Receipt</Button>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          {/* Card 1: Main Fee & Status */}
          <Card>
            <CardHeader><CardTitle className="text-base">Fee Details & Conversion Rate</CardTitle></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Exchange Rate (1 USD to INR)</Label>
                <Input type="number" step="0.01" {...register('exchangeRate')} placeholder="85.50" />
              </div>
              <div className="space-y-2">
                <Label>Payment Status</Label>
                <Select value={watch('paymentStatus')} onValueChange={(v) => setValue('paymentStatus', v as any)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="paid">Paid</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="partial">Partial</SelectItem>
                    <SelectItem value="overdue">Overdue</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Academic Fee ($)</Label>
                <Input type="number" {...register('academicFee')} />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Remarks</Label>
                <Textarea {...register('remarks')} placeholder="Add remarks..." />
              </div>
            </CardContent>
          </Card>

          {/* Card 2: Hostel & Mess Fee Section */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base text-emerald-600 dark:text-emerald-400">Hostel & Mess Fee Section</CardTitle>
              <CardDescription>Configure hostel accommodation and mess dining charges</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Hostel Fee ($)</Label>
                <Input type="number" {...register('hostelFee')} />
              </div>
              <div className="space-y-2">
                <Label>Mess Fee ($)</Label>
                <Input type="number" {...register('messCharges')} />
              </div>
            </CardContent>
          </Card>

          {/* Card 3: Installment Details Form */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base text-violet-600 dark:text-violet-400">Installment Details</CardTitle>
              <CardDescription>Add or update student's 1st to 7th installment ledger</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Installment Count</Label>
                  <Select value={String(selectedInstNo)} onValueChange={(v) => setSelectedInstNo(Number(v))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {[1, 2, 3, 4, 5, 6, 7].map((num) => {
                        const isSaved = (student?.paymentHistory || []).some(
                          (p: any) => p.installmentNo === num || p.installmentNumber === num
                        )
                        return (
                          <SelectItem key={num} value={String(num)} disabled={isSaved}>
                            Installment {num} {isSaved ? '(Already Recorded)' : ''}
                          </SelectItem>
                        )
                      })}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Date of Payment</Label>
                  <Input type="date" value={instDate} onChange={(e) => setInstDate(e.target.value)} />
                </div>

                <div className="space-y-2">
                  <Label>Exchange Rate (₹ per $)</Label>
                  <Input type="number" step="0.01" value={instRate} onChange={(e) => setInstRate(Number(e.target.value) || 1)} />
                </div>

                <div className="space-y-2">
                  <Label>Paid Amount</Label>
                  <div className="flex gap-2">
                    <Input type="number" value={instAmount} onChange={(e) => setInstAmount(Number(e.target.value) || 0)} className="flex-1" />
                    <Select value={instCurrency} onValueChange={(v: any) => setInstCurrency(v)}>
                      <SelectTrigger className="w-24"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="USD">USD ($)</SelectItem>
                        <SelectItem value="INR">INR (₹)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Payment Mode</Label>
                  <Select value={instMode} onValueChange={(v) => setInstMode(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Online">Online</SelectItem>
                      <SelectItem value="Cash">Cash</SelectItem>
                      <SelectItem value="Cheque">Cheque</SelectItem>
                      <SelectItem value="UPI">UPI</SelectItem>
                      <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                      <SelectItem value="Quick">Quick</SelectItem>
                      <SelectItem value="Bank">Bank</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Retain By / Office</Label>
                  <Input type="text" value={instRetainBy} onChange={(e) => setInstRetainBy(e.target.value)} placeholder="e.g. Directly Paid for Remittance" />
                </div>

                <div className="space-y-2 sm:col-span-2">
                  <Label>Status of Payment</Label>
                  <Select value={instStatus} onValueChange={(v: any) => setInstStatus(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="success">Success</SelectItem>
                      <SelectItem value="pending">Pending</SelectItem>
                      <SelectItem value="failed">Failed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2 sm:col-span-2">
                  <Label>Proof of Payment (Image Receipt - JPG, JPEG, PNG, WEBP)</Label>
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-3 border rounded-md bg-muted/20">
                    <Input
                      type="file"
                      accept="image/jpeg,image/jpg,image/png,image/webp"
                      onChange={handleFileChange}
                      className="cursor-pointer max-w-xs"
                    />
                    {instReceiptUrl && (
                      <div className="flex items-center gap-2">
                        <div className="relative h-16 w-16 border rounded overflow-hidden bg-background">
                          <img src={instReceiptUrl} alt="Receipt preview" className="h-full w-full object-cover" />
                          <button
                            type="button"
                            onClick={() => setInstReceiptUrl('')}
                            className="absolute top-0 right-0 bg-red-600 text-white rounded-full p-0.5 text-[8px] leading-none hover:bg-red-700"
                          >
                            ×
                          </button>
                        </div>
                        <span className="text-xs text-muted-foreground">Receipt attached</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex gap-2 justify-end">
                <Button type="button" variant="outline" onClick={handleClearInstallment}>Clear Installment</Button>
                <Button type="button" variant="secondary" onClick={handleUpdateInstallment}>Save Installment to Preview</Button>
              </div>

              {/* Preview Table inside form card */}
              <div className="border rounded-md overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40">
                      <TableHead>Installment</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-right">Exchange Rate</TableHead>
                      <TableHead className="text-right">Amount ($ / ₹)</TableHead>
                      <TableHead>Mode / Retain By</TableHead>
                      <TableHead className="text-center">Receipt</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {history.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center text-xs text-muted-foreground py-4">No installments recorded yet.</TableCell>
                      </TableRow>
                    ) : (
                      history.map((h, i) => {
                        const rateVal = h.rate || h.exchangeRate || DEFAULT_EXCHANGE_RATE
                        const usd = h.amountUsd ?? h.amount
                        const inr = h.inrAmount ?? (h.rate && h.rate > 1 ? h.amount : Math.round(usd * rateVal))
                        return (
                          <TableRow key={h.id || i} className="text-xs">
                            <TableCell className="font-semibold text-primary">Installment {h.installmentNo || h.installmentNumber}</TableCell>
                            <TableCell>{h.date || '—'}</TableCell>
                            <TableCell className="text-right font-mono">1 USD = ₹{rateVal.toFixed(2)}</TableCell>
                            <TableCell className="text-right font-semibold">
                              <div>{formatUSD(usd)}</div>
                              <div className="text-[10px] text-muted-foreground">{formatINR(inr)}</div>
                            </TableCell>
                            <TableCell>
                              <div className="font-medium">{h.mode}</div>
                              <div className="text-[10px] text-muted-foreground truncate max-w-[120px]">{h.retainBy || '—'}</div>
                            </TableCell>
                            <TableCell className="text-center">
                              {h.receiptUrl ? (
                                <a
                                  href={h.receiptUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center justify-center h-8 w-8 rounded-md border bg-muted/40 hover:bg-muted text-primary text-sm font-semibold"
                                  title="View Proof of Payment"
                                >
                                  🖼️
                                </a>
                              ) : (
                                <span className="text-muted-foreground text-[10px]">No proof</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge variant={h.status === 'failed' ? 'destructive' : h.status === 'pending' ? 'secondary' : 'success'} className="text-[10px] px-1 py-0">
                                {h.status || 'success'}
                              </Badge>
                            </TableCell>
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

        {/* Right Sidebar Card: Summary */}
        <Card className="h-fit">
          <CardHeader><CardTitle className="text-base">Summary (USD & INR)</CardTitle></CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex justify-between items-start border-b pb-2">
              <span className="text-muted-foreground">Exchange Rate</span>
              <span className="font-mono font-bold text-xs">1 USD = ₹{rate.toFixed(2)}</span>
            </div>
            <div className="flex justify-between items-start border-b pb-2">
              <span className="text-muted-foreground">Calculated Total</span>
              <div className="text-right font-bold">
                <div>{formatUSD(totalUsd)}</div>
                <div className="text-xs text-muted-foreground font-normal">{formatINR(totalInr)}</div>
              </div>
            </div>
            <div className="flex justify-between items-start border-b pb-2">
              <span className="text-muted-foreground">Paid Amount</span>
              <div className="text-right font-bold text-emerald-600">
                <div>{formatUSD(paidFee)}</div>
                <div className="text-xs text-emerald-600/70 font-normal">{formatINR(paidFee * rate)}</div>
              </div>
            </div>
            <div className="flex justify-between items-start border-b pb-2">
              <span className="text-muted-foreground">{pendingFee < 0 ? 'Excess Amount' : 'Pending Fee'}</span>
              <div className={['text-right font-bold', pendingFee < 0 ? 'text-blue-600 dark:text-blue-400' : 'text-amber-600'].join(' ')}>
                <div>{pendingFee < 0 ? `-${formatUSD(Math.abs(pendingFee))}` : formatUSD(pendingFee)}</div>
                <div className="text-xs opacity-70 font-normal">
                  {pendingFee < 0 ? `-${formatINR(Math.abs(pendingFee) * rate)}` : formatINR(pendingFee * rate)}
                </div>
              </div>
            </div>
            <Button type="submit" className="w-full">Update Fee Details</Button>
          </CardContent>
        </Card>
      </form>
    </div>
  )
}
