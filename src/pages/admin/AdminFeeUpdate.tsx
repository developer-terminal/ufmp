import { useForm } from 'react-hook-form'
import { useNavigate, useParams } from 'react-router-dom'
import { Receipt } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { getStudentById } from '@/data/mockData'
import { formatUSD, formatINR, DEFAULT_EXCHANGE_RATE } from '@/utils/format'
import { useApp } from '@/context/AppContext'
import { EmptyState } from '@/components/common/EmptyState'

export default function AdminFeeUpdate() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { addToast, logActivity } = useApp()
  const student = getStudentById(id ?? '')

  const { register, handleSubmit, setValue, watch } = useForm({
    defaultValues: student ? {
      academicFee: student.academicFee,
      hostelFee: student.hostelFee,
      otherCharges: student.otherCharges,
      scholarship: student.scholarship,
      discount: student.discount,
      fine: student.fine,
      exchangeRate: DEFAULT_EXCHANGE_RATE,
      paymentStatus: student.paymentStatus,
      remarks: '',
    } : {},
  })

  if (!student) {
    return <EmptyState title="Student not found" actionLabel="Back to Students" onAction={() => navigate('/admin/students')} />
  }

  const onSubmit = async () => {
    await logActivity('UPDATE_FEE', `Updated fee structure for ${student.name} (${student.sdmId})`)
    addToast({ title: 'Fee updated', description: `Fee details for ${student.name} have been updated.`, variant: 'success' })
  }

  const generateReceipt = () => {
    addToast({ title: 'Receipt generated', description: 'Receipt RCP' + Math.floor(Math.random() * 999999) + ' created.', variant: 'success' })
  }

  const rate = Number(watch('exchangeRate')) || DEFAULT_EXCHANGE_RATE
  const totalUsd = (Number(watch('academicFee')) || 0) + (Number(watch('hostelFee')) || 0) + (Number(watch('otherCharges')) || 0) - (Number(watch('scholarship')) || 0) - (Number(watch('discount')) || 0) + (Number(watch('fine')) || 0)
  const totalInr = totalUsd * rate

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Students', href: '/admin/students' }, { label: student.name }, { label: 'Update Fee' }]} />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Fee Update</h1>
          <p className="text-muted-foreground">{student.name} · {student.sdmId}</p>
        </div>
        <Button onClick={generateReceipt}><Receipt className="h-4 w-4 mr-2" /> Generate Receipt</Button>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-base">Fee Details & Conversion Rate</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Exchange Rate (1 USD to INR)</Label>
              <Input type="number" step="0.01" {...register('exchangeRate')} placeholder="85.50" />
            </div>
            <div className="space-y-2">
              <Label>Payment Status</Label>
              <Select value={watch('paymentStatus')} onValueChange={(v) => setValue('paymentStatus', v as typeof student.paymentStatus)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="paid">Paid</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="partial">Partial</SelectItem>
                  <SelectItem value="overdue">Overdue</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2"><Label>Academic Fee ($)</Label><Input type="number" {...register('academicFee')} /></div>
            <div className="space-y-2"><Label>Hostel Fee ($)</Label><Input type="number" {...register('hostelFee')} /></div>
            <div className="space-y-2"><Label>Other Charges ($)</Label><Input type="number" {...register('otherCharges')} /></div>
            <div className="space-y-2"><Label>Scholarship ($)</Label><Input type="number" {...register('scholarship')} /></div>
            <div className="space-y-2"><Label>Discount ($)</Label><Input type="number" {...register('discount')} /></div>
            <div className="space-y-2"><Label>Fine ($)</Label><Input type="number" {...register('fine')} /></div>
            <div className="space-y-2 sm:col-span-2"><Label>Remarks</Label><Textarea {...register('remarks')} placeholder="Add remarks..." /></div>
          </CardContent>
        </Card>

        <Card>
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
                <div>{formatUSD(student.paidFee)}</div>
                <div className="text-xs text-emerald-600/70 font-normal">{formatINR(student.paidFee * rate)}</div>
              </div>
            </div>
            <div className="flex justify-between items-start border-b pb-2">
              <span className="text-muted-foreground">Pending Fee</span>
              <div className="text-right font-bold text-amber-600">
                <div>{formatUSD(student.pendingFee)}</div>
                <div className="text-xs text-amber-600/70 font-normal">{formatINR(student.pendingFee * rate)}</div>
              </div>
            </div>
            <Button type="submit" className="w-full">Update Fee Details</Button>
          </CardContent>
        </Card>
      </form>
    </div>
  )
}
