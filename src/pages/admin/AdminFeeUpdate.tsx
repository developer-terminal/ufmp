import { useForm } from 'react-hook-form'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { Receipt, ArrowLeft, Lock } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { formatUSD, formatINR, DEFAULT_EXCHANGE_RATE, formatStudentAmount, displayText, getStudentYearLabel } from '@/utils/format'
import {
  calculateFees,
  currencySymbol,
  normalizeCurrency,
  normalizeReceived,
  SUPPORTED_CURRENCIES,
  type SupportedCurrency,
} from '@/utils/feeCalc'
import {
  TSMU_EXCHANGE,
  formatRub,
  inrToTsmuRub,
  isTsmuUniversityRef,
} from '@/utils/currencyConversion'
import { useApp } from '@/context/AppContext'
import { useStudents } from '@/context/StudentContext'
import { EmptyState } from '@/components/common/EmptyState'
import { apiRequest } from '@/utils/api'
import { getFeeTotalsEditState, mapEditRequest, notifyEditRequestsChanged } from '@/utils/editRequests'
import { resolveStudentApiKey } from '@/utils/studentId'
import { FEE_COLOR } from '@/utils/feeColors'
import { SecureFileLink } from '@/components/common/SecureFileLink'
import { PAYMENT_MODES } from '@/constants'
import {
  DEFAULT_MESS_USD,
  DEFAULT_OTAC_USD,
  addOnDue,
  appliedToLabel,
  retainByLabel,
  composeTotalDue,
  normalizeAppliedTo,
  type FeeAppliedTo,
} from '@/utils/feeAddOns'
import { useUniversities } from '@/context/UniversityContext'
import type { Student } from '@/types'

const REMITTANCE_MODES = new Set(['Quick', 'Meduhub', 'Other'])
const UNIVERSITY_DIRECT_MODES = new Set(['Direct-U', 'Direct-I', 'Direct-E'])

function retainByForMode(mode: string): string {
  if (UNIVERSITY_DIRECT_MODES.has(mode)) return 'Directly Received in University'
  return 'Directly Received for Remittance'
}
import { useState, useEffect, useMemo, useRef } from 'react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'

