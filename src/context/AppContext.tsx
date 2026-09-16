import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { UserRole, FeeClearanceRequest, Student, Activity, AuthUser } from '@/types'
import { apiRequest } from '@/utils/api'
import { isStudentRecordUpdateAction, notifyStudentRecordUpdated } from '@/utils/lastRecordUpdate'

interface Toast {
  id: string
  title: string
  description?: string
  variant?: 'default' | 'success' | 'error' | 'warning' | 'info'
}

interface AppContextType {
  role: UserRole | null
  setRole: (role: UserRole | null) => void
  currentUser: AuthUser | null
  setCurrentUser: (user: AuthUser | null) => void
  logout: () => void
  activeStudent: Student | null
  setActiveStudent: (student: Student | null) => void
  toasts: Toast[]
  addToast: (toast: Omit<Toast, 'id'>) => void
  removeToast: (id: string) => void
  sidebarOpen: boolean
  setSidebarOpen: (open: boolean) => void
  sidebarCollapsed: boolean
  setSidebarCollapsed: (collapsed: boolean) => void
  countries: string[]
  branchCounsellors: Record<string, string[]>
  addCountry: (country: string) => void
  removeCountry: (country: string) => void
  addBranch: (branch: string) => void
  removeBranch: (branch: string) => void
  addCounsellor: (branch: string, name: string) => void
  removeCounsellor: (branch: string, name: string) => void
  shiftCounsellor: (fromBranch: string, toBranch: string, name: string) => void
  clearanceRequests: FeeClearanceRequest[]
  addClearanceRequest: (req: Omit<FeeClearanceRequest, 'id' | 'requestDate' | 'status'>) => void
  processClearanceRequest: (id: string, exchangeRate: number, status: 'approved' | 'rejected') => void
  activities: Activity[]
  logActivity: (action: string, description: string, isExport?: boolean) => Promise<Activity | null>
  refreshPortalData: () => Promise<void>
}

const STORAGE_USER = 'feeflow-user'

const INITIAL_COUNTRIES = ['Guyana', 'Russia']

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
  Vizag: ['Hanoc chinta', 'Panigrahi Charitha', 'Y.Avinash'],
}

function mapClearance(doc: Record<string, unknown>): FeeClearanceRequest {
  return {
    id: String(doc._id || doc.id || ''),
    studentId: String(doc.studentId || ''),
    studentName: String(doc.studentName || ''),
    sdmId: String(doc.sdmId || ''),
    feeType: String(doc.feeType || doc.requestType || ''),
    amount: Number(doc.amount || 0),
    currency: (doc.currency as 'USD' | 'RUB') || 'USD',
    requestDate: String(doc.requestDate || doc.createdAt || new Date().toISOString()),
    status: (doc.status as FeeClearanceRequest['status']) || 'pending',
    exchangeRate: doc.exchangeRate ? Number(doc.exchangeRate) : undefined,
    inrAmount: doc.inrAmount ? Number(doc.inrAmount) : undefined,
    clearedDate: doc.clearedDate ? String(doc.clearedDate) : undefined,
  }
}

const AppContext = createContext<AppContextType | undefined>(undefined)

