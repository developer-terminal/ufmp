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
import { formatUSD, formatINR, DEFAULT_EXCHANGE_RATE, formatStudentAmount } from '@/utils/format'
import {
  calculateFees,
  currencySymbol,
  normalizeCurrency,
  normalizeReceived,
  SUPPORTED_CURRENCIES,
  type SupportedCurrency,
} from '@/utils/feeCalc'
import { useApp } from '@/context/AppContext'
import { useStudents } from '@/context/StudentContext'
import { EmptyState } from '@/components/common/EmptyState'
import { apiRequest } from '@/utils/api'
import { resolveStudentApiKey } from '@/utils/studentId'
import type { Student } from '@/types'
import { useState, useEffect, useMemo } from 'react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'

export default function AdminFeeUpdate() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { addToast, logActivity, currentUser } = useApp()
  const { getStudentById, refreshStudents, loadError } = useStudents()
  const contextStudent = getStudentById(id ?? '')
  const [liveStudent, setLiveStudent] = useState<Student | null>(null)
  const [fetchingStudent, setFetchingStudent] = useState(true)
  const student = liveStudent || contextStudent

  useEffect(() => {
    const token = localStorage.getItem('feeflow-token')
    if (!token || !id) {
      setFetchingStudent(false)
      return
    }

    const apiKey = contextStudent
      ? resolveStudentApiKey(contextStudent, id)
      : id.replace(/^rus-sdm-/i, '')

    setFetchingStudent(true)
    apiRequest<Student>(`/api/students/${encodeURIComponent(apiKey)}`)
      .then((data) => {
        setLiveStudent(data)
        setHistory(data.paymentHistory || [])
      })
      .catch((err: Error) => {
        console.error('[fee-update] failed to load student from API:', err.message)
      })
      .finally(() => setFetchingStudent(false))
  }, [id, contextStudent?.sdmId, contextStudent?.id])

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
  /** String inputs so typing replaces "0" instead of fighting Number(...) || 0 */
  const [instRateStr, setInstRateStr] = useState<string>(String(DEFAULT_EXCHANGE_RATE))
  const [instAmountStr, setInstAmountStr] = useState<string>('')
  const [instCurrency, setInstCurrency] = useState<'USD' | 'INR'>('USD')
  const [instMode, setInstMode] = useState<string>('Online')
  const [instRetainBy, setInstRetainBy] = useState<string>('')
  const [instStatus, setInstStatus] = useState<'success' | 'pending' | 'failed'>('success')
  const [instReceiptUrl, setInstReceiptUrl] = useState<string>('')
  const [pendingStr, setPendingStr] = useState<string>('')
  const [pendingEditing, setPendingEditing] = useState(false)

  const { register, handleSubmit, setValue, watch, reset } = useForm<{
    totalFee: number
    paidFee: number
    currency: SupportedCurrency
    exchangeRate: number
    paymentStatus: 'paid' | 'pending' | 'partial' | 'overdue'
    remarks: string
  }>({
    defaultValues: {
      totalFee: 0,
      paidFee: 0,
      currency: 'USD',
      exchangeRate: DEFAULT_EXCHANGE_RATE,
      paymentStatus: 'pending',
      remarks: '',
    },
  })

  const watchedCurrency = watch('currency')

  // Load selected installment — keep amount currency aligned with student fee currency
  useEffect(() => {
    if (!student) return
    const studentCur = normalizeCurrency(watchedCurrency || student.currency)
    const inst = history.find((p) => (p.installmentNo === selectedInstNo || p.installmentNumber === selectedInstNo))
    if (inst) {
      setInstDate(inst.date ? inst.date.substring(0, 10) : '')
      const rateVal = inst.rate || inst.exchangeRate || DEFAULT_EXCHANGE_RATE
      setInstRateStr(String(rateVal))

      if (studentCur === 'INR') {
        const amt = Number(inst.inrAmount || inst.amount || 0)
        setInstAmountStr(amt ? String(amt) : '')
        setInstCurrency('INR')
      } else {
        const amt = Number(inst.amountUsd || inst.amount || 0)
        setInstAmountStr(amt ? String(amt) : '')
        setInstCurrency('USD')
      }
      setInstMode(inst.mode || 'Online')
      setInstRetainBy(inst.retainBy || '')
      setInstStatus(inst.status || 'success')
      setInstReceiptUrl(inst.receiptUrl || '')
    } else {
      setInstDate('')
      setInstRateStr(String(DEFAULT_EXCHANGE_RATE))
      setInstAmountStr('')
      setInstCurrency(studentCur === 'INR' ? 'INR' : 'USD')
      setInstMode('Online')
      setInstRetainBy('')
      setInstStatus('success')
      setInstReceiptUrl('')
    }
  }, [selectedInstNo, history, student, watchedCurrency])

  useEffect(() => {
    if (!student) return
    reset({
      totalFee: student.totalFee || 0,
      paidFee: normalizeReceived(student.paidFee),
      currency: normalizeCurrency(student.currency),
      exchangeRate: DEFAULT_EXCHANGE_RATE,
      paymentStatus: student.paymentStatus || 'pending',
      remarks: student.remark || '',
    })
    setPendingEditing(false)
  }, [student, reset])

  const fixedFee = Number(watch('totalFee')) || 0
  const receivedFee = normalizeReceived(watch('paidFee'))
  const fees = useMemo(() => calculateFees(fixedFee, receivedFee), [fixedFee, receivedFee])
  const studentCurrency = normalizeCurrency(watch('currency') || student?.currency)
  const curSym = currencySymbol(studentCurrency)

  const installmentPaid = useMemo(() => {
    const cur = normalizeCurrency(watch('currency') || student?.currency)
    return history
      .filter((p) => p.status === 'success' || !p.status)
      .reduce((sum, p) => {
        if (cur === 'INR') return sum + (Number(p.inrAmount || p.amount) || 0)
        return sum + (Number(p.amountUsd || p.amount) || 0)
      }, 0)
  }, [history, watch('currency'), student?.currency])

  // When installment ledger has entries, Received auto-syncs from their sum
  useEffect(() => {
    if (history.length === 0) return
    setValue('paidFee', normalizeReceived(installmentPaid), { shouldDirty: true })
    setPendingEditing(false)
  }, [history, installmentPaid, setValue])

  // Keep Pending field in sync unless user is actively typing in it
  useEffect(() => {
    if (pendingEditing) return
    setPendingStr(String(fees.pending))
  }, [fees.pending, pendingEditing])

  const pendingFee = fees.pending

  const parseInstAmount = () => {
    const n = Number(instAmountStr)
    return Number.isFinite(n) ? n : 0
  }
  const parseInstRate = () => {
    const n = Number(instRateStr)
    return Number.isFinite(n) && n > 0 ? n : DEFAULT_EXCHANGE_RATE
  }

  if (fetchingStudent) {
    return <EmptyState title="Loading student..." actionLabel="Back to Students" onAction={() => navigate('/admin/students')} />
  }

  if (!student) {
    return (
      <EmptyState
        title="Student not found"
        description={loadError || 'This student may not exist in MongoDB. Try refreshing the student list.'}
        actionLabel="Back to Students"
        onAction={() => navigate('/admin/students')}
      />
    )
  }

  const handleUpdateInstallment = () => {
    const rateVal = parseInstRate()
    const inputAmt = parseInstAmount()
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
      description: `Installment ${selectedInstNo} saved to preview. You can still edit Fixed / Received / Pending manually above.`,
      variant: 'success',
    })
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (file.size > 10 * 1024 * 1024) {
      addToast({ title: 'File too large', description: 'Please upload a file smaller than 10MB.', variant: 'error' })
      return
    }

    const token = localStorage.getItem('feeflow-token')
    if (!token) {
      addToast({ title: 'Not authenticated', description: 'Please log in again.', variant: 'error' })
      return
    }

    const formData = new FormData()
    formData.append('receipt', file)

    try {
      const res = await fetch('/api/uploads/receipt', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Upload failed')
      setInstReceiptUrl(data.url)
      addToast({ title: 'Proof uploaded', description: 'Payment receipt saved to server.', variant: 'success' })
    } catch (err: any) {
      addToast({ title: 'Upload failed', description: err.message || 'Could not upload receipt.', variant: 'error' })
    }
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

  const onSubmit = async (data: any) => {
    let finalHistory = [...history]

    const inputAmt = parseInstAmount()
    if (inputAmt > 0) {
      const rateVal = parseInstRate()
      let amountUsd = 0
      let inrAmount = 0

      if (instCurrency === 'INR') {
        inrAmount = inputAmt
        amountUsd = rateVal > 0 ? Math.round((inrAmount / rateVal) * 100) / 100 : 0
      } else {
        amountUsd = inputAmt
        inrAmount = Math.round(amountUsd * rateVal)
      }

      const activeInst = {
        id: `inst-${selectedInstNo}-${Date.now()}`,
        installmentNo: selectedInstNo,
        installmentNumber: selectedInstNo,
        date: instDate || new Date().toISOString().split('T')[0],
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

      const filtered = finalHistory.filter((p) => p.installmentNo !== selectedInstNo && p.installmentNumber !== selectedInstNo)
      finalHistory = [...filtered, activeInst].sort((a, b) => (a.installmentNo || 0) - (b.installmentNo || 0))
    }

    const calcTotalFee = Number(data.totalFee) || 0
    // Installment ledger drives Received when present
    const fromInstallments = finalHistory
      .filter((p) => p.status === 'success' || !p.status)
      .reduce((sum, p) => {
        const cur = normalizeCurrency(data.currency || student.currency)
        if (cur === 'INR') return sum + (Number(p.inrAmount || p.amount) || 0)
        return sum + (Number(p.amountUsd || p.amount) || 0)
      }, 0)
    const calcPaidFee = finalHistory.length > 0
      ? normalizeReceived(fromInstallments)
      : normalizeReceived(data.paidFee)
    const feeMath = calculateFees(calcTotalFee, calcPaidFee)
    const calcPendingFee = feeMath.pending

    let derivedStatus = data.paymentStatus
    if (calcPendingFee <= 0 && calcTotalFee > 0) {
      derivedStatus = 'paid'
    } else if (calcPaidFee > 0 && calcPendingFee > 0) {
      derivedStatus = 'partial'
    } else if (calcPaidFee <= 0 && calcPendingFee > 0) {
      derivedStatus = 'pending'
    }

    const apiStudentKey = resolveStudentApiKey(student, id)
    const feePayload = {
      sdmId: student.sdmId,
      totalFee: feeMath.fixed,
      paidFee: feeMath.received,
      currency: normalizeCurrency(data.currency || student.currency),
      academicFee: student.academicFee ?? feeMath.fixed,
      hostelFee: student.hostelFee || 0,
      messCharges: student.messCharges || 0,
      paymentStatus: derivedStatus,
      remark: data.remarks,
      exchangeRate: parseInstRate(),
      paymentHistory: finalHistory,
      installments: finalHistory,
      adminName: currentUser?.name,
      adminEmail: currentUser?.email,
    }

    const token = localStorage.getItem('feeflow-token')
    if (!token) {
      addToast({
        title: 'Not authenticated',
        description: 'Please log in again before updating fees.',
        variant: 'error',
      })
      return
    }

    try {
      await apiRequest(`/api/students/${encodeURIComponent(apiStudentKey)}/fees`, {
        method: 'PATCH',
        body: JSON.stringify(feePayload),
      })
      await refreshStudents()
      await logActivity('UPDATE_FEE', `Updated fee structure & installments for ${student.name} (${student.sdmId})`)
      addToast({
        title: 'Fee updated',
        description: `Fee details for ${student.name} have been saved to MongoDB.`,
        variant: 'success',
      })
      navigate('/admin/students')
    } catch (err: any) {
      console.error('[fee-update] API update failed:', err.message)
      addToast({
        title: 'Fee update failed',
        description: err.message || 'Could not save fee update. No changes were applied.',
        variant: 'error',
      })
    }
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
          {liveStudent && (
            <p className="text-xs text-emerald-600 mt-1">Loaded from MongoDB</p>
          )}
          {!liveStudent && contextStudent && (
            <p className="text-xs text-amber-600 mt-1">Using cached data — save will resolve by SDM ID ({student.sdmId})</p>
          )}
        </div>
        <Button onClick={generateReceipt}><Receipt className="h-4 w-4 mr-2" /> Generate Receipt</Button>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          {/* Card 1: Fixed / Received / Pending */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Fee Details (Fixed / Received / Pending)</CardTitle>
              <CardDescription>
                Pending is always Fixed − Received. Overpayment yields a negative Pending (credit).
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Currency</Label>
                <Select
                  value={studentCurrency}
                  onValueChange={(v) => {
                    const c = normalizeCurrency(v)
                    setValue('currency', c)
                    setInstCurrency(c === 'INR' ? 'INR' : 'USD')
                  }}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <SelectItem key={c} value={c}>{c}{c === 'RUB' ? ' (Rubles)' : ''}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">Changing currency is a data correction — amounts are not converted.</p>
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
              <div className="space-y-2">
                <Label>Fixed ({curSym})</Label>
                <Input
                  type="number"
                  step="1"
                  {...register('totalFee', {
                    valueAsNumber: true,
                    onChange: () => setPendingEditing(false),
                  })}
                />
              </div>
              <div className="space-y-2">
                <Label>Received ({curSym})</Label>
                <Input
                  type="number"
                  step="1"
                  min={0}
                  readOnly={history.length > 0}
                  className={history.length > 0 ? 'bg-muted' : undefined}
                  {...register('paidFee', {
                    valueAsNumber: true,
                    onChange: (e) => {
                      if (history.length > 0) return
                      const v = normalizeReceived(e.target.value)
                      setValue('paidFee', v)
                      setPendingEditing(false)
                    },
                  })}
                />
                <p className="text-[11px] text-muted-foreground">
                  {history.length > 0
                    ? 'Auto-calculated from successful installments below (Pending updates with it).'
                    : 'Edit freely, or add installments to auto-sync Received.'}
                </p>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Pending ({curSym})</Label>
                <Input
                  type="number"
                  step="1"
                  readOnly={history.length > 0}
                  value={pendingStr}
                  onChange={(e) => {
                    if (history.length > 0) return
                    const raw = e.target.value
                    setPendingEditing(true)
                    setPendingStr(raw)
                    if (raw === '' || raw === '-') return
                    const pendingVal = Number(raw)
                    if (!Number.isFinite(pendingVal)) return
                    setValue('paidFee', normalizeReceived(fixedFee - pendingVal), { shouldDirty: true })
                  }}
                  onBlur={() => {
                    setPendingEditing(false)
                    setPendingStr(String(calculateFees(fixedFee, normalizeReceived(watch('paidFee'))).pending))
                  }}
                  className={`font-semibold ${history.length > 0 ? 'bg-muted' : ''}`}
                />
                <p className="text-[11px] text-muted-foreground">
                  {history.length > 0
                    ? 'Pending = Fixed − Received (from installments).'
                    : 'Changing Pending updates Received (Received = Fixed − Pending).'}
                </p>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Remarks</Label>
                <Textarea {...register('remarks')} placeholder="Add remarks..." />
              </div>
            </CardContent>
          </Card>

          {/* Installment Details Form */}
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
                          <SelectItem key={num} value={String(num)}>
                            Installment {num} {isSaved ? '(Recorded)' : ''}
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
                  <Input
                    type="text"
                    inputMode="decimal"
                    placeholder={String(DEFAULT_EXCHANGE_RATE)}
                    value={instRateStr}
                    onChange={(e) => {
                      const v = e.target.value
                      if (v === '' || /^\d*\.?\d*$/.test(v)) setInstRateStr(v)
                    }}
                    onFocus={(e) => {
                      if (e.target.value === '0' || e.target.value === '0.0') {
                        setInstRateStr('')
                        e.target.select()
                      } else {
                        e.target.select()
                      }
                    }}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Paid Amount ({studentCurrency === 'INR' ? '₹' : studentCurrency === 'RUB' ? '₽' : '$'})</Label>
                  <div className="flex gap-2">
                    <Input
                      type="text"
                      inputMode="decimal"
                      placeholder="Enter amount"
                      value={instAmountStr}
                      onChange={(e) => {
                        const v = e.target.value
                        if (v === '' || /^\d*\.?\d*$/.test(v)) setInstAmountStr(v)
                      }}
                      onFocus={(e) => {
                        if (e.target.value === '0') setInstAmountStr('')
                        e.target.select()
                      }}
                      className="flex-1"
                    />
                    <Select
                      value={instCurrency}
                      onValueChange={(v: 'USD' | 'INR') => setInstCurrency(v)}
                    >
                      <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="USD">USD ($)</SelectItem>
                        <SelectItem value="INR">INR (₹)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Type to replace the value. Student currency is <strong>{studentCurrency}</strong>.
                  </p>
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
                      <TableHead className="text-right">Amount ({studentCurrency})</TableHead>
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
                        const usd = Number(h.amountUsd ?? (studentCurrency !== 'INR' ? h.amount : 0) ?? 0)
                        const inr = Number(h.inrAmount ?? (studentCurrency === 'INR' ? h.amount : Math.round(usd * rateVal)) ?? 0)
                        const primary = studentCurrency === 'INR' ? inr : usd
                        return (
                          <TableRow key={h.id || i} className="text-xs">
                            <TableCell className="font-semibold text-primary">Installment {h.installmentNo || h.installmentNumber}</TableCell>
                            <TableCell>{h.date || '—'}</TableCell>
                            <TableCell className="text-right font-mono">1 USD = ₹{rateVal.toFixed(2)}</TableCell>
                            <TableCell className="text-right font-semibold">
                              <div>{formatStudentAmount(primary, studentCurrency)}</div>
                              {studentCurrency !== 'INR' && (
                                <div className="text-[10px] text-muted-foreground">{formatINR(inr)}</div>
                              )}
                              {studentCurrency === 'INR' && usd > 0 && (
                                <div className="text-[10px] text-muted-foreground">{formatUSD(usd)}</div>
                              )}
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
          <CardHeader><CardTitle className="text-base">Summary ({studentCurrency})</CardTitle></CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex justify-between items-start border-b pb-2">
              <span className="text-muted-foreground">Currency</span>
              <span className="font-mono font-bold text-xs">{studentCurrency}</span>
            </div>
            <div className="flex justify-between items-start border-b pb-2">
              <span className="text-muted-foreground">Fixed</span>
              <div className="text-right font-bold">{formatStudentAmount(fees.fixed, studentCurrency)}</div>
            </div>
            <div className="flex justify-between items-start border-b pb-2">
              <span className="text-muted-foreground">Received</span>
              <div className="text-right font-bold text-emerald-600">{formatStudentAmount(fees.received, studentCurrency)}</div>
            </div>
            <div className="flex justify-between items-start border-b pb-2">
              <span className="text-muted-foreground">{pendingFee < 0 ? 'Credit (overpaid)' : 'Pending'}</span>
              <div className={['text-right font-bold', pendingFee < 0 ? 'text-blue-600 dark:text-blue-400' : 'text-amber-600'].join(' ')}>
                {formatStudentAmount(pendingFee, studentCurrency)}
              </div>
            </div>
            {history.length > 0 && (
              <p className="text-[11px] text-muted-foreground">
                Received synced from {history.length} installment(s): {formatStudentAmount(installmentPaid, studentCurrency)}
              </p>
            )}
            <Button type="submit" className="w-full">Update Fee Details</Button>
          </CardContent>
        </Card>
      </form>
    </div>
  )
}
