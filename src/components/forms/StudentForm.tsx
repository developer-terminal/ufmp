import { useEffect, useState, useMemo, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { ChevronLeft, ChevronRight, Save, Eye, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useUniversities } from '@/context/UniversityContext'
import { useSessions } from '@/context/SessionContext'
import { useApp } from '@/context/AppContext'
import { apiRequest } from '@/utils/api'
import { cn } from '@/utils/cn'
import { displayText } from '@/utils/format'
import type { Student, University } from '@/types'
import type { ICity } from 'country-state-city'
import { resolveUniversityFeeCatalog } from '@/utils/universityFees'

const ADD_STEPS = ['Personal Details', 'Admission Details', 'Fee Details']
const EDIT_STEPS = [...ADD_STEPS, 'Hostel Details', 'Guardian Details', 'Documents']
const INDIAN_STATES = ['Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry']

// Dynamically loaded from AppContext

function formatAmount(amount: number | undefined, currency: 'USD' | 'RUB') {
  return amount === undefined ? '' : `${currency} ${amount.toLocaleString()}`
}

function formatTotal(total: { usd?: number; rub?: number }) {
  return [formatAmount(total.usd, 'USD'), formatAmount(total.rub, 'RUB')].filter(Boolean).join(' + ')
}

function normalizePackageType(raw?: string | null): 'yearly' | 'one-time' | '' {
  const value = String(raw || '').trim().toLowerCase()
  if (!value) return ''
  if (value.includes('one') || value === 'package') return 'one-time'
  if (value.includes('year')) return 'yearly'
  return ''
}

function normalizeAdmissionType(raw?: string | null): string {
  const value = String(raw || '').trim().toLowerCase()
  if (!value) return ''
  if (value.includes('transfer')) return 'transferred'
  if (value.includes('re-ad') || value.includes('readmit')) return 're-admission'
  return 'fresh'
}

function formatSdmInput(raw?: string | null): string {
  return String(raw || '').trim()
}

function formatSdmForSubmit(raw?: string | null): string {
  const value = String(raw || '').trim()
  if (!value) return ''
  if (/^rus-/i.test(value)) return value
  return `rus-sdm-${value.replace(/^rus-sdm-/i, '')}`
}

function selectValue(value?: string | null) {
  return value ? String(value) : undefined
}

const FIELD_STEPS: Record<string, number> = {
  name: 0, email: 0, phone: 0, sdmId: 0, passportNumber: 0, state: 0, city: 0, pinCode: 0, address: 0,
  fatherName: 0, fatherPhone: 0, fatherEmail: 0, motherName: 0, motherPhone: 0, motherEmail: 0,
  country: 1, university: 1, session: 1, admissionType: 1, packageType: 1, enrollmentYearOfStudy: 1,
  branchName: 1, agentName: 1,
  academicFee: 2, hostelFee: 2, medicalInsurance: 2, otac: 2, messCharges: 2, adminCharge: 2, packageTotal: 2,
  hostelBlock: 3, hostelRoom: 3,
  guardianName: 4, guardianRelation: 4, guardianPhone: 4,
}

interface StudentFormProps {
  defaultValues?: Partial<Student>
  mode: 'add' | 'edit'
  onSubmit: (data: any) => void
}

export function StudentForm({ defaultValues, mode, onSubmit }: StudentFormProps) {
  const [step, setStep] = useState(0)
  const [cities, setCities] = useState<ICity[]>([])
  const [feesUnlocked, setFeesUnlocked] = useState(false)
  const [confirmFeeChangeOpen, setConfirmFeeChangeOpen] = useState(false)
  const [confirmFeeSaveOpen, setConfirmFeeSaveOpen] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const { universities } = useUniversities()
  const { sessions: sessionList } = useSessions()
  const { countries, branchCounsellors, addToast } = useApp()
  const steps = mode === 'add' ? ADD_STEPS : EDIT_STEPS
  const { register, handleSubmit, setValue, watch, trigger, formState: { errors } } = useForm({
    defaultValues: {
      name: defaultValues?.name ?? '',
      email: defaultValues?.email ?? '',
      phone: defaultValues?.phone ?? '',
      sdmId: formatSdmInput(defaultValues?.sdmId),
      passportNumber: defaultValues?.passportNumber ?? '',
      address: defaultValues?.address ?? '',
      state: defaultValues?.state ?? '',
      city: defaultValues?.city ?? '',
      pinCode: defaultValues?.pinCode ?? '',
      country: defaultValues?.universityId
        ? universities.find(u => u.id === defaultValues.universityId || u.name === defaultValues.university)?.location ?? ''
        : universities.find(u => u.name === defaultValues?.university)?.location ?? '',
      university: defaultValues?.universityId
        || universities.find(u => u.name === defaultValues?.university)?.id
        || '',
      course: defaultValues?.course ?? 'MBBS',
      session: defaultValues?.sessionId || defaultValues?.session || '',
      admissionType: normalizeAdmissionType(defaultValues?.admissionType),
      packageType: normalizePackageType(defaultValues?.packageType || defaultValues?.feeMode),
      enrollmentYearOfStudy: defaultValues?.enrollmentYearOfStudy ?? defaultValues?.currentYearOfStudy ?? 1,
      branchName: defaultValues?.branchName ?? defaultValues?.branch ?? '',
      agentName: defaultValues?.agentName ?? defaultValues?.counsellor ?? '',
      academicFee: defaultValues?.academicFee ?? '',
      hostelFee: defaultValues?.hostelFee ?? '',
      otac: defaultValues?.otac ?? '',
      messCharges: defaultValues?.messCharges ?? '',
      medicalInsurance: '',
      adminCharge: '',
      packageTotal: '',
      hostelBlock: defaultValues?.hostelBlock ?? '',
      hostelRoom: defaultValues?.hostelRoom ?? '',
      guardianName: defaultValues?.guardianName ?? '',
      guardianPhone: defaultValues?.guardianPhone ?? '',
      guardianRelation: defaultValues?.guardianRelation ?? '',
      fatherName: defaultValues?.fatherName ?? '',
      fatherPhone: defaultValues?.fatherPhone ?? '',
      fatherEmail: defaultValues?.fatherEmail ?? '',
      motherName: defaultValues?.motherName ?? '',
      motherPhone: defaultValues?.motherPhone ?? '',
      motherEmail: defaultValues?.motherEmail ?? '',
      remarks: '',
    },
  })
  const selectedState = watch('state')
  const selectedUniversityId = watch('university')
  const selectedPackageType = watch('packageType')
  const selectedCountry = watch('country')
  const selectedAdmissionType = watch('admissionType')
  const selectedSessionId = watch('session')
  const selectedEnrollmentYear = Number(watch('enrollmentYearOfStudy')) || 1
  const selectedBranch = watch('branchName')
  const skipAgentReset = useRef(true)
  const skipFreshEnrollmentReset = useRef(true)
  const applyCatalogFees = useRef(false)
  const isEdit = mode === 'edit'
  const createOnly = !isEdit

  useEffect(() => {
    register('state')
    register('city')
    register('country')
    register('university')
    register('session')
    register('admissionType')
    register('packageType')
    register('enrollmentYearOfStudy')
    register('branchName')
    register('agentName')
  }, [register])

  const calculatedCurrentYear = useMemo(() => {
    if (!selectedSessionId) return selectedEnrollmentYear

    const sessionObj = sessionList.find((s) => s.id === selectedSessionId)
    if (!sessionObj) return selectedEnrollmentYear

    const startYear = sessionObj.startYear
    const today = new Date()
    const currentYear = today.getFullYear()

    // Advance after 10 August (from 11 Aug onward)
    const isAfterAug10 = today.getMonth() > 7 || (today.getMonth() === 7 && today.getDate() > 10)

    const yearsElapsed = isAfterAug10 ? (currentYear - startYear) : (currentYear - startYear - 1)
    const elapsed = Math.max(0, yearsElapsed)

    const currentStudyYear = selectedEnrollmentYear + elapsed
    return Math.min(6, currentStudyYear)
  }, [selectedSessionId, selectedEnrollmentYear, sessionList])

  const formatYearOfStudy = (year: number) => {
    const ordinals = ['1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year', '6th Year']
    return ordinals[year - 1] || `${year}th Year`
  }

  useEffect(() => {
    if (!selectedState) {
      setCities([])
      return
    }

    void import('country-state-city').then(({ City, State }) => {
      const stateCode = State.getStatesOfCountry('IN').find((state) => state.name === selectedState)?.isoCode
      setCities(stateCode ? City.getCitiesOfState('IN', stateCode) : [])
    })
  }, [selectedState])

  useEffect(() => {
    const university = universities.find((item) => item.id === selectedUniversityId)
    if (!university || !selectedPackageType) return
    if (isEdit && !applyCatalogFees.current) return

    const sessionObj = sessionList.find((s) => s.id === selectedSessionId || s.name === selectedSessionId)
    const catalog = resolveUniversityFeeCatalog(university, sessionObj?.name || String(selectedSessionId || ''))
    const years = catalog?.years || university.years
    const grandTotal = catalog?.grandTotal || university.grandTotal

    if (selectedPackageType === 'one-time') {
      setValue('academicFee', 'Included in package')
      setValue('hostelFee', 'Included in package')
      setValue('medicalInsurance', 'Included in package')
      setValue('otac', 'Included in package')
      setValue('messCharges', 'Included in package')
      setValue('adminCharge', 'Included in package')
      setValue('packageTotal', formatTotal(grandTotal || {}))
    } else {
      const yearOne = years?.[0]
      if (!yearOne) return
      const tuition = typeof yearOne.tuitionFee === 'number'
        ? formatAmount(yearOne.tuitionFee, 'USD')
        : formatTotal(yearOne.tuitionFee ?? { rub: yearOne.tuitionFeeRub })
      setValue('academicFee', tuition)
      setValue('hostelFee', yearOne.hostelFee ?? formatAmount(yearOne.hostelFeeRub, 'RUB'))
      setValue('medicalInsurance', yearOne.medicalInsurance ?? formatAmount(yearOne.medicalInsuranceRub, 'RUB'))
      const messDefault = typeof yearOne.messFee === 'number' && yearOne.messFee > 0 ? yearOne.messFee : 1500
      const otacDefault = Number(yearOne.adminCharge) > 0 ? Number(yearOne.adminCharge) : 1500
      setValue('otac', String(otacDefault))
      setValue('messCharges', String(messDefault))
      setValue('adminCharge', String(otacDefault))
      setValue('packageTotal', formatTotal(yearOne.totalFee))
    }
    setFeesUnlocked(false)
  }, [selectedUniversityId, selectedPackageType, selectedSessionId, sessionList, setValue, universities])

  const countriesList = countries

  const branchNames = useMemo(() => {
    const names = new Set([...Object.keys(branchCounsellors), 'Accociate', 'Other Branch'])
    if (defaultValues?.branchName) names.add(defaultValues.branchName)
    if (defaultValues?.branch) names.add(defaultValues.branch)
    return [...names].sort()
  }, [branchCounsellors, defaultValues?.branch, defaultValues?.branchName])

  const agentOptions = useMemo(() => {
    const names = new Set(branchCounsellors[selectedBranch] || [])
    names.add('Other Agent')
    if (defaultValues?.agentName) names.add(defaultValues.agentName)
    if (defaultValues?.counsellor) names.add(defaultValues.counsellor)
    return [...names]
  }, [branchCounsellors, selectedBranch, defaultValues?.agentName, defaultValues?.counsellor])

  const agentIsFreeText =
    selectedBranch === 'Accociate' ||
    selectedBranch === 'Other Branch' ||
    !(branchCounsellors[selectedBranch] || []).length

  const stateOptions = useMemo(() => {
    const names = new Set(INDIAN_STATES)
    if (defaultValues?.state) names.add(defaultValues.state)
    if (selectedState) names.add(selectedState)
    return [...names]
  }, [defaultValues?.state, selectedState])

  const sessionOptions = useMemo(() => {
    const list = [...sessionList]
    const current = String(selectedSessionId || defaultValues?.sessionId || defaultValues?.session || '')
    if (current && !list.some((s) => s.id === current || s.name === current)) {
      const startYear = Number(String(current).match(/^(\d{4})/)?.[1] || new Date().getFullYear())
      list.push({ id: current, name: current, startYear, endYear: startYear + 6, status: 'active' } as (typeof sessionList)[number])
    }
    return list.sort((a, b) => b.startYear - a.startYear)
  }, [sessionList, defaultValues?.session, defaultValues?.sessionId, selectedSessionId])

  const filteredUniversities = useMemo(() => {
    const matched = selectedCountry
      ? universities.filter((u) => u.location.toLowerCase() === selectedCountry.toLowerCase())
      : []
    const currentId = selectedUniversityId || defaultValues?.universityId
    const current = universities.find((u) => u.id === currentId || u.name === defaultValues?.university)
    if (current && !matched.some((u) => u.id === current.id)) return [current, ...matched]
    return matched
  }, [selectedCountry, universities, selectedUniversityId, defaultValues?.university, defaultValues?.universityId])

  useEffect(() => {
    if (!selectedCountry) return
    const currentUni = universities.find((u) => u.id === selectedUniversityId)
    if (currentUni && currentUni.location.toLowerCase() !== selectedCountry.toLowerCase()) {
      setValue('university', '')
    }
  }, [selectedCountry, setValue, universities, selectedUniversityId])

  useEffect(() => {
    if (!defaultValues) return
    const uni = universities.find((u) =>
      u.id === defaultValues.universityId || u.name === defaultValues.university,
    )
    if (uni) {
      if (!watch('university')) setValue('university', uni.id)
      if (!watch('country')) setValue('country', uni.location)
    }
    if (!watch('session') && (defaultValues.sessionId || defaultValues.session)) {
      const raw = String(defaultValues.sessionId || defaultValues.session || '')
      const match = sessionList.find((s) => s.id === raw || s.name === raw)
      setValue('session', match?.id || raw)
    }
    if (!watch('packageType')) {
      setValue('packageType', normalizePackageType(defaultValues.packageType || defaultValues.feeMode))
    }
    if (!watch('admissionType')) {
      setValue('admissionType', normalizeAdmissionType(defaultValues.admissionType))
    }
  }, [universities, defaultValues, setValue, sessionList])

  useEffect(() => {
    if (skipFreshEnrollmentReset.current) {
      skipFreshEnrollmentReset.current = false
      return
    }
    if (selectedAdmissionType === 'fresh') {
      setValue('enrollmentYearOfStudy', 1, { shouldValidate: true })
    }
  }, [selectedAdmissionType, setValue])

  useEffect(() => {
    if (skipAgentReset.current) {
      skipAgentReset.current = false
      return
    }
    setValue('agentName', '')
  }, [selectedBranch, setValue])

  const next = async () => {
    if (isEdit) {
      setStep((s) => Math.min(s + 1, steps.length - 1))
      return
    }
    let fieldsToValidate: any[] = []
    if (step === 0) {
      fieldsToValidate = [
        'name', 'email', 'phone', 'sdmId', 'passportNumber',
        'state', 'city', 'pinCode', 'address',
        'fatherName', 'fatherPhone', 'fatherEmail',
        'motherName', 'motherPhone', 'motherEmail'
      ]
    } else if (step === 1) {
      fieldsToValidate = ['country', 'university', 'session', 'admissionType', 'packageType', 'enrollmentYearOfStudy', 'branchName', 'agentName']
    }

    const isValid = await trigger(fieldsToValidate)
    if (isValid) {
      setStep((s) => Math.min(s + 1, steps.length - 1))
    }
  }
  const prev = () => setStep((s) => Math.max(s - 1, 0))

  const buildPayload = (data: Record<string, any>) => {
    const uni = universities.find((u) => u.id === data.university || u.name === data.university)
    const payload: Record<string, any> = {
      ...data,
      sdmId: formatSdmForSubmit(data.sdmId),
      universityId: uni?.id || data.university,
      university: uni?.name || defaultValues?.university || data.university,
      universityCode: uni?.code || defaultValues?.universityCode,
      session: data.session,
      sessionId: data.session,
      enrollmentYearOfStudy: Number(data.enrollmentYearOfStudy) || defaultValues?.enrollmentYearOfStudy || 1,
    }
    if (isEdit) {
      payload.currentYearOfStudy = defaultValues?.currentYearOfStudy
      payload.status = defaultValues?.status
      if (defaultValues?.yearManualOverride != null) {
        payload.yearManualOverride = defaultValues.yearManualOverride
        payload.yearManualReason = defaultValues.yearManualReason
      }
    } else {
      payload.currentYearOfStudy = calculatedCurrentYear
      payload.status = 'Studying'
    }
    const messNum = Number(String(data.messCharges || '').replace(/[^0-9.]/g, ''))
    const otacNum = Number(String(data.otac || data.adminCharge || '').replace(/[^0-9.]/g, ''))
    const yearWise = String(data.packageType || '').toLowerCase() !== 'one-time'
    payload.messOptedIn = yearWise && messNum > 0
    payload.otacOptedIn = yearWise && otacNum > 0
    if (yearWise && messNum > 0) payload.messCharges = messNum
    if (yearWise && otacNum > 0) payload.otac = otacNum
    if (yearWise && (messNum > 0 || otacNum > 0)) {
      const tuition = Number(String(data.academicFee || '').replace(/[^0-9.]/g, '')) || 0
      payload.academicFee = tuition
      payload.totalFee = tuition + (payload.messOptedIn ? messNum : 0) + (payload.otacOptedIn ? otacNum : 0)
    }
    return payload
  }

  const submitForm = (data: Record<string, any>) => {
    onSubmit(buildPayload(data))
  }

  const onInvalid = (formErrors: Record<string, any>) => {
    const firstField = Object.keys(formErrors)[0]
    const targetStep = FIELD_STEPS[firstField] ?? 0
    setStep(targetStep)
    const message = String(formErrors[firstField]?.message || 'Please review the highlighted fields and try again.')
    addToast({ title: isEdit ? 'Could not update student' : 'Could not submit student', description: message, variant: 'error' })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 overflow-x-auto pb-2">
        {steps.map((s, i) => (
          <button
            key={s}
            type="button"
            onClick={() => setStep(i)}
            className={cn(
              'flex items-center gap-2 px-3 py-2 rounded-lg text-sm whitespace-nowrap transition-colors',
              i === step ? 'bg-primary text-primary-foreground' : i < step ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'
            )}
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-background/20 text-xs font-bold">{i + 1}</span>
            <span className="hidden sm:inline">{s}</span>
          </button>
        ))}
      </div>

      <form noValidate onSubmit={handleSubmit(submitForm, onInvalid)}>
        {step === 0 && (
          <Card>
            <CardHeader><CardTitle>Personal Details</CardTitle><CardDescription>Basic student information</CardDescription></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Full Name</Label>
                <Input
                  {...register('name', createOnly ? {
                    required: 'Full name is required',
                    minLength: { value: 2, message: 'Full name must be at least 2 characters' },
                    pattern: { value: /^[a-zA-Z\s'.]+$/, message: 'Full name can only contain letters and spaces' }
                  } : { required: 'Full name is required' })}
                  placeholder="Enter full name"
                />
                {errors.name && <p className="text-[11px] text-destructive mt-0.5">{errors.name.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input
                  type="email"
                  {...register('email', createOnly ? {
                    required: 'Email is required',
                    pattern: { value: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/i, message: 'Invalid email address format' }
                  } : {})}
                  placeholder="student@sdm.ac.in"
                />
                {errors.email && <p className="text-[11px] text-destructive mt-0.5">{errors.email.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>Phone</Label>
                <Input
                  {...register('phone', createOnly ? {
                    required: 'Phone number is required',
                    pattern: { value: /^\+?[0-9]{10,15}$/, message: 'Invalid phone number (10-15 digits)' }
                  } : {})}
                  placeholder="+91 XXXXX XXXXX"
                />
                {errors.phone && <p className="text-[11px] text-destructive mt-0.5">{errors.phone.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>SDM ID</Label>
                <Input
                  className="font-mono"
                  {...register('sdmId', {
                    ...(createOnly ? { required: 'SDM ID is required' } : {}),
                    validate: async (value) => {
                      const bare = String(value || '').trim()
                      if (!bare) return true
                      if (isEdit && formatSdmInput(defaultValues?.sdmId).toLowerCase() === bare.toLowerCase()) return true
                      try {
                        const found = await apiRequest<Student>(`/api/students/${encodeURIComponent(bare)}`)
                        const sameRecord =
                          (defaultValues?.id && found.id === defaultValues.id) ||
                          (defaultValues?.sdmId &&
                            formatSdmInput(found.sdmId).toLowerCase() ===
                              formatSdmInput(defaultValues.sdmId).toLowerCase())
                        if (isEdit && sameRecord) return true
                        return 'This SDM ID is already assigned to another student'
                      } catch (err: any) {
                        if (String(err?.message || '').toLowerCase().includes('not found')) return true
                        return true
                      }
                    }
                  })}
                  placeholder="rus-sdm-12345"
                />
                {errors.sdmId && <p className="text-[11px] text-destructive mt-0.5">{errors.sdmId.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>Passport Number</Label>
                <Input
                  {...register('passportNumber', createOnly ? {
                    required: 'Passport number is required',
                    pattern: { value: /^[a-zA-Z0-9]{6,12}$/, message: 'Passport number must be 6-12 alphanumeric characters' }
                  } : {})}
                  placeholder="Enter passport number"
                />
                {errors.passportNumber && <p className="text-[11px] text-destructive mt-0.5">{errors.passportNumber.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>State</Label>
                <Select value={selectValue(selectedState)} onValueChange={(v) => { setValue('state', v, { shouldValidate: true }); setValue('city', '') }}>
                  <SelectTrigger><SelectValue placeholder="Select state" /></SelectTrigger>
                  <SelectContent>{stateOptions.map((state) => <SelectItem key={state} value={state}>{state}</SelectItem>)}</SelectContent>
                </Select>
                {errors.state && <p className="text-[11px] text-destructive mt-0.5">{errors.state.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>City</Label>
                <Select value={selectValue(watch('city'))} onValueChange={(v) => setValue('city', v, { shouldValidate: true })} disabled={!selectedState || (cities.length === 0 && !watch('city'))}>
                  <SelectTrigger><SelectValue placeholder="Select city" /></SelectTrigger>
                  <SelectContent>
                    {watch('city') && !cities.some((city) => city.name === watch('city')) && (
                      <SelectItem value={watch('city')}>{watch('city')}</SelectItem>
                    )}
                    {cities.map((city) => <SelectItem key={`${city.stateCode}-${city.name}`} value={city.name}>{city.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                {errors.city && <p className="text-[11px] text-destructive mt-0.5">{errors.city.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>PIN Code</Label>
                <Input
                  inputMode="numeric"
                  maxLength={createOnly ? 6 : undefined}
                  {...register('pinCode', createOnly ? {
                    required: 'PIN code is required',
                    pattern: { value: /^\d{6}$/, message: 'PIN code must be exactly 6 digits' },
                    onChange: (e) => {
                      e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6)
                    }
                  } : {})}
                  placeholder="Enter PIN code"
                />
                {errors.pinCode && <p className="text-[11px] text-destructive mt-0.5">{errors.pinCode.message}</p>}
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Residential Address</Label>
                <Textarea
                  {...register('address', createOnly ? {
                    required: 'Residential address is required',
                    minLength: { value: 5, message: 'Address must be at least 5 characters' }
                  } : {})}
                  placeholder="Enter residential address"
                />
                {errors.address && <p className="text-[11px] text-destructive mt-0.5">{errors.address.message}</p>}
              </div>
              <div className="grid gap-4 sm:col-span-2 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label>Father's Name</Label>
                  <Input
                    {...register('fatherName', createOnly ? {
                      required: "Father's name is required",
                      minLength: { value: 2, message: "Father's name must be at least 2 characters" },
                      pattern: { value: /^[a-zA-Z\s'.]+$/, message: "Father's name can only contain letters and spaces" }
                    } : {})}
                    placeholder="Enter father's name"
                  />
                  {errors.fatherName && <p className="text-[11px] text-destructive mt-0.5">{errors.fatherName.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label>Father's Contact Number</Label>
                  <Input
                    {...register('fatherPhone', createOnly ? {
                      required: "Father's contact number is required",
                      pattern: { value: /^\+?[0-9]{10,15}$/, message: 'Invalid phone number (10-15 digits)' }
                    } : {})}
                    placeholder="+91 XXXXX XXXXX"
                  />
                  {errors.fatherPhone && <p className="text-[11px] text-destructive mt-0.5">{errors.fatherPhone.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label>Father's Email</Label>
                  <Input
                    type="email"
                    {...register('fatherEmail', createOnly ? {
                      required: "Father's email is required",
                      pattern: { value: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/i, message: 'Invalid email address' }
                    } : {})}
                    placeholder="father@example.com"
                  />
                  {errors.fatherEmail && <p className="text-[11px] text-destructive mt-0.5">{errors.fatherEmail.message}</p>}
                </div>
              </div>
              <div className="grid gap-4 sm:col-span-2 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label>Mother's Name</Label>
                  <Input
                    {...register('motherName', createOnly ? {
                      required: "Mother's name is required",
                      minLength: { value: 2, message: "Mother's name must be at least 2 characters" },
                      pattern: { value: /^[a-zA-Z\s'.]+$/, message: "Mother's name can only contain letters and spaces" }
                    } : {})}
                    placeholder="Enter mother's name"
                  />
                  {errors.motherName && <p className="text-[11px] text-destructive mt-0.5">{errors.motherName.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label>Mother's Contact Number</Label>
                  <Input
                    {...register('motherPhone', createOnly ? {
                      required: "Mother's contact number is required",
                      pattern: { value: /^\+?[0-9]{10,15}$/, message: 'Invalid phone number (10-15 digits)' }
                    } : {})}
                    placeholder="+91 XXXXX XXXXX"
                  />
                  {errors.motherPhone && <p className="text-[11px] text-destructive mt-0.5">{errors.motherPhone.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label>Mother's Email</Label>
                  <Input
                    type="email"
                    {...register('motherEmail', createOnly ? {
                      required: "Mother's email is required",
                      pattern: { value: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/i, message: 'Invalid email address' }
                    } : {})}
                    placeholder="mother@example.com"
                  />
                  {errors.motherEmail && <p className="text-[11px] text-destructive mt-0.5">{errors.motherEmail.message}</p>}
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {step === 1 && (
          <Card>
            <CardHeader><CardTitle>Admission Details</CardTitle><CardDescription>University and session information</CardDescription></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Country</Label>
                <Select value={selectValue(selectedCountry)} onValueChange={(v) => setValue('country', v, { shouldValidate: true })}>
                  <SelectTrigger><SelectValue placeholder="Select country" /></SelectTrigger>
                  <SelectContent>
                    {selectedCountry && !countriesList.includes(selectedCountry) && (
                      <SelectItem value={selectedCountry}>{selectedCountry}</SelectItem>
                    )}
                    {countriesList.map((country: string) => <SelectItem key={country} value={country}>{country}</SelectItem>)}
                  </SelectContent>
                </Select>
                {errors.country && <p className="text-[11px] text-destructive mt-0.5">{errors.country.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>University</Label>
                <Select
                  value={selectValue(watch('university'))}
                  onValueChange={(v) => {
                    applyCatalogFees.current = true
                    setValue('university', v, { shouldValidate: true })
                  }}
                  disabled={!selectedCountry}
                >
                  <SelectTrigger><SelectValue placeholder={selectedCountry ? "Select university" : "Select a country first"} /></SelectTrigger>
                  <SelectContent>
                    {filteredUniversities.map((u: University) => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                {errors.university && <p className="text-[11px] text-destructive mt-0.5">{errors.university.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>Admission Session</Label>
                <Select value={selectValue(watch('session'))} onValueChange={(v) => setValue('session', v, { shouldValidate: true })}>
                  <SelectTrigger><SelectValue placeholder="Select session" /></SelectTrigger>
                  <SelectContent>
                    {sessionOptions.map((s) => (
                      <SelectItem key={s.id} value={s.id}>{s.name} ({s.endYear - s.startYear}-year batch)</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.session && <p className="text-[11px] text-destructive mt-0.5">{errors.session.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>Admission Type</Label>
                <Select value={selectValue(watch('admissionType'))} onValueChange={(v) => setValue('admissionType', v, { shouldValidate: true })}>
                  <SelectTrigger><SelectValue placeholder="Select admission type" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fresh">Fresh</SelectItem>
                    <SelectItem value="transferred">Transferred</SelectItem>
                    <SelectItem value="re-admission">Re-Admission</SelectItem>
                  </SelectContent>
                </Select>
                {errors.admissionType && <p className="text-[11px] text-destructive mt-0.5">{errors.admissionType.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>Package Type</Label>
                <Select
                  value={selectValue(watch('packageType'))}
                  onValueChange={(v) => {
                    applyCatalogFees.current = true
                    setValue('packageType', v as 'yearly' | 'one-time', { shouldValidate: true })
                  }}
                >
                  <SelectTrigger><SelectValue placeholder="Select package type" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="yearly">Yearly</SelectItem>
                    <SelectItem value="one-time">One Time Package</SelectItem>
                  </SelectContent>
                </Select>
                {errors.packageType && <p className="text-[11px] text-destructive mt-0.5">{errors.packageType.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>Enrollment Year of Study</Label>
                <Select
                  value={String(selectedEnrollmentYear)}
                  onValueChange={(v) => setValue('enrollmentYearOfStudy', Number(v), { shouldValidate: true })}
                  disabled={createOnly && selectedAdmissionType === 'fresh'}
                >
                  <SelectTrigger><SelectValue placeholder="Select enrollment year" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1st Year</SelectItem>
                    <SelectItem value="2">2nd Year</SelectItem>
                    <SelectItem value="3">3rd Year</SelectItem>
                    <SelectItem value="4">4th Year</SelectItem>
                    <SelectItem value="5">5th Year</SelectItem>
                    <SelectItem value="6">6th Year</SelectItem>
                  </SelectContent>
                </Select>
                {errors.enrollmentYearOfStudy && <p className="text-[11px] text-destructive mt-0.5">{errors.enrollmentYearOfStudy.message}</p>}
                {selectedAdmissionType === 'fresh' && (
                  <p className="text-[10px] text-muted-foreground mt-1">Fresh students are enrolled in 1st Year by default.</p>
                )}
              </div>
              <div className="space-y-2">
                <Label>Calculated Current Year of Study</Label>
                <div className="flex items-center h-10 w-full rounded-md border border-input bg-muted/50 px-3 py-2 text-sm text-muted-foreground font-semibold">
                  {formatYearOfStudy(calculatedCurrentYear)}
                </div>
                <p className="text-[10px] text-muted-foreground mt-1">
                  Automatically advances by +1 after every 10 August (from 11 Aug). Use student profile to override for fail/back cases.
                </p>
              </div>
              <div className="space-y-2">
                <Label>Branch Name</Label>
                <Select value={selectValue(selectedBranch)} onValueChange={(v) => setValue('branchName', v, { shouldValidate: true })}>
                  <SelectTrigger><SelectValue placeholder="Select branch" /></SelectTrigger>
                  <SelectContent>
                    {branchNames.map((branch: string) => <SelectItem key={branch} value={branch}>{branch}</SelectItem>)}
                  </SelectContent>
                </Select>
                {errors.branchName && <p className="text-[11px] text-destructive mt-0.5">{errors.branchName.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>Agent Name</Label>
                {agentIsFreeText ? (
                  <Input
                    {...register('agentName', createOnly ? { required: 'Agent name is required' } : {})}
                    placeholder="Enter agent name"
                  />
                ) : (
                  <Select
                    value={selectValue(watch('agentName'))}
                    onValueChange={(v) => setValue('agentName', v, { shouldValidate: true })}
                    disabled={!selectedBranch}
                  >
                    <SelectTrigger><SelectValue placeholder={selectedBranch ? "Select agent" : "Select a branch first"} /></SelectTrigger>
                    <SelectContent>
                      {agentOptions.map((agent: string) => (
                        <SelectItem key={agent} value={agent}>{agent}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                {errors.agentName && <p className="text-[11px] text-destructive mt-0.5">{errors.agentName.message}</p>}
              </div>
            </CardContent>
          </Card>
        )}

        {step === 2 && (
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><CardTitle>Fee Details</CardTitle><CardDescription>Fees are applied from the selected university and package.</CardDescription></div>
                {selectedUniversityId && selectedPackageType && (
                  <Button type="button" variant="outline" size="sm" onClick={() => feesUnlocked ? setConfirmFeeSaveOpen(true) : setConfirmFeeChangeOpen(true)}>
                    {feesUnlocked ? 'Save Fee Changes' : 'Change Fees'}
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-3">
              {!selectedUniversityId || !selectedPackageType ? (
                <p className="text-sm text-muted-foreground sm:col-span-3">Select a university and package type to load the applicable fees.</p>
              ) : (
                <>
                  <div className="space-y-2"><Label>Tuition Fee</Label><Input readOnly={!feesUnlocked} {...register('academicFee')} /></div>
                  <div className="space-y-2"><Label>Hostel Fee</Label><Input readOnly={!feesUnlocked} {...register('hostelFee')} /></div>
                  <div className="space-y-2"><Label>Medical Insurance</Label><Input readOnly={!feesUnlocked} {...register('medicalInsurance')} /></div>
                  <div className="space-y-2"><Label>Admin</Label><Input readOnly={!feesUnlocked} {...register('otac')} /></div>
                  <div className="space-y-2"><Label>Mess Charges</Label><Input readOnly={!feesUnlocked} {...register('messCharges')} /></div>
                  <div className="space-y-2"><Label>Administrative Charge</Label><Input readOnly={!feesUnlocked} {...register('adminCharge')} /></div>
                  <div className="space-y-2 sm:col-span-3"><Label>{selectedPackageType === 'one-time' ? 'Package Total' : 'Year 1 Total'}</Label><Input readOnly={!feesUnlocked} {...register('packageTotal')} /></div>
                </>
              )}
            </CardContent>
          </Card>
        )}

        {mode === 'edit' && step === 3 && (
          <Card>
            <CardHeader><CardTitle>Hostel Details</CardTitle><CardDescription>Hostel allocation information</CardDescription></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Hostel Block</Label>
                <Input {...register('hostelBlock')} placeholder="Block A" />
                {errors.hostelBlock && <p className="text-[11px] text-destructive mt-0.5">{errors.hostelBlock.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>Room Number</Label>
                <Input {...register('hostelRoom')} placeholder="A-101" />
                {errors.hostelRoom && <p className="text-[11px] text-destructive mt-0.5">{errors.hostelRoom.message}</p>}
              </div>
            </CardContent>
          </Card>
        )}

        {mode === 'edit' && step === 4 && (
          <Card>
            <CardHeader><CardTitle>Guardian Details</CardTitle><CardDescription>Parent or guardian contact information</CardDescription></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Guardian Name</Label>
                <Input {...register('guardianName')} />
                {errors.guardianName && <p className="text-[11px] text-destructive mt-0.5">{errors.guardianName.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>Relation</Label>
                <Input {...register('guardianRelation')} placeholder="Father / Mother" />
                {errors.guardianRelation && <p className="text-[11px] text-destructive mt-0.5">{errors.guardianRelation.message}</p>}
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Guardian Phone</Label>
                <Input {...register('guardianPhone')} />
                {errors.guardianPhone && <p className="text-[11px] text-destructive mt-0.5">{errors.guardianPhone.message}</p>}
              </div>
            </CardContent>
          </Card>
        )}

        {mode === 'edit' && step === 5 && (
          <Card>
            <CardHeader><CardTitle>Documents</CardTitle><CardDescription>Upload required documents</CardDescription></CardHeader>
            <CardContent className="space-y-4">
              {['Admission Letter', 'ID Proof', 'Income Certificate', 'Passport Copy'].map((doc) => (
                <div key={doc} className="flex items-center justify-between p-4 border rounded-lg border-dashed">
                  <div>
                    <p className="text-sm font-medium">{doc}</p>
                    <p className="text-xs text-muted-foreground">PDF, JPG, PNG up to 5MB</p>
                  </div>
                  <Button type="button" variant="outline" size="sm">Upload</Button>
                </div>
              ))}
              <div className="space-y-2"><Label>Remarks</Label><Textarea {...register('remarks')} placeholder="Additional notes..." /></div>
            </CardContent>
          </Card>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
          <div className="flex gap-2">
            <Button type="button" variant="outline" disabled={step === 0} onClick={prev}>
              <ChevronLeft className="h-4 w-4 mr-1" /> Previous
            </Button>
            {step < steps.length - 1 && (
              <Button type="button" onClick={next}>
                Next <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => addToast({ title: 'Draft saving unavailable', description: 'Draft saving is not yet implemented. Please complete the form and submit.', variant: 'warning' })}
            >
              <Save className="h-4 w-4 mr-2" /> Save Draft
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPreviewOpen(true)}
            >
              <Eye className="h-4 w-4 mr-2" /> Preview
            </Button>
            {isEdit || step === steps.length - 1 ? (
              <Button type="submit"><Send className="h-4 w-4 mr-2" /> {mode === 'add' ? 'Submit' : 'Update'}</Button>
            ) : null}
          </div>
        </div>
      </form>
      <Dialog open={confirmFeeChangeOpen} onOpenChange={setConfirmFeeChangeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change locked fees?</DialogTitle>
            <DialogDescription>Changing these fees overrides the selected university package for this student.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmFeeChangeOpen(false)}>Cancel</Button>
            <Button type="button" onClick={() => { setFeesUnlocked(true); setConfirmFeeChangeOpen(false) }}>Continue</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={confirmFeeSaveOpen} onOpenChange={setConfirmFeeSaveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save fee changes?</DialogTitle>
            <DialogDescription>These modified fees will replace the package amounts for this student.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmFeeSaveOpen(false)}>Cancel</Button>
            <Button type="button" onClick={() => { setFeesUnlocked(false); setConfirmFeeSaveOpen(false) }}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Preview Dialog */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Eye className="h-5 w-5 text-primary" /> Student Profile Preview
            </DialogTitle>
            <DialogDescription>
              Review all entered student information before submitting.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-2">
            {/* Header Badge */}
            <div className="p-4 bg-muted/40 rounded-lg border flex flex-col sm:flex-row justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold">{watch('name') || 'Unnamed Student'}</h3>
                <p className="text-xs text-muted-foreground font-mono mt-0.5">
                  SDM ID: {watch('sdmId') ? formatSdmForSubmit(watch('sdmId')) : 'Not set'}
                </p>
              </div>
              <div className="text-left sm:text-right">
                <span className="text-xs font-semibold px-2.5 py-1 bg-primary/10 text-primary rounded-full">
                  {watch('session') || 'Session Pending'}
                </span>
                <p className="text-xs text-muted-foreground mt-1">{watch('course') || 'MBBS'}</p>
              </div>
            </div>

            {/* Personal Details */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground border-b pb-1">Personal Details</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div><span className="text-muted-foreground">Full Name:</span> <span className="font-medium">{displayText(watch('name'))}</span></div>
                <div><span className="text-muted-foreground">Email:</span> <span className="font-medium">{displayText(watch('email'))}</span></div>
                <div><span className="text-muted-foreground">Phone:</span> <span className="font-medium">{displayText(watch('phone'))}</span></div>
                <div><span className="text-muted-foreground">Passport Number:</span> <span className="font-medium font-mono">{displayText(watch('passportNumber'))}</span></div>
                <div><span className="text-muted-foreground">State / City:</span> <span className="font-medium">{displayText([watch('city'), watch('state')].filter(Boolean).join(', '))}</span></div>
                <div><span className="text-muted-foreground">PIN Code:</span> <span className="font-medium">{displayText(watch('pinCode'))}</span></div>
                <div className="sm:col-span-2"><span className="text-muted-foreground">Address:</span> <span className="font-medium">{displayText(watch('address'))}</span></div>
              </div>
            </div>

            {/* Parents Information */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground border-b pb-1">Parents Information</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div><span className="text-muted-foreground">Father's Name:</span> <span className="font-medium">{displayText(watch('fatherName'))}</span></div>
                <div><span className="text-muted-foreground">Father's Phone:</span> <span className="font-medium">{displayText(watch('fatherPhone'))}</span></div>
                <div><span className="text-muted-foreground">Father's Email:</span> <span className="font-medium">{displayText(watch('fatherEmail'))}</span></div>
                <div className="hidden sm:block"></div>
                <div><span className="text-muted-foreground">Mother's Name:</span> <span className="font-medium">{displayText(watch('motherName'))}</span></div>
                <div><span className="text-muted-foreground">Mother's Phone:</span> <span className="font-medium">{displayText(watch('motherPhone'))}</span></div>
                <div><span className="text-muted-foreground">Mother's Email:</span> <span className="font-medium">{displayText(watch('motherEmail'))}</span></div>
              </div>
            </div>

            {/* Admission Details */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground border-b pb-1">Admission Details</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div><span className="text-muted-foreground">Country:</span> <span className="font-medium">{displayText(watch('country'))}</span></div>
                <div><span className="text-muted-foreground">University:</span> <span className="font-medium">{displayText(watch('university'))}</span></div>
                <div><span className="text-muted-foreground">Admission Session:</span> <span className="font-medium">{displayText(watch('session'))}</span></div>
                <div><span className="text-muted-foreground">Admission Type:</span> <span className="font-medium capitalize">{displayText(watch('admissionType'))}</span></div>
                <div><span className="text-muted-foreground">Package Type:</span> <span className="font-medium capitalize">{displayText(watch('packageType'))}</span></div>
                <div><span className="text-muted-foreground">Branch / Counsellor:</span> <span className="font-medium">{watch('branchName')} {watch('agentName') ? `(${watch('agentName')})` : ''}</span></div>
              </div>
            </div>

            {/* Fee Package Summary */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground border-b pb-1">Fee Package Summary</h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm bg-muted/20 p-3 rounded-lg border">
                <div><span className="text-xs text-muted-foreground block">Tuition Fee</span><span className="font-medium">{watch('academicFee') || '—'}</span></div>
                <div><span className="text-xs text-muted-foreground block">Hostel Fee</span><span className="font-medium">{watch('hostelFee') || '—'}</span></div>
                <div><span className="text-xs text-muted-foreground block">Medical Insurance</span><span className="font-medium">{watch('medicalInsurance') || '—'}</span></div>
                <div><span className="text-xs text-muted-foreground block">Admin</span><span className="font-medium">{watch('otac') || '—'}</span></div>
                <div><span className="text-xs text-muted-foreground block">Mess Charges</span><span className="font-medium">{watch('messCharges') || '—'}</span></div>
                <div><span className="text-xs text-muted-foreground block">Admin Charges</span><span className="font-medium">{watch('adminCharge') || '—'}</span></div>
                <div className="col-span-2 sm:col-span-3 border-t pt-2 font-bold flex justify-between">
                  <span>Total Package Amount:</span>
                  <span className="text-primary">{watch('packageTotal') || '—'}</span>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="flex flex-col sm:flex-row gap-2">
            <Button type="button" variant="outline" onClick={() => setPreviewOpen(false)}>Close Preview</Button>
            <Button type="button" onClick={() => {
              setPreviewOpen(false)
              handleSubmit(submitForm, onInvalid)()
            }}>
              <Send className="h-4 w-4 mr-2" /> Confirm & {mode === 'add' ? 'Submit Student' : 'Update Student'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
