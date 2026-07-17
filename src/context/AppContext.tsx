import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { UserRole, FeeClearanceRequest, Student } from '@/types'
import { students } from '@/data/mockData'

interface Toast {
  id: string
  title: string
  description?: string
  variant?: 'default' | 'success' | 'error' | 'warning' | 'info'
}

interface AppContextType {
  role: UserRole | null
  setRole: (role: UserRole | null) => void
  activeStudent: Student | null
  setActiveStudent: (student: Student | null) => void
  toasts: Toast[]
  addToast: (toast: Omit<Toast, 'id'>) => void
  removeToast: (id: string) => void
  sidebarOpen: boolean
  setSidebarOpen: (open: boolean) => void

  // Configurations
  countries: string[]
  branchCounsellors: Record<string, string[]>
  addCountry: (country: string) => void
  removeCountry: (country: string) => void
  addBranch: (branch: string) => void
  removeBranch: (branch: string) => void
  addCounsellor: (branch: string, name: string) => void
  removeCounsellor: (branch: string, name: string) => void
  shiftCounsellor: (fromBranch: string, toBranch: string, name: string) => void

  // Clearance section
  clearanceRequests: FeeClearanceRequest[]
  addClearanceRequest: (req: Omit<FeeClearanceRequest, 'id' | 'requestDate' | 'status'>) => void
  processClearanceRequest: (id: string, exchangeRate: number, status: 'approved' | 'rejected') => void
}

const STORAGE_COUNTRIES = 'feeflow-countries'
const STORAGE_BRANCHES = 'feeflow-branches'
const STORAGE_CLEARANCES = 'feeflow-clearance-requests'

const INITIAL_COUNTRIES = [
  'Armenia',
  'Bangladesh',
  'Caribbean',
  'Georgia',
  'Kyrgyzstan',
  'Not Decided',
  'Russia',
  'Uzbekistan'
]

const INITIAL_BRANCH_COUNSELLORS: Record<string, string[]> = {
  Ahmedabad: ['Hitakshi Sangani', 'Vaniya Ashok P.'],
  Aurangabad: ['Rupali Saurabh Bhonde', 'Vinita Mahendra Khandekar', 'Yogesh Khandagle'],
  Bangalore: ['Chandrika', 'Keerthi R P', 'Zeba kausar'],
  Bhopal: ['ALVEENA KHAN', 'MAHFOOJ KHAN', 'Saif Siddiqui', 'Vaishali Patil'],
  'Delhi CP': ['Beena Devi', 'Danish Aftab', 'Manish Singh', 'Mohammad Syed', 'Mohd. Rizwan', 'Sapna', 'Shailendra Kumar Shukla'],
  Guwahati: ['Bulan Singh', 'Jahangir Alam', 'Shivani Thapa'],
  Hyderabad: ['Sathu Ragini', 'Sonali', 'Vaishnavi Thurimella'],
  Indore: ['Aadarsh Yadav', 'Anisha Chourasiya', 'Ayaz Khan', 'Monika Jhala'],
  Jaipur: ['Deeya', 'Ravina Gurjar', 'Ujjwala Kumari'],
  Kanpur: ['Abhishek Shukla', 'Ayush', 'Jatan Shrivastav', 'Kanishka Singh', 'Nilesh Sahu', 'Rahat Parveen', 'Somya Mishra'],
  Kolkata: ['Barsha Das', 'Firoz Mondal', 'Plaban Hazra'],
  Kota: ['Azra Ali', 'Kunal Mehra', 'Vaishnavi Soni'],
  'LAU International Team': ['Pranshu Tripathi'],
  'LAU Team': ['Karuna Pratap', 'Khushboo rana', 'shefali'],
  Latur: ['Shruti Benjarge', 'Tejaswini Alapure'],
  Mumbai: ['Shashi Viney Kumar', 'Shefali Dharmesh Sharma', 'Shubhangi Kharait'],
  'OSD Team': ['Abhishek Sonkar', 'Arvind Gautam', 'RAHUL BISHNOI', 'Surbhi Gupta Julka'],
  Partner: ['Anam iqbal', 'Nitesh Pandey', 'Rishav Kumar Singh', 'Sakshi Gupta'],
  Patna: ['Bhashkar Kumar Mishra', 'Chandan Rai', 'Rakhi Thakur'],
  Pune: ['Pratiksha Honmale'],
  Raipur: ['Bhavna Soni', 'Kajal Shrivas', 'manveerpal'],
  'RCSC Team': ['ARPIT SONKAR', 'Anchal Batra', 'Anshul Singh', 'Anuj Sahu', 'KRISHN KUMAR PAL', 'Krishan Mohan Pandey', 'Pramita Dargan', 'Priyanka Rathod', 'Ruchi Nigam', 'Tarunesh Choudhary', 'rahul singh verma'],
  Trivandrum: ['Rasiya Yusuf', 'km midhun'],
  Vizag: ['Hanoc chinta', 'Panigrahi Charitha', 'Y.Avinash']
}

