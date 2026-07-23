import { useEffect, useState, useMemo } from 'react'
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
import { useStudents } from '@/context/StudentContext'
import { cn } from '@/utils/cn'
import type { Student, University } from '@/types'
import type { ICity } from 'country-state-city'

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
  const { students } = useStudents()
  const { countries, branchCounsellors, addToast } = useApp()
  const steps = mode === 'add' ? ADD_STEPS : EDIT_STEPS
  const { register, handleSubmit, setValue, watch, trigger, formState: { errors } } = useForm({
    defaultValues: {
      name: defaultValues?.name ?? '',
      email: defaultValues?.email ?? '',
      phone: defaultValues?.phone ?? '',
      sdmId: defaultValues?.sdmId ? defaultValues.sdmId.replace(/^rus-sdm-/i, '') : '',
      passportNumber: defaultValues?.passportNumber ?? '',
      address: defaultValues?.address ?? '',
      state: defaultValues?.state ?? '',
      city: defaultValues?.city ?? '',
      pinCode: defaultValues?.pinCode ?? '',
      country: defaultValues?.universityId
        ? universities.find(u => u.id === defaultValues.universityId || u.name === defaultValues.university)?.location ?? ''
        : '',
      university: defaultValues?.universityId ?? '',
      course: defaultValues?.course ?? 'MBBS',
      session: defaultValues?.sessionId ?? '',
      admissionType: defaultValues?.admissionType ?? '',
      packageType: defaultValues?.packageType ?? '',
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

  useEffect(() => {
    register('state', { required: 'State is required' })
    register('city', { required: 'City is required' })
    register('country', { required: 'Country is required' })
    register('university', { required: 'University is required' })
    register('session', { required: 'Admission session is required' })
    register('admissionType', { required: 'Admission type is required' })
    register('packageType', { required: 'Package type is required' })
    register('enrollmentYearOfStudy', { required: 'Enrollment year of study is required' })
    register('branchName', { required: 'Branch name is required' })
    register('agentName', { required: 'Agent name is required' })
  }, [register])

  const calculatedCurrentYear = useMemo(() => {
    if (!selectedSessionId) return selectedEnrollmentYear

    const sessionObj = sessionList.find((s) => s.id === selectedSessionId)
    if (!sessionObj) return selectedEnrollmentYear

    const startYear = sessionObj.startYear
    const today = new Date()
    const currentYear = today.getFullYear()
    
    // Check if today is after August 1st of currentYear
    const isAfterAug1 = today.getMonth() > 7 || (today.getMonth() === 7 && today.getDate() >= 1)
    
    const yearsElapsed = isAfterAug1 ? (currentYear - startYear) : (currentYear - startYear - 1)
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

    if (selectedPackageType === 'one-time') {
      setValue('academicFee', 'Included in package')
      setValue('hostelFee', 'Included in package')
      setValue('medicalInsurance', 'Included in package')
      setValue('otac', 'Included in package')
      setValue('messCharges', 'Included in package')
      setValue('adminCharge', 'Included in package')
      setValue('packageTotal', formatTotal(university.grandTotal))
    } else {
      const yearOne = university.years[0]
      const tuition = typeof yearOne.tuitionFee === 'number'
        ? formatAmount(yearOne.tuitionFee, 'USD')
        : formatTotal(yearOne.tuitionFee ?? { rub: yearOne.tuitionFeeRub })
      setValue('academicFee', tuition)
      setValue('hostelFee', yearOne.hostelFee ?? formatAmount(yearOne.hostelFeeRub, 'RUB'))
      setValue('medicalInsurance', yearOne.medicalInsurance ?? formatAmount(yearOne.medicalInsuranceRub, 'RUB'))
      setValue('otac', formatAmount(yearOne.otherChargesRub, 'RUB'))
      setValue('messCharges', typeof yearOne.messFee === 'number' ? formatAmount(yearOne.messFee, 'USD') : yearOne.messFee)
      setValue('adminCharge', formatAmount(yearOne.adminCharge, 'USD'))
      setValue('packageTotal', formatTotal(yearOne.totalFee))
    }
    setFeesUnlocked(false)
  }, [selectedUniversityId, selectedPackageType, setValue, universities])

  const countriesList = countries

  const branchNames = useMemo(() => {
    return [...Object.keys(branchCounsellors), 'Accociate'].sort()
  }, [branchCounsellors])

  const filteredUniversities = useMemo(() => {
    if (!selectedCountry) return []
    return universities.filter((u) => u.location.toLowerCase() === selectedCountry.toLowerCase())
  }, [selectedCountry, universities])

  useEffect(() => {
    if (selectedCountry) {
      const currentUni = universities.find((u) => u.id === selectedUniversityId)
      if (currentUni && currentUni.location.toLowerCase() !== selectedCountry.toLowerCase()) {
        setValue('university', '')
      }
    } else {
      setValue('university', '')
    }
  }, [selectedCountry, setValue, universities, selectedUniversityId])

  useEffect(() => {
    if (selectedAdmissionType === 'fresh') {
      setValue('enrollmentYearOfStudy', 1, { shouldValidate: true })
    }
  }, [selectedAdmissionType, setValue])

  useEffect(() => {
    setValue('agentName', '')
  }, [selectedBranch, setValue])

  const next = async () => {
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
    } else if (step === 3 && mode === 'edit') {
      fieldsToValidate = ['hostelBlock', 'hostelRoom']
    } else if (step === 4 && mode === 'edit') {
      fieldsToValidate = ['guardianName', 'guardianPhone', 'guardianRelation']
    }

    const isValid = await trigger(fieldsToValidate)
    if (isValid) {
      setStep((s) => Math.min(s + 1, steps.length - 1))
    }
  }
  const prev = () => setStep((s) => Math.max(s - 1, 0))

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

      <form onSubmit={handleSubmit((data) => {
        const formattedData = {
          ...data,
          sdmId: data.sdmId ? (data.sdmId.startsWith('rus-sdm-') ? data.sdmId : `rus-sdm-${data.sdmId}`) : ''
        }
        onSubmit(formattedData)
      })}>
        {step === 0 && (
          <Card>
            <CardHeader><CardTitle>Personal Details</CardTitle><CardDescription>Basic student information</CardDescription></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Full Name</Label>
                <Input
                  {...register('name', {
                    required: 'Full name is required',
                    minLength: { value: 2, message: 'Full name must be at least 2 characters' },
                    pattern: { value: /^[a-zA-Z\s'.]+$/, message: 'Full name can only contain letters and spaces' }
                  })}
                  placeholder="Enter full name"
                />
                {errors.name && <p className="text-[11px] text-destructive mt-0.5">{errors.name.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input
                  type="email"
                  {...register('email', {
                    required: 'Email is required',
                    pattern: { value: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/i, message: 'Invalid email address format' }
                  })}
                  placeholder="student@sdm.ac.in"
                />
                {errors.email && <p className="text-[11px] text-destructive mt-0.5">{errors.email.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>Phone</Label>
                <Input
                  {...register('phone', {
                    required: 'Phone number is required',
                    pattern: { value: /^\+?[0-9]{10,15}$/, message: 'Invalid phone number (10-15 digits)' }
                  })}
                  placeholder="+91 XXXXX XXXXX"
                />
                {errors.phone && <p className="text-[11px] text-destructive mt-0.5">{errors.phone.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>SDM ID</Label>
                <div className="flex rounded-md shadow-sm max-w-[220px]">
                  <span className="inline-flex items-center rounded-l-md border border-r-0 border-input bg-muted px-2.5 text-xs font-mono text-muted-foreground select-none whitespace-nowrap shrink-0">
                    rus-sdm-
                  </span>
                  <Input
                    className="rounded-l-none font-mono"
                    maxLength={7}
                    {...register('sdmId', {
                      required: 'SDM ID is required',
                      maxLength: { value: 7, message: 'SDM ID cannot exceed 7 digits' },
                      pattern: {
                        value: /^[a-zA-Z0-9_-]+$/,
                        message: 'SDM ID can only contain letters, numbers, hyphens, and underscores'
                      },
                      onChange: (e) => {
                        e.target.value = e.target.value.slice(0, 7)
                      },
                      validate: (value) => {
                        const fullSdmId = `rus-sdm-${value}`
                        if (mode === 'add') {
                          const exists = students.some((s) => s.sdmId.toLowerCase() === fullSdmId.toLowerCase())
                          if (exists) return 'This SDM ID is already assigned to another student'
                        } else {
                          const exists = students.some((s) => s.id !== defaultValues?.id && s.sdmId.toLowerCase() === fullSdmId.toLowerCase())
                          if (exists) return 'This SDM ID is already assigned to another student'
                        }
                        return true
                      }
                    })}
                    placeholder="12345"
                  />
                </div>
                {errors.sdmId && <p className="text-[11px] text-destructive mt-0.5">{errors.sdmId.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>Passport Number</Label>
                <Input
                  {...register('passportNumber', {
                    required: 'Passport number is required',
                    pattern: { value: /^[a-zA-Z0-9]{6,12}$/, message: 'Passport number must be 6-12 alphanumeric characters' }
                  })}
                  placeholder="Enter passport number"
                />
                {errors.passportNumber && <p className="text-[11px] text-destructive mt-0.5">{errors.passportNumber.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>State</Label>
                <Select value={selectedState} onValueChange={(v) => { setValue('state', v, { shouldValidate: true }); setValue('city', '') }}>
                  <SelectTrigger><SelectValue placeholder="Select state" /></SelectTrigger>
                  <SelectContent>{INDIAN_STATES.map((state) => <SelectItem key={state} value={state}>{state}</SelectItem>)}</SelectContent>
                </Select>
                {errors.state && <p className="text-[11px] text-destructive mt-0.5">{errors.state.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>City</Label>
                <Select value={watch('city')} onValueChange={(v) => setValue('city', v, { shouldValidate: true })} disabled={!selectedState || cities.length === 0}>
                  <SelectTrigger><SelectValue placeholder="Select city" /></SelectTrigger>
                  <SelectContent>{cities.map((city) => <SelectItem key={`${city.stateCode}-${city.name}`} value={city.name}>{city.name}</SelectItem>)}</SelectContent>
                </Select>
                {errors.city && <p className="text-[11px] text-destructive mt-0.5">{errors.city.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>PIN Code</Label>
                <Input
                  inputMode="numeric"
                  maxLength={6}
                  {...register('pinCode', {
                    required: 'PIN code is required',
                    pattern: { value: /^\d{6}$/, message: 'PIN code must be exactly 6 digits' },
                    onChange: (e) => {
                      e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6)
                    }
                  })}
                  placeholder="Enter 6-digit PIN code"
                />
                {errors.pinCode && <p className="text-[11px] text-destructive mt-0.5">{errors.pinCode.message}</p>}
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Residential Address</Label>
                <Textarea
                  {...register('address', {
                    required: 'Residential address is required',
                    minLength: { value: 5, message: 'Address must be at least 5 characters' }
                  })}
                  placeholder="Enter residential address"
                />
                {errors.address && <p className="text-[11px] text-destructive mt-0.5">{errors.address.message}</p>}
              </div>
              <div className="grid gap-4 sm:col-span-2 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label>Father's Name</Label>
                  <Input
                    {...register('fatherName', {
                      required: "Father's name is required",
                      minLength: { value: 2, message: "Father's name must be at least 2 characters" },
                      pattern: { value: /^[a-zA-Z\s'.]+$/, message: "Father's name can only contain letters and spaces" }
                    })}
                    placeholder="Enter father's name"
                  />
                  {errors.fatherName && <p className="text-[11px] text-destructive mt-0.5">{errors.fatherName.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label>Father's Contact Number</Label>
                  <Input
                    {...register('fatherPhone', {
                      required: "Father's contact number is required",
                      pattern: { value: /^\+?[0-9]{10,15}$/, message: 'Invalid phone number (10-15 digits)' }
                    })}
                    placeholder="+91 XXXXX XXXXX"
                  />
                  {errors.fatherPhone && <p className="text-[11px] text-destructive mt-0.5">{errors.fatherPhone.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label>Father's Email</Label>
                  <Input
                    type="email"
                    {...register('fatherEmail', {
                      required: "Father's email is required",
                      pattern: { value: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/i, message: 'Invalid email address' }
                    })}
                    placeholder="father@example.com"
                  />
                  {errors.fatherEmail && <p className="text-[11px] text-destructive mt-0.5">{errors.fatherEmail.message}</p>}
                </div>
              </div>
              <div className="grid gap-4 sm:col-span-2 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label>Mother's Name</Label>
                  <Input
                    {...register('motherName', {
                      required: "Mother's name is required",
                      minLength: { value: 2, message: "Mother's name must be at least 2 characters" },
                      pattern: { value: /^[a-zA-Z\s'.]+$/, message: "Mother's name can only contain letters and spaces" }
                    })}
                    placeholder="Enter mother's name"
                  />
                  {errors.motherName && <p className="text-[11px] text-destructive mt-0.5">{errors.motherName.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label>Mother's Contact Number</Label>
                  <Input
                    {...register('motherPhone', {
                      required: "Mother's contact number is required",
                      pattern: { value: /^\+?[0-9]{10,15}$/, message: 'Invalid phone number (10-15 digits)' }
                    })}
                    placeholder="+91 XXXXX XXXXX"
                  />
                  {errors.motherPhone && <p className="text-[11px] text-destructive mt-0.5">{errors.motherPhone.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label>Mother's Email</Label>
                  <Input
                    type="email"
                    {...register('motherEmail', {
                      required: "Mother's email is required",
                      pattern: { value: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/i, message: 'Invalid email address' }
                    })}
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
                <Select value={selectedCountry} onValueChange={(v) => setValue('country', v, { shouldValidate: true })}>
                  <SelectTrigger><SelectValue placeholder="Select country" /></SelectTrigger>
                  <SelectContent>
                    {countriesList.map((country: string) => <SelectItem key={country} value={country}>{country}</SelectItem>)}
                  </SelectContent>
                </Select>
                {errors.country && <p className="text-[11px] text-destructive mt-0.5">{errors.country.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>University</Label>
                <Select
                  value={watch('university')}
                  onValueChange={(v) => setValue('university', v, { shouldValidate: true })}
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
                <Select value={watch('session')} onValueChange={(v) => setValue('session', v, { shouldValidate: true })}>
                  <SelectTrigger><SelectValue placeholder="Select session" /></SelectTrigger>
                  <SelectContent>{[...sessionList].sort((a, b) => b.startYear - a.startYear).map((s) => <SelectItem key={s.id} value={s.id}>{s.name} ({s.endYear - s.startYear}-year batch)</SelectItem>)}</SelectContent>
                </Select>
                {errors.session && <p className="text-[11px] text-destructive mt-0.5">{errors.session.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>Admission Type</Label>
                <Select value={watch('admissionType')} onValueChange={(v) => setValue('admissionType', v, { shouldValidate: true })}>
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
                <Select value={watch('packageType')} onValueChange={(v) => setValue('packageType', v, { shouldValidate: true })}>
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
                  disabled={selectedAdmissionType === 'fresh'}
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
                  Automatically advances on August 1st based on admission session.
                </p>
              </div>
              <div className="space-y-2">
                <Label>Branch Name</Label>
                <Select value={selectedBranch} onValueChange={(v) => setValue('branchName', v, { shouldValidate: true })}>
                  <SelectTrigger><SelectValue placeholder="Select branch" /></SelectTrigger>
                  <SelectContent>
                    {branchNames.map((branch: string) => <SelectItem key={branch} value={branch}>{branch}</SelectItem>)}
                  </SelectContent>
                </Select>
                {errors.branchName && <p className="text-[11px] text-destructive mt-0.5">{errors.branchName.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>Agent Name</Label>
                {selectedBranch === 'Accociate' ? (
                  <Input
                    {...register('agentName', { required: 'Agent name is required' })}
                    placeholder="Enter agent name"
                  />
                ) : (
                  <Select
                    value={watch('agentName')}
                    onValueChange={(v) => setValue('agentName', v, { shouldValidate: true })}
                    disabled={!selectedBranch}
                  >
                    <SelectTrigger><SelectValue placeholder={selectedBranch ? "Select agent" : "Select a branch first"} /></SelectTrigger>
                    <SelectContent>
                      {(branchCounsellors[selectedBranch] || []).map((agent: string) => (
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
                  <div className="space-y-2"><Label>OTAC</Label><Input readOnly={!feesUnlocked} {...register('otac')} /></div>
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
                <Input {...register('hostelBlock', { required: 'Hostel block is required' })} placeholder="Block A" />
                {errors.hostelBlock && <p className="text-[11px] text-destructive mt-0.5">{errors.hostelBlock.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>Room Number</Label>
                <Input {...register('hostelRoom', { required: 'Room number is required' })} placeholder="A-101" />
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
                <Input {...register('guardianName', { required: 'Guardian name is required' })} />
                {errors.guardianName && <p className="text-[11px] text-destructive mt-0.5">{errors.guardianName.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>Relation</Label>
                <Input {...register('guardianRelation', { required: 'Relation is required' })} placeholder="Father / Mother" />
                {errors.guardianRelation && <p className="text-[11px] text-destructive mt-0.5">{errors.guardianRelation.message}</p>}
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Guardian Phone</Label>
                <Input {...register('guardianPhone', { required: 'Guardian phone is required', pattern: { value: /^\+?[0-9]{10,15}$/, message: 'Invalid phone number (10-15 digits)' } })} />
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
              onClick={() => addToast({ title: 'Draft Saved', description: 'Student form progress has been saved as draft.', variant: 'info' })}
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
            {step === steps.length - 1 && (
              <Button type="submit"><Send className="h-4 w-4 mr-2" /> {mode === 'add' ? 'Submit' : 'Update'}</Button>
            )}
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
                  SDM ID: {watch('sdmId') ? (watch('sdmId').startsWith('rus-sdm-') ? watch('sdmId') : `rus-sdm-${watch('sdmId')}`) : 'Not set'}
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
                <div><span className="text-muted-foreground">Full Name:</span> <span className="font-medium">{watch('name') || '—'}</span></div>
                <div><span className="text-muted-foreground">Email:</span> <span className="font-medium">{watch('email') || '—'}</span></div>
                <div><span className="text-muted-foreground">Phone:</span> <span className="font-medium">{watch('phone') || '—'}</span></div>
                <div><span className="text-muted-foreground">Passport Number:</span> <span className="font-medium font-mono">{watch('passportNumber') || '—'}</span></div>
                <div><span className="text-muted-foreground">State / City:</span> <span className="font-medium">{[watch('city'), watch('state')].filter(Boolean).join(', ') || '—'}</span></div>
                <div><span className="text-muted-foreground">PIN Code:</span> <span className="font-medium">{watch('pinCode') || '—'}</span></div>
                <div className="sm:col-span-2"><span className="text-muted-foreground">Address:</span> <span className="font-medium">{watch('address') || '—'}</span></div>
              </div>
            </div>

            {/* Parents Information */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground border-b pb-1">Parents Information</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div><span className="text-muted-foreground">Father's Name:</span> <span className="font-medium">{watch('fatherName') || '—'}</span></div>
                <div><span className="text-muted-foreground">Father's Phone:</span> <span className="font-medium">{watch('fatherPhone') || '—'}</span></div>
                <div><span className="text-muted-foreground">Father's Email:</span> <span className="font-medium">{watch('fatherEmail') || '—'}</span></div>
                <div className="hidden sm:block"></div>
                <div><span className="text-muted-foreground">Mother's Name:</span> <span className="font-medium">{watch('motherName') || '—'}</span></div>
                <div><span className="text-muted-foreground">Mother's Phone:</span> <span className="font-medium">{watch('motherPhone') || '—'}</span></div>
                <div><span className="text-muted-foreground">Mother's Email:</span> <span className="font-medium">{watch('motherEmail') || '—'}</span></div>
              </div>
            </div>

            {/* Admission Details */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground border-b pb-1">Admission Details</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div><span className="text-muted-foreground">Country:</span> <span className="font-medium">{watch('country') || '—'}</span></div>
                <div><span className="text-muted-foreground">University:</span> <span className="font-medium">{watch('university') || '—'}</span></div>
                <div><span className="text-muted-foreground">Admission Session:</span> <span className="font-medium">{watch('session') || '—'}</span></div>
                <div><span className="text-muted-foreground">Admission Type:</span> <span className="font-medium capitalize">{watch('admissionType') || '—'}</span></div>
                <div><span className="text-muted-foreground">Package Type:</span> <span className="font-medium capitalize">{watch('packageType') || '—'}</span></div>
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
                <div><span className="text-xs text-muted-foreground block">OTAC</span><span className="font-medium">{watch('otac') || '—'}</span></div>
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
              handleSubmit((data) => {
                const formattedData = {
                  ...data,
                  sdmId: data.sdmId ? (data.sdmId.startsWith('rus-sdm-') ? data.sdmId : `rus-sdm-${data.sdmId}`) : ''
                }
                onSubmit(formattedData)
              })()
            }}>
              <Send className="h-4 w-4 mr-2" /> Confirm & {mode === 'add' ? 'Submit Student' : 'Update Student'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