export default function AdminFeeUpdate() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { addToast, logActivity, currentUser, role } = useApp()
  const { getStudentById, refreshStudents, loadError } = useStudents()
  const { universities } = useUniversities()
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
  const [instCurrency, setInstCurrency] = useState<'USD' | 'INR' | 'RUB'>('USD')
  const [instMode, setInstMode] = useState<string>('Quick')
  const [instRetainBy, setInstRetainBy] = useState<string>(retainByForMode('Quick'))
  const [instOtherDetail, setInstOtherDetail] = useState<string>('')
  const [instOtherReference, setInstOtherReference] = useState<string>('')
  const [instUniversityName, setInstUniversityName] = useState<string>('')
  const [instStatus, setInstStatus] = useState<'success' | 'pending' | 'failed'>('success')
  const [instReceiptUrl, setInstReceiptUrl] = useState<string>('')
  const [instRemark, setInstRemark] = useState<string>('')
  const [pendingStr, setPendingStr] = useState<string>('')
  const [pendingEditing, setPendingEditing] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const submitLock = useRef(false)
  const [messOptedIn, setMessOptedIn] = useState(false)
  const [otacOptedIn, setOtacOptedIn] = useState(false)
  const [messDueStr, setMessDueStr] = useState(String(DEFAULT_MESS_USD))
  const [otacDueStr, setOtacDueStr] = useState(String(DEFAULT_OTAC_USD))
  const [instAppliedTo, setInstAppliedTo] = useState<FeeAppliedTo>('tuition')
  const [totalsRequestId, setTotalsRequestId] = useState<string | null>(null)
  const [totalsRequestState, setTotalsRequestState] = useState<'locked' | 'pending' | 'approved'>('locked')
  const [requestDialogOpen, setRequestDialogOpen] = useState(false)
  const [requestReason, setRequestReason] = useState('')
  const [requestingTotals, setRequestingTotals] = useState(false)

  // Allow admin and super-admin to edit fix fee (Total Due) and fee totals directly without approval
  const canEditTotals = role === 'super-admin' || role === 'admin' || totalsRequestState === 'approved'

  const { register, handleSubmit, setValue, watch, reset, formState: { dirtyFields } } = useForm<{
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

  const isTsmuStudent = Boolean(
    student && (
      isTsmuUniversityRef(student.universityCode)
      || isTsmuUniversityRef(student.university)
      || isTsmuUniversityRef((student as { universityId?: string }).universityId)
    ),
  )
  const defaultRate = isTsmuStudent ? TSMU_EXCHANGE.INR_TO_RUB : DEFAULT_EXCHANGE_RATE

  const watchedCurrency = watch('currency')

  // Load selected installment — keep amount currency aligned with student fee currency
  useEffect(() => {
    if (!student) return
    const studentCur = normalizeCurrency(watchedCurrency || student.currency)
    const inst = history.find((p) => (p.installmentNo === selectedInstNo || p.installmentNumber === selectedInstNo))
    if (inst) {
      setInstDate(inst.date ? inst.date.substring(0, 10) : '')
      const rateVal = inst.rate || inst.exchangeRate || defaultRate
      setInstRateStr(String(rateVal))

      if (studentCur === 'INR') {
        const amt = Number(inst.inrAmount || inst.amount || 0)
        setInstAmountStr(amt ? String(amt) : '')
        setInstCurrency('INR')
      } else if (isTsmuStudent || studentCur === 'RUB') {
        const amt = Number(inst.amountUsd || inst.amount || 0)
        setInstAmountStr(amt ? String(amt) : '')
        setInstCurrency('RUB')
      } else {
        const amt = Number(inst.amountUsd || inst.amount || 0)
        setInstAmountStr(amt ? String(amt) : '')
        setInstCurrency('USD')
      }
      setInstMode(inst.mode || 'Quick')
      const mode = inst.mode || 'Quick'
      setInstRetainBy(retainByLabel(inst.retainBy) || retainByForMode(mode))
      setInstOtherDetail(inst.otherDetail || '')
      setInstOtherReference(inst.otherReference || '')
      setInstUniversityName(inst.universityName || '')
      setInstStatus(inst.status || 'success')
      setInstReceiptUrl(inst.receiptUrl || '')
      setInstRemark(inst.remark || inst.notes || inst.description || '')
      setInstAppliedTo(normalizeAppliedTo(inst.appliedTo))
    } else {
      setInstDate('')
      setInstRateStr(String(defaultRate))
      setInstAmountStr('')
      setInstCurrency(
        studentCur === 'INR' ? 'INR'
          : (isTsmuStudent || studentCur === 'RUB') ? 'RUB'
            : 'USD',
      )
      setInstMode('Quick')
      setInstRetainBy(retainByForMode('Quick'))
      setInstOtherDetail('')
      setInstOtherReference('')
      setInstUniversityName(student?.university || '')
      setInstStatus('success')
      setInstReceiptUrl('')
      setInstRemark('')
      setInstAppliedTo('tuition')
    }
  }, [selectedInstNo, history, student, watchedCurrency, isTsmuStudent, defaultRate])

  useEffect(() => {
    if (!student) return
    const preferredCurrency = isTsmuStudent
      ? 'RUB'
      : normalizeCurrency(student.currency)
    reset({
      totalFee: student.totalFee || 0,
      paidFee: normalizeReceived(student.paidFee),
      currency: preferredCurrency,
      exchangeRate: isTsmuStudent ? TSMU_EXCHANGE.INR_TO_RUB : DEFAULT_EXCHANGE_RATE,
      paymentStatus: student.paymentStatus || 'pending',
      remarks: student.remark || '',
    })
    setPendingEditing(false)
    setMessOptedIn(Boolean(student.messOptedIn || (student.messCharges || 0) > 0))
    setOtacOptedIn(Boolean(student.otacOptedIn || (student.otac || 0) > 0))
    setMessDueStr(String(student.messCharges || DEFAULT_MESS_USD))
    setOtacDueStr(String(student.otac || DEFAULT_OTAC_USD))
  }, [student, reset, isTsmuStudent])

  useEffect(() => {
    if (!student || role === 'super-admin') {
      if (role === 'super-admin') setTotalsRequestState('approved')
      return
    }
    apiRequest<Record<string, unknown>[]>('/api/edit-requests?requestType=fee-totals')
      .then((data) => {
        const rows = (Array.isArray(data) ? data : []).map(mapEditRequest)
        const { state, requestId } = getFeeTotalsEditState(rows, student, currentUser?.id, role)
        setTotalsRequestId(requestId)
        setTotalsRequestState(state)
      })
      .catch(() => setTotalsRequestState('locked'))
  }, [student?.id, student?.sdmId, role, currentUser?.id])

  useEffect(() => {
    if (!student) return
    // If the user has manually edited totalFee, do not overwrite it
    if (dirtyFields.totalFee) return
    const messDue = addOnDue(messOptedIn, messDueStr)
    const otacDue = addOnDue(otacOptedIn, otacDueStr)
    const tuition = Number(student.academicFee || 0) || Math.max(
      0,
      Number(student.totalFee || 0)
        - Number(student.messCharges || 0)
        - Number(student.otac || 0)
        - Number(student.hostelFee || 0),
    )
    setValue('totalFee', composeTotalDue({
      tuition,
      hostel: student.hostelFee || 0,
      messDue,
      otacDue,
    }))
  }, [student, messOptedIn, messDueStr, otacOptedIn, otacDueStr, dirtyFields.totalFee, setValue])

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
    return Number.isFinite(n) && n > 0 ? n : defaultRate
  }

  /** Resolve installment amounts. TSMU: INR × 1.5 → RUB (stored in amountUsd). */
  const resolveInstallmentAmounts = (inputAmt: number, rateVal: number) => {
    if (isTsmuStudent || studentCurrency === 'RUB') {
      const multiplier = rateVal > 0 && rateVal < 10 ? rateVal : TSMU_EXCHANGE.INR_TO_RUB
      if (instCurrency === 'INR') {
        const inrAmount = inputAmt
        const amountRub = Math.round(inrAmount * multiplier * 100) / 100
        return { amountUsd: amountRub, inrAmount, rate: multiplier, amount: amountRub }
      }
      // Entered as RUB
      const amountRub = inputAmt
      const inrAmount = Math.round(amountRub / multiplier)
      return { amountUsd: amountRub, inrAmount, rate: multiplier, amount: amountRub }
    }
    if (instCurrency === 'INR') {
      const inrAmount = inputAmt
      const amountUsd = rateVal > 0 ? Math.round((inrAmount / rateVal) * 100) / 100 : 0
      return { amountUsd, inrAmount, rate: rateVal, amount: inrAmount }
    }
    const amountUsd = inputAmt
    const inrAmount = Math.round(amountUsd * rateVal)
    return { amountUsd, inrAmount, rate: rateVal, amount: amountUsd }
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

  const showOtherFields = instMode === 'Other'
  const showUniversityField = UNIVERSITY_DIRECT_MODES.has(instMode)

  const handlePaymentModeChange = (mode: string) => {
    setInstMode(mode)
    setInstRetainBy(retainByForMode(mode))
    if (UNIVERSITY_DIRECT_MODES.has(mode) && !instUniversityName && student?.university) {
      setInstUniversityName(student.university)
    }
  }

  const validateModeExtras = () => {
    if (showOtherFields && !instOtherDetail.trim()) {
      addToast({
        title: 'Other details required',
        description: 'Please fill the Other payment details for this mode.',
        variant: 'error',
      })
      return false
    }
    if (showUniversityField && !instUniversityName.trim()) {
      addToast({
        title: 'University name required',
        description: 'Please enter the university name for Direct payment mode.',
        variant: 'error',
      })
      return false
    }
    return true
  }

  const validateInstallmentRemark = () => {
    if (instRemark.trim()) return true
    addToast({
      title: 'Installment remark required',
      description: 'Enter a remark for this installment before saving.',
      variant: 'error',
    })
    return false
  }

  const modeExtraFields = () => ({
    otherDetail: showOtherFields ? instOtherDetail.trim() : '',
    otherReference: showOtherFields ? instOtherReference.trim() : '',
    universityName: showUniversityField ? instUniversityName.trim() : '',
  })

  const handleUpdateInstallment = () => {
    if (!instDate || !parseInstAmount()) {
      addToast({ title: 'Incomplete installment', description: 'Please fill date and amount.', variant: 'error' })
      return
    }
    if (!validateModeExtras()) return
    if (!validateInstallmentRemark()) return

    const rateVal = parseInstRate()
    const inputAmt = parseInstAmount()
    const resolved = resolveInstallmentAmounts(inputAmt, rateVal)
    const amountUsd = resolved.amountUsd
    const inrAmount = resolved.inrAmount

    const newInst = {
      id: `inst-${selectedInstNo}-${Date.now()}`,
      installmentNo: selectedInstNo,
      installmentNumber: selectedInstNo,
      date: instDate,
      rate: resolved.rate,
      exchangeRate: resolved.rate,
      amount: resolved.amount,
      amountUsd,
      inrAmount,
      mode: instMode,
      retainBy: retainByForMode(instMode),
      ...modeExtraFields(),
      status: instStatus,
      receiptUrl: instReceiptUrl,
      remark: instRemark.trim(),
      appliedTo: instAppliedTo,
    }

    setHistory((prev) => {
      const filtered = prev.filter((p) => p.installmentNo !== selectedInstNo && p.installmentNumber !== selectedInstNo)
      return [...filtered, newInst].sort((a, b) => (a.installmentNo || 0) - (b.installmentNo || 0))
    })

    addToast({
      title: 'Installment updated',
      description: `Installment ${selectedInstNo} saved to preview. Received and Pending update from the ledger.`,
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
    if (student?.id) formData.append('studentId', student.id)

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
    if (submitting || submitLock.current) return
    let finalHistory = [...history]

    const inputAmt = parseInstAmount()
    if (inputAmt > 0) {
      if (!validateModeExtras()) return
      if (!validateInstallmentRemark()) return
      const rateVal = parseInstRate()
      const resolved = resolveInstallmentAmounts(inputAmt, rateVal)
      const amountUsd = resolved.amountUsd
      const inrAmount = resolved.inrAmount

      const activeInst = {
        id: `inst-${selectedInstNo}-${Date.now()}`,
        installmentNo: selectedInstNo,
        installmentNumber: selectedInstNo,
        date: instDate || new Date().toISOString().split('T')[0],
        rate: resolved.rate,
        exchangeRate: resolved.rate,
        amount: resolved.amount,
        amountUsd,
        inrAmount,
        mode: instMode,
        retainBy: retainByForMode(instMode),
        ...modeExtraFields(),
        status: instStatus,
        receiptUrl: instReceiptUrl,
        remark: instRemark.trim(),
        appliedTo: instAppliedTo,
      }

      const filtered = finalHistory.filter((p) => p.installmentNo !== selectedInstNo && p.installmentNumber !== selectedInstNo)
      finalHistory = [...filtered, activeInst].sort((a, b) => (a.installmentNo || 0) - (b.installmentNo || 0))
    }

    const messDue = addOnDue(messOptedIn, messDueStr)
    const otacDue = addOnDue(otacOptedIn, otacDueStr)
    const rawTotalFee = Number(data.totalFee) || 0
    const calcTotalFee = canEditTotals
      ? rawTotalFee
      : (messOptedIn || otacOptedIn)
        ? composeTotalDue({
          tuition: Number(student.academicFee || 0) || Math.max(0, rawTotalFee - messDue - otacDue),
          hostel: student.hostelFee || 0,
          messDue,
          otacDue,
        })
        : rawTotalFee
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
    const derivedTuition = Math.max(
      0,
      feeMath.fixed - messDue - otacDue - Number(student.hostelFee || 0),
    )
    const feePayload = {
      sdmId: student.sdmId,
      totalFee: feeMath.fixed,
      paidFee: feeMath.received,
      currency: normalizeCurrency(data.currency || student.currency),
      academicFee: canEditTotals ? derivedTuition : (student.academicFee ?? derivedTuition),
      hostelFee: student.hostelFee || 0,
      messCharges: messDue,
      messOptedIn,
      otac: otacDue,
      otacOptedIn,
      paymentStatus: derivedStatus,
      remark: data.remarks,
      exchangeRate: parseInstRate(),
      paymentHistory: finalHistory,
      installments: finalHistory,
      adminName: currentUser?.name,
      adminEmail: currentUser?.email,
      clientRequestId: crypto.randomUUID(),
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
      submitLock.current = true
      setSubmitting(true)
      await apiRequest(`/api/students/${encodeURIComponent(apiStudentKey)}/fees`, {
        method: 'PATCH',
        body: JSON.stringify(feePayload),
      })
      if (canEditTotals && totalsRequestId && role !== 'super-admin') {
        try {
          await apiRequest(`/api/edit-requests/${totalsRequestId}`, {
            method: 'PATCH',
            body: JSON.stringify({ status: 'used' }),
          })
          notifyEditRequestsChanged()
        } catch {
          // non-blocking — fee already saved
        }
      }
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
    } finally {
      submitLock.current = false
      setSubmitting(false)
    }
  }

  const handleRequestTotalsEdit = async () => {
    if (!student) return
    const reason = requestReason.trim()
    if (reason.length < 8) {
      addToast({
        title: 'Reason required',
        description: 'Explain why Total Due, Received, Pending, Currency, or Payment Status must change.',
        variant: 'error',
      })
      return
    }
    setRequestingTotals(true)
    try {
      await apiRequest('/api/edit-requests', {
        method: 'POST',
        body: JSON.stringify({
          studentId: student.id,
          studentName: student.name,
          sdmId: student.sdmId,
          requestType: 'fee-totals',
          notes: reason,
        }),
      })
      setTotalsRequestState('pending')
      setRequestDialogOpen(false)
      setRequestReason('')
      notifyEditRequestsChanged()
      addToast({
        title: 'Request sent',
        description: 'Super Admin must approve before you can change locked fee totals.',
        variant: 'success',
      })
    } catch (err: any) {
      addToast({ title: 'Request failed', description: err.message || 'Could not raise request.', variant: 'error' })
    } finally {
      setRequestingTotals(false)
    }
  }

  const generateReceipt = () => {
    addToast({
      title: 'Receipt generation unavailable',
      description: 'Receipt generation requires a PDF template to be configured. This feature is not yet set up.',
      variant: 'warning',
    })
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
          <p className="mt-1 text-sm font-medium">
            {displayText(student.university)}
            <span className="mx-2 text-muted-foreground">·</span>
            {getStudentYearLabel(student)}
          </p>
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
          {/* Card 1: Total Due / Received / Pending */}
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <CardTitle className="text-base">Fee Details (Total Due / Received / Pending)</CardTitle>
                <CardDescription>
                  {canEditTotals
                    ? 'Pending is always Total Due − Received. Overpayment yields a negative Pending (credit).'
                    : 'These amounts are the current fee status. Change Mess/Admin or add installments below — Super Admin must approve any edit to Currency, Payment Status, Total Due, Received, or Pending.'}
                </CardDescription>
              </div>
              {!canEditTotals && role !== 'super-admin' && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={totalsRequestState === 'pending' || totalsRequestState === 'approved'}
                  onClick={() => setRequestDialogOpen(true)}
                >
                  <Lock className="h-3.5 w-3.5 mr-1.5" />
                  {totalsRequestState === 'approved'
                    ? 'Change approved'
                    : totalsRequestState === 'pending'
                      ? 'Approval pending'
                      : 'Request change'}
                </Button>
              )}
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              {totalsRequestState === 'approved' && role !== 'super-admin' && !canEditTotals && (
                <p className="sm:col-span-2 text-xs text-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 rounded-md px-3 py-2">
                  Super Admin approved a one-time correction. Locked fields are editable for this save.
                </p>
              )}
              <div className="space-y-2">
                <Label>Currency</Label>
                <Select
                  value={studentCurrency}
                  disabled={!canEditTotals}
                  onValueChange={(v) => {
                    const c = normalizeCurrency(v)
                    setValue('currency', c)
                    if (isTsmuStudent || c === 'RUB') {
                      setInstCurrency('RUB')
                      setInstRateStr(String(TSMU_EXCHANGE.INR_TO_RUB))
                      setValue('exchangeRate', TSMU_EXCHANGE.INR_TO_RUB)
                    } else {
                      setInstCurrency(c === 'INR' ? 'INR' : 'USD')
                      setInstRateStr(String(DEFAULT_EXCHANGE_RATE))
                      setValue('exchangeRate', DEFAULT_EXCHANGE_RATE)
                    }
                  }}
                >
                  <SelectTrigger className={!canEditTotals ? 'bg-muted' : undefined}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(isTsmuStudent ? (['RUB', 'INR'] as SupportedCurrency[]) : SUPPORTED_CURRENCIES).map((c) => (
                      <SelectItem key={c} value={c}>{c}{c === 'RUB' ? ' (Rubles)' : ''}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  {isTsmuStudent
                    ? 'Tver fees are in Rubles. INR entries convert at ×1.5 (₹250 → ₽375).'
                    : canEditTotals
                      ? 'Changing currency is a data correction — amounts are not converted.'
                      : 'Reference only. Request Super Admin approval to change.'}
                </p>
              </div>
              <div className="space-y-2">
                <Label>Payment Status</Label>
                <Select
                  value={watch('paymentStatus')}
                  disabled={!canEditTotals}
                  onValueChange={(v) => setValue('paymentStatus', v as any)}
                >
                  <SelectTrigger className={!canEditTotals ? 'bg-muted' : undefined}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="paid">Received</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="partial">Partial</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className={FEE_COLOR.total}>Total Due ({curSym})</Label>
                <Input
                  type="number"
                  step="1"
                  readOnly={!canEditTotals}
                  className={!canEditTotals ? 'bg-muted' : undefined}
                  {...register('totalFee', {
                    valueAsNumber: true,
                    onChange: () => setPendingEditing(false),
                  })}
                />
              </div>
              <div className="space-y-2">
                <Label className={FEE_COLOR.received}>Received ({curSym})</Label>
                <Input
                  type="number"
                  step="1"
                  min={0}
                  readOnly={!canEditTotals || history.length > 0}
                  className={!canEditTotals || history.length > 0 ? 'bg-muted' : undefined}
                  {...register('paidFee', {
                    valueAsNumber: true,
                    onChange: (e) => {
                      if (!canEditTotals || history.length > 0) return
                      const v = normalizeReceived(e.target.value)
                      setValue('paidFee', v)
                      setPendingEditing(false)
                    },
                  })}
                />
                <p className="text-[11px] text-muted-foreground">
                  {history.length > 0
                    ? 'Auto-calculated from successful installments below (Pending updates with it).'
                    : canEditTotals
                      ? 'Edit freely, or add installments to auto-sync Received.'
                      : 'Reference only. Add installments to update Received, or request approval to type a correction.'}
                </p>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label className={FEE_COLOR.pending}>Pending ({curSym})</Label>
                <Input
                  type="number"
                  step="1"
                  readOnly={!canEditTotals || history.length > 0}
                  value={pendingStr}
                  onChange={(e) => {
                    if (!canEditTotals || history.length > 0) return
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
                  className={`font-semibold ${!canEditTotals || history.length > 0 ? 'bg-muted' : ''}`}
                />
                <p className="text-[11px] text-muted-foreground">
                  {history.length > 0 || !canEditTotals
                    ? 'Pending = Total Due − Received.'
                    : 'Changing Pending updates Received (Received = Total Due − Pending).'}
                </p>
              </div>
              <div className="space-y-3 sm:col-span-2 border rounded-md p-3">
                <p className="text-sm font-medium">Mess and Admin</p>
                <p className="text-[11px] text-muted-foreground">Default $1,500 each. Turn on to include in Total Due. Amounts can be changed.</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={messOptedIn} onChange={(e) => setMessOptedIn(e.target.checked)} />
                    Mess
                  </label>
                  <Input
                    type="number"
                    min={0}
                    disabled={!messOptedIn}
                    value={messDueStr}
                    onChange={(e) => setMessDueStr(e.target.value)}
                  />
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={otacOptedIn} onChange={(e) => setOtacOptedIn(e.target.checked)} />
                    Admin
                  </label>
                  <Input
                    type="number"
                    min={0}
                    disabled={!otacOptedIn}
                    value={otacDueStr}
                    onChange={(e) => setOtacDueStr(e.target.value)}
                  />
                </div>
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
                  <Label>
                    {isTsmuStudent || studentCurrency === 'RUB'
                      ? 'INR → RUB rate (×)'
                      : 'Exchange Rate (₹ per $)'}
                  </Label>
                  <Input
                    type="text"
                    inputMode="decimal"
                    placeholder={String(defaultRate)}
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
                  {(isTsmuStudent || studentCurrency === 'RUB') && (
                    <p className="text-[11px] text-muted-foreground">
                      Default ×{TSMU_EXCHANGE.INR_TO_RUB}: enter ₹250 → credit {formatRub(inrToTsmuRub(250))}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label>Received Amount ({studentCurrency === 'INR' ? '₹' : studentCurrency === 'RUB' ? '₽' : '$'})</Label>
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
                      onValueChange={(v: 'USD' | 'INR' | 'RUB') => setInstCurrency(v)}
                    >
                      <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {(isTsmuStudent || studentCurrency === 'RUB') ? (
                          <>
                            <SelectItem value="RUB">RUB (₽)</SelectItem>
                            <SelectItem value="INR">INR (₹)</SelectItem>
                          </>
                        ) : (
                          <>
                            <SelectItem value="USD">USD ($)</SelectItem>
                            <SelectItem value="INR">INR (₹)</SelectItem>
                          </>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {isTsmuStudent || studentCurrency === 'RUB'
                      ? (
                        <>
                          Enter INR to auto-convert (× rate), or enter RUB directly. Student currency is <strong>RUB</strong>.
                          {instCurrency === 'INR' && parseInstAmount() > 0 && (
                            <> Preview: {formatRub(Math.round(parseInstAmount() * parseInstRate() * 100) / 100)}</>
                          )}
                        </>
                      )
                      : (
                        <>Type to replace the value. Student currency is <strong>{studentCurrency}</strong>.</>
                      )}
                  </p>
                </div>

                <div className="space-y-2">
                  <Label>Apply payment to</Label>
                  <Select value={instAppliedTo} onValueChange={(v) => setInstAppliedTo(v as FeeAppliedTo)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="tuition">Tuition</SelectItem>
                      <SelectItem value="mess">Mess</SelectItem>
                      <SelectItem value="otac">Admin</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Payment Mode</Label>
                  <Select value={instMode} onValueChange={handlePaymentModeChange}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {PAYMENT_MODES.map((mode) => (
                        <SelectItem key={mode} value={mode}>{mode}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Retain By / Office</Label>
                  <Input
                    type="text"
                    value={instRetainBy}
                    readOnly
                    className="bg-muted/40"
                    placeholder="Auto-filled from payment mode"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Auto-set from Payment Mode
                    {REMITTANCE_MODES.has(instMode) ? ' (remittance)' : ' (university)'}
                  </p>
                </div>

                {showOtherFields && (
                  <>
                    <div className="space-y-2 sm:col-span-2">
                      <Label>Other payment details</Label>
                      <Input
                        type="text"
                        value={instOtherDetail}
                        onChange={(e) => setInstOtherDetail(e.target.value)}
                        placeholder="Describe how this Other payment was received"
                      />
                    </div>
                    <div className="space-y-2 sm:col-span-2">
                      <Label>Other reference / notes</Label>
                      <Input
                        type="text"
                        value={instOtherReference}
                        onChange={(e) => setInstOtherReference(e.target.value)}
                        placeholder="Optional reference number or office note"
                      />
                    </div>
                  </>
                )}

                {showUniversityField && (
                  <div className="space-y-2 sm:col-span-2">
                    <Label>University name</Label>
                    <Select
                      value={
                        universities.some((u) => u.name === instUniversityName)
                          ? instUniversityName
                          : undefined
                      }
                      onValueChange={setInstUniversityName}
                    >
                      <SelectTrigger><SelectValue placeholder="Select university" /></SelectTrigger>
                      <SelectContent>
                        {universities
                          .filter((u) => u.status !== 'inactive')
                          .map((u) => (
                            <SelectItem key={u.id} value={u.name}>{u.name}</SelectItem>
                          ))}
                        {student?.university && !universities.some((u) => u.name === student.university) && (
                          <SelectItem value={student.university}>{student.university}</SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                    <Input
                      type="text"
                      className="mt-2"
                      value={instUniversityName}
                      onChange={(e) => setInstUniversityName(e.target.value)}
                      placeholder="Or type university name"
                    />
                  </div>
                )}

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
                  <Label>
                    Installment Remark <span className="text-rose-600">*</span>
                  </Label>
                  <Textarea
                    value={instRemark}
                    onChange={(e) => setInstRemark(e.target.value)}
                    placeholder="Remark for this installment…"
                    rows={3}
                  />
                  {!instRemark.trim() && (
                    <p className="text-[11px] text-rose-600">Required for every installment.</p>
                  )}
                </div>

                <div className="space-y-2 sm:col-span-2">
                  <Label>
                    Proof of Payment
                    <span className="font-normal text-muted-foreground"> (Optional — JPG, JPEG, PNG, WEBP)</span>
                  </Label>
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
                      <TableHead>Applied to</TableHead>
                      <TableHead>Mode / Retain By</TableHead>
                      <TableHead className="text-center">Receipt</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Remark</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {history.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} className="text-center text-xs text-muted-foreground py-4">No installments recorded yet.</TableCell>
                      </TableRow>
                    ) : (
                      history.map((h, i) => {
                        const rateVal = h.rate || h.exchangeRate || defaultRate
                        const usd = Number(h.amountUsd ?? (studentCurrency !== 'INR' ? h.amount : 0) ?? 0)
                        const inr = Number(h.inrAmount ?? (studentCurrency === 'INR' ? h.amount : (
                          isTsmuStudent || studentCurrency === 'RUB'
                            ? Math.round(usd / (rateVal || TSMU_EXCHANGE.INR_TO_RUB))
                            : Math.round(usd * rateVal)
                        )) ?? 0)
                        const primary = studentCurrency === 'INR' ? inr : usd
                        return (
                          <TableRow key={h.id || i} className="text-xs">
                            <TableCell className="font-semibold text-primary">Installment {h.installmentNo || h.installmentNumber}</TableCell>
                            <TableCell>{displayText(h.date)}</TableCell>
                            <TableCell className="text-right font-mono">
                              {isTsmuStudent || studentCurrency === 'RUB'
                                ? `1 INR = ₽${Number(rateVal).toFixed(2)}`
                                : `1 USD = ₹${Number(rateVal).toFixed(2)}`}
                            </TableCell>
                            <TableCell className="text-right font-semibold">
                              <div>{formatStudentAmount(primary, studentCurrency)}</div>
                              {(isTsmuStudent || studentCurrency === 'RUB') && inr > 0 && (
                                <div className="text-[10px] text-muted-foreground">{formatINR(inr)}</div>
                              )}
                              {studentCurrency !== 'INR' && studentCurrency !== 'RUB' && (
                                <div className="text-[10px] text-muted-foreground">{formatINR(inr)}</div>
                              )}
                              {studentCurrency === 'INR' && usd > 0 && (
                                <div className="text-[10px] text-muted-foreground">{formatUSD(usd)}</div>
                              )}
                            </TableCell>
                            <TableCell>{appliedToLabel(h.appliedTo)}</TableCell>
                            <TableCell>
                              <div className="font-medium">{displayText(h.mode)}</div>
                              <div className="text-[10px] text-muted-foreground truncate max-w-[140px]">{displayText(retainByLabel(h.retainBy) || h.retainBy)}</div>
                              {h.universityName && (
                                <div className="text-[10px] text-muted-foreground truncate max-w-[140px]">{h.universityName}</div>
                              )}
                              {h.otherDetail && (
                                <div className="text-[10px] text-muted-foreground truncate max-w-[140px]">{h.otherDetail}</div>
                              )}
                            </TableCell>
                            <TableCell className="text-center">
                              {h.receiptUrl ? (
                                <SecureFileLink
                                  href={h.receiptUrl}
                                  fileName={`receipt-${h.installmentNo || ''}.pdf`}
                                  className="inline-flex items-center justify-center h-8 w-8 rounded-md border bg-muted/40 hover:bg-muted text-primary text-sm font-semibold"
                                >
                                  🖼️
                                </SecureFileLink>
                              ) : (
                                <span className="text-muted-foreground text-[10px]">No proof</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge variant={h.status === 'failed' ? 'destructive' : h.status === 'pending' ? 'secondary' : 'success'} className="text-[10px] px-1 py-0">
                                {h.status || 'success'}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-[11px] text-muted-foreground max-w-[160px]">
                              <span className="line-clamp-2" title={h.remark || ''}>{h.remark || '—'}</span>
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
              <span className={FEE_COLOR.total}>Total Due</span>
              <div className={`text-right font-bold ${FEE_COLOR.total}`}>{formatStudentAmount(fees.fixed, studentCurrency)}</div>
            </div>
            <div className="flex justify-between items-start border-b pb-2">
              <span className={FEE_COLOR.received}>Received</span>
              <div className={`text-right font-bold ${FEE_COLOR.received}`}>{formatStudentAmount(fees.received, studentCurrency)}</div>
            </div>
            <div className="flex justify-between items-start border-b pb-2">
              <span className={pendingFee < 0 ? FEE_COLOR.received : FEE_COLOR.pending}>{pendingFee < 0 ? 'Credit (overpaid)' : 'Pending'}</span>
              <div className={['text-right font-bold', pendingFee < 0 ? FEE_COLOR.received : FEE_COLOR.pending].join(' ')}>
                {formatStudentAmount(pendingFee, studentCurrency)}
              </div>
            </div>
            {history.length > 0 && (
              <p className="text-[11px] text-muted-foreground">
                Received synced from {history.length} installment(s): {formatStudentAmount(installmentPaid, studentCurrency)}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Saving…' : 'Update Fee Details'}
            </Button>
          </CardContent>
        </Card>
      </form>

      <Dialog open={requestDialogOpen} onOpenChange={setRequestDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request fee totals change</DialogTitle>
            <DialogDescription>
              Super Admin must approve before Currency, Payment Status, Total Due, Received, or Pending can be edited. Mess, Admin, and installments do not need approval.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="fee-totals-reason">Reason</Label>
            <Textarea
              id="fee-totals-reason"
              value={requestReason}
              onChange={(e) => setRequestReason(e.target.value)}
              placeholder="Why do these locked amounts need to change?"
              rows={4}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRequestDialogOpen(false)}>Cancel</Button>
            <Button type="button" onClick={() => void handleRequestTotalsEdit()} disabled={requestingTotals}>
              {requestingTotals ? 'Sending…' : 'Send request'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