const INITIAL_CLEARANCE_REQUESTS: FeeClearanceRequest[] = [
  {
    id: 'req-1',
    studentId: 'student-1',
    studentName: 'Aarav Sharma',
    sdmId: 'rus-sdm-10023',
    feeType: 'Tuition Fee',
    amount: 5000,
    currency: 'USD',
    requestDate: '2026-07-10T10:00:00Z',
    status: 'pending'
  },
  {
    id: 'req-2',
    studentId: 'student-2',
    studentName: 'Priya Patel',
    sdmId: 'rus-sdm-10045',
    feeType: 'Hostel Fee',
    amount: 1500,
    currency: 'USD',
    requestDate: '2026-07-12T14:30:00Z',
    status: 'pending'
  },
  {
    id: 'req-3',
    studentId: 'student-3',
    studentName: 'Rahul Kumar',
    sdmId: 'rus-sdm-10061',
    feeType: 'Hostel Fee',
    amount: 500,
    currency: 'USD',
    requestDate: '2026-07-14T09:15:00Z',
    status: 'pending'
  }
]

const AppContext = createContext<AppContextType | undefined>(undefined)

export function AppProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<UserRole | null>(() => {
    return localStorage.getItem('feeflow-role') as UserRole | null
  })
  const [activeStudent, setActiveStudent] = useState<Student | null>(() => {
    const val = localStorage.getItem('feeflow-active-student')
    if (val) {
      const parsed = JSON.parse(val) as Student
      // Query by sdmId in the fresh static list to resolve references correctly
      const fresh = students.find((s) => s.sdmId === parsed.sdmId)
      return fresh || null
    }
    return null
  })
  const [toasts, setToasts] = useState<Toast[]>([])
  const [sidebarOpen, setSidebarOpen] = useState(false)

  // Portal data states
  const [countries, setCountries] = useState<string[]>(() => {
    const val = localStorage.getItem(STORAGE_COUNTRIES)
    return val ? (JSON.parse(val) as string[]) : INITIAL_COUNTRIES
  })

  const [branchCounsellors, setBranchCounsellors] = useState<Record<string, string[]>>(() => {
    const val = localStorage.getItem(STORAGE_BRANCHES)
    return val ? (JSON.parse(val) as Record<string, string[]>) : INITIAL_BRANCH_COUNSELLORS
  })

  const [clearanceRequests, setClearanceRequests] = useState<FeeClearanceRequest[]>(() => {
    const val = localStorage.getItem(STORAGE_CLEARANCES)
    if (val) {
      const parsed = JSON.parse(val) as FeeClearanceRequest[]
      if (parsed.some((r) => r.currency === 'RUB' || r.amount === 90000)) {
        return INITIAL_CLEARANCE_REQUESTS
      }
      return parsed
    }
    return INITIAL_CLEARANCE_REQUESTS
  })

  // Sync with storage
  useEffect(() => {
    if (role) {
      localStorage.setItem('feeflow-role', role)
    } else {
      localStorage.removeItem('feeflow-role')
    }
  }, [role])

  useEffect(() => {
    if (activeStudent) {
      localStorage.setItem('feeflow-active-student', JSON.stringify(activeStudent))
    } else {
      localStorage.removeItem('feeflow-active-student')
    }
  }, [activeStudent])

  useEffect(() => {
    localStorage.setItem(STORAGE_COUNTRIES, JSON.stringify(countries))
  }, [countries])

  useEffect(() => {
    localStorage.setItem(STORAGE_BRANCHES, JSON.stringify(branchCounsellors))
  }, [branchCounsellors])

  useEffect(() => {
    localStorage.setItem(STORAGE_CLEARANCES, JSON.stringify(clearanceRequests))
  }, [clearanceRequests])

  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === STORAGE_CLEARANCES && e.newValue) {
        setClearanceRequests(JSON.parse(e.newValue) as FeeClearanceRequest[])
      }
      if (e.key === 'feeflow-active-student' && e.newValue) {
        const parsed = JSON.parse(e.newValue) as Student
        const fresh = students.find((s) => s.sdmId === parsed.sdmId)
        if (fresh) setActiveStudent(fresh)
      }
      if (e.key === 'feeflow-role' && e.newValue) {
        setRole(e.newValue as UserRole)
      }
    }
    window.addEventListener('storage', handleStorageChange)
    return () => window.removeEventListener('storage', handleStorageChange)
  }, [])

  const addToast = (toast: Omit<Toast, 'id'>) => {
    const id = Math.random().toString(36).slice(2)
    setToasts((prev) => [...prev, { ...toast, id }])
    setTimeout(() => removeToast(id), 4000)
  }

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }

  // Country actions
  const addCountry = (country: string) => {
    setCountries((curr) => [...curr, country].sort())
    addToast({ title: 'Country Added', description: `Successfully added ${country} to registry.`, variant: 'success' })
  }

  const removeCountry = (country: string) => {
    setCountries((curr) => curr.filter((c) => c !== country))
    addToast({ title: 'Country Removed', description: `Removed ${country} from registry.`, variant: 'success' })
  }

  // Branch actions
  const addBranch = (branch: string) => {
    setBranchCounsellors((curr) => ({ ...curr, [branch]: [] }))
    addToast({ title: 'Branch Created', description: `Successfully created ${branch} branch.`, variant: 'success' })
  }

  const removeBranch = (branch: string) => {
    setBranchCounsellors((curr) => {
      const copy = { ...curr }
      delete copy[branch]
      return copy
    })
    addToast({ title: 'Branch Removed', description: `Successfully deleted ${branch} branch.`, variant: 'success' })
  }

  // Counsellor actions
  const addCounsellor = (branch: string, name: string) => {
    setBranchCounsellors((curr) => ({
      ...curr,
      [branch]: [...(curr[branch] || []), name].sort()
    }))
    addToast({ title: 'Counsellor Added', description: `Assigned ${name} to ${branch} branch.`, variant: 'success' })
  }

  const removeCounsellor = (branch: string, name: string) => {
    setBranchCounsellors((curr) => ({
      ...curr,
      [branch]: (curr[branch] || []).filter((c) => c !== name)
    }))
    addToast({ title: 'Counsellor Removed', description: `Removed ${name} from ${branch} branch.`, variant: 'success' })
  }

  const shiftCounsellor = (fromBranch: string, toBranch: string, name: string) => {
    setBranchCounsellors((curr) => {
      const sourceList = (curr[fromBranch] || []).filter((c) => c !== name)
      const targetList = [...(curr[toBranch] || []), name].sort()
      return {
        ...curr,
        [fromBranch]: sourceList,
        [toBranch]: targetList
      }
    })
    addToast({ title: 'Counsellor Shifted', description: `Successfully moved ${name} to ${toBranch}.`, variant: 'success' })
  }

  // Clearance Actions
  const addClearanceRequest = (req: Omit<FeeClearanceRequest, 'id' | 'requestDate' | 'status'>) => {
    const newReq: FeeClearanceRequest = {
      ...req,
      id: `req-${Math.random().toString(36).slice(2)}`,
      requestDate: new Date().toISOString(),
      status: 'pending'
    }
    setClearanceRequests((curr) => [newReq, ...curr])
    addToast({ title: 'Clearance Request Submitted', description: 'Request is queued for admin approval.', variant: 'success' })
  }

  const processClearanceRequest = (id: string, exchangeRate: number, status: 'approved' | 'rejected') => {
    setClearanceRequests((curr) =>
      curr.map((r) => {
        if (r.id !== id) return r
        const inrAmount = status === 'approved' ? Math.round(r.amount * exchangeRate) : undefined
        return {
          ...r,
          status,
          exchangeRate,
          inrAmount,
          clearedDate: new Date().toISOString()
        }
      })
    )
    addToast({
      title: status === 'approved' ? 'Request Approved' : 'Request Rejected',
      description: status === 'approved'
        ? `Fee cleared. Rate: ${exchangeRate}. INR calculated.`
        : 'Request has been rejected.',
      variant: status === 'approved' ? 'success' : 'info'
    })
  }

  return (
    <AppContext.Provider
      value={{
        role,
        setRole,
        activeStudent,
        setActiveStudent,
        toasts,
        addToast,
        removeToast,
        sidebarOpen,
        setSidebarOpen,
        countries,
        branchCounsellors,
        addCountry,
        removeCountry,
        addBranch,
        removeBranch,
        addCounsellor,
        removeCounsellor,
        shiftCounsellor,
        clearanceRequests,
        addClearanceRequest,
        processClearanceRequest
      }}
    >
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