export function AppProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<UserRole | null>(() => localStorage.getItem('feeflow-role') as UserRole | null)
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => {
    const val = localStorage.getItem(STORAGE_USER)
    if (!val) return null
    try { return JSON.parse(val) as AuthUser } catch { return null }
  })
  const [activeStudent, setActiveStudent] = useState<Student | null>(() => {
    const val = localStorage.getItem('feeflow-active-student')
    if (!val) return null
    try { return JSON.parse(val) as Student } catch { return null }
  })
  const [toasts, setToasts] = useState<Toast[]>([])
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('feeflow-sidebar-collapsed') === '1'
    } catch {
      return false
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem('feeflow-sidebar-collapsed', sidebarCollapsed ? '1' : '0')
    } catch {
      /* ignore */
    }
  }, [sidebarCollapsed])
  const [countries, setCountries] = useState<string[]>(INITIAL_COUNTRIES)
  const [branchCounsellors, setBranchCounsellors] = useState<Record<string, string[]>>(INITIAL_BRANCH_COUNSELLORS)
  const [clearanceRequests, setClearanceRequests] = useState<FeeClearanceRequest[]>([])
  const [activitiesState, setActivitiesState] = useState<Activity[]>([])

  const persistSettings = async (nextCountries: string[], nextBranches: Record<string, string[]>) => {
    const token = localStorage.getItem('feeflow-token')
    if (!token) return
    try {
      await apiRequest('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({ countries: nextCountries, branches: nextBranches }),
      })
    } catch {
      // non-blocking
    }
  }

  const refreshPortalData = async () => {
    const token = localStorage.getItem('feeflow-token')
    const savedRole = role || (localStorage.getItem('feeflow-role') as UserRole | null)
    if (!token || savedRole === 'student') return

    try {
      const [settings, clearances, activityLogs] = await Promise.all([
        apiRequest<{ countries?: string[]; branches?: Record<string, string[]> }>('/api/settings'),
        apiRequest<Array<Record<string, unknown>>>('/api/clearances'),
        apiRequest<Activity[]>('/api/activities'),
      ])
      if (Array.isArray(settings.countries) && settings.countries.length > 0) {
        setCountries(settings.countries)
      }
      if (settings.branches && typeof settings.branches === 'object') {
        setBranchCounsellors(settings.branches as Record<string, string[]>)
      }
      if (Array.isArray(clearances)) {
        setClearanceRequests(clearances.map(mapClearance))
      }
      if (Array.isArray(activityLogs)) {
        setActivitiesState(activityLogs.map((log: any) => ({
          id: log.id || log._id,
          adminName: log.adminName,
          adminEmail: log.adminEmail,
          action: log.action,
          description: log.description,
          timestamp: log.timestamp,
          ipAddress: log.ipAddress,
          location: log.location,
        })))
      }
    } catch {
      // keep local defaults
    }
  }

  useEffect(() => {
    void refreshPortalData()
  }, [currentUser?.id, role])

  useEffect(() => {
    if (role) localStorage.setItem('feeflow-role', role)
    else localStorage.removeItem('feeflow-role')
  }, [role])

  useEffect(() => {
    if (currentUser) localStorage.setItem(STORAGE_USER, JSON.stringify(currentUser))
    else localStorage.removeItem(STORAGE_USER)
  }, [currentUser])

  useEffect(() => {
    if (activeStudent) localStorage.setItem('feeflow-active-student', JSON.stringify(activeStudent))
    else localStorage.removeItem('feeflow-active-student')
  }, [activeStudent])

  const logout = () => {
    const token = localStorage.getItem('feeflow-token')
    const apiBase = import.meta.env.VITE_API_URL ?? ''
    if (token) {
      void fetch(`${apiBase}/api/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {})
    }
    setRole(null)
    setCurrentUser(null)
    setActiveStudent(null)
    localStorage.removeItem('feeflow-token')
    localStorage.removeItem('feeflow-role')
    localStorage.removeItem(STORAGE_USER)
    localStorage.removeItem('feeflow-active-student')
  }

  const addToast = (toast: Omit<Toast, 'id'>) => {
    const id = Math.random().toString(36).slice(2)
    setToasts((prev) => [...prev, { ...toast, id }])
    setTimeout(() => removeToast(id), 4000)
  }

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }

  const addCountry = (country: string) => {
    setCountries((curr) => {
      const next = [...curr, country].sort()
      void persistSettings(next, branchCounsellors)
      return next
    })
    addToast({ title: 'Country Added', description: `Successfully added ${country} to registry.`, variant: 'success' })
  }

  const removeCountry = (country: string) => {
    setCountries((curr) => {
      const next = curr.filter((c) => c !== country)
      void persistSettings(next, branchCounsellors)
      return next
    })
    addToast({ title: 'Country Removed', description: `Removed ${country} from registry.`, variant: 'success' })
  }

  const addBranch = (branch: string) => {
    setBranchCounsellors((curr) => {
      const next = { ...curr, [branch]: [] }
      void persistSettings(countries, next)
      return next
    })
    addToast({ title: 'Branch Created', description: `Successfully created ${branch} branch.`, variant: 'success' })
  }

  const removeBranch = (branch: string) => {
    setBranchCounsellors((curr) => {
      const copy = { ...curr }
      delete copy[branch]
      void persistSettings(countries, copy)
      return copy
    })
    addToast({ title: 'Branch Removed', description: `Successfully deleted ${branch} branch.`, variant: 'success' })
  }

  const addCounsellor = (branch: string, name: string) => {
    setBranchCounsellors((curr) => {
      const next = { ...curr, [branch]: [...(curr[branch] || []), name].sort() }
      void persistSettings(countries, next)
      return next
    })
    addToast({ title: 'Counsellor Added', description: `Assigned ${name} to ${branch} branch.`, variant: 'success' })
  }

  const removeCounsellor = (branch: string, name: string) => {
    setBranchCounsellors((curr) => {
      const next = { ...curr, [branch]: (curr[branch] || []).filter((c) => c !== name) }
      void persistSettings(countries, next)
      return next
    })
    addToast({ title: 'Counsellor Removed', description: `Removed ${name} from ${branch} branch.`, variant: 'success' })
  }

  const shiftCounsellor = (fromBranch: string, toBranch: string, name: string) => {
    setBranchCounsellors((curr) => {
      const next = {
        ...curr,
        [fromBranch]: (curr[fromBranch] || []).filter((c) => c !== name),
        [toBranch]: [...(curr[toBranch] || []), name].sort(),
      }
      void persistSettings(countries, next)
      return next
    })
    addToast({ title: 'Counsellor Shifted', description: `Successfully moved ${name} to ${toBranch}.`, variant: 'success' })
  }

  const addClearanceRequest = async (req: Omit<FeeClearanceRequest, 'id' | 'requestDate' | 'status'>) => {
    const token = localStorage.getItem('feeflow-token')
    const payload = { ...req, requestDate: new Date().toISOString(), status: 'pending' as const }

    if (token) {
      try {
        const created = await apiRequest<Record<string, unknown>>('/api/clearances', {
          method: 'POST',
          body: JSON.stringify(payload),
        })
        setClearanceRequests((curr) => [mapClearance(created), ...curr])
        addToast({ title: 'Clearance Request Submitted', description: 'Request is queued for admin approval.', variant: 'success' })
        return
      } catch {
        // fall through
      }
    }

    const newReq: FeeClearanceRequest = {
      ...req,
      id: `req-${Math.random().toString(36).slice(2)}`,
      requestDate: new Date().toISOString(),
      status: 'pending',
    }
    setClearanceRequests((curr) => [newReq, ...curr])
    addToast({ title: 'Clearance Request Submitted', description: 'Request is queued for admin approval.', variant: 'success' })
  }

  const processClearanceRequest = async (id: string, exchangeRate: number, status: 'approved' | 'rejected') => {
    const inrAmount = status === 'approved'
      ? Math.round((clearanceRequests.find((r) => r.id === id)?.amount || 0) * exchangeRate)
      : undefined

    const token = localStorage.getItem('feeflow-token')
    if (token) {
      try {
        await apiRequest(`/api/clearances/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status, exchangeRate, inrAmount, clearedDate: new Date().toISOString() }),
        })
      } catch {
        addToast({ title: 'Update failed', description: 'Could not update clearance on server.', variant: 'error' })
        return
      }
    }

    setClearanceRequests((curr) =>
      curr.map((r) => {
        if (r.id !== id) return r
        return { ...r, status, exchangeRate, inrAmount, clearedDate: new Date().toISOString() }
      }),
    )
    addToast({
      title: status === 'approved' ? 'Request Approved' : 'Request Rejected',
      description: status === 'approved' ? `Fee cleared. Rate: ${exchangeRate}. INR calculated.` : 'Request has been rejected.',
      variant: status === 'approved' ? 'success' : 'info',
    })
  }

  const logActivity = async (action: string, description: string, isExport = false): Promise<Activity | null> => {
    // IP address and identity are always set server-side from the verified JWT.
    // The client only sends action, description, and optional GPS location.
    let locationStr = 'unknown'

    if (isExport) {
      if (!('geolocation' in navigator)) {
        addToast({ title: 'Location Check Failed', description: 'Geolocation service is unavailable on this device.', variant: 'error' })
        return null
      }
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 6000, enableHighAccuracy: true })
        })
        locationStr = `GPS Verified (Lat: ${pos.coords.latitude.toFixed(4)}, Long: ${pos.coords.longitude.toFixed(4)})`
      } catch {
        addToast({ title: 'Location Permission Required', description: 'Location access is MANDATORY to export sensitive data.', variant: 'error' })
        return null
      }
    }

    const newLog: Activity = {
      id: `act-${Date.now()}`,
      adminName: currentUser?.name || 'Administrator',
      adminEmail: currentUser?.email || '',
      action,
      description,
      timestamp: new Date().toISOString(),
      ipAddress: '',
      location: locationStr,
    }

    try {
      await apiRequest('/api/activities', { method: 'POST', body: JSON.stringify(newLog) })
    } catch {
      // non-blocking
    }

    setActivitiesState((prev) => [newLog, ...prev])
    if (isStudentRecordUpdateAction(action)) {
      notifyStudentRecordUpdated()
    }
    return newLog
  }

  return (
    <AppContext.Provider
      value={{
        role,
        setRole,
        currentUser,
        setCurrentUser,
        logout,
        activeStudent,
        setActiveStudent,
        toasts,
        addToast,
        removeToast,
        sidebarOpen,
        setSidebarOpen,
        sidebarCollapsed,
        setSidebarCollapsed,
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
        processClearanceRequest,
        activities: activitiesState,
        logActivity,
        refreshPortalData,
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
