import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Student } from '@/types'
import { apiRequest } from '@/utils/api'
import { matchesStudentIdentifier } from '@/utils/studentId'

interface StudentContextType {
  students: Student[]
  loading: boolean
  source: 'api' | 'local'
  loadError: string | null
  refreshStudents: () => Promise<void>
  getStudentById: (id: string) => Student | undefined
}

const StudentContext = createContext<StudentContextType | undefined>(undefined)

export function StudentProvider({ children }: { children: ReactNode }) {
  const [students, setStudents] = useState<Student[]>([])
  const [loading, setLoading] = useState(true)
  const [source, setSource] = useState<'api' | 'local'>('local')
  const [loadError, setLoadError] = useState<string | null>(null)

  const refreshStudents = async () => {
    const token = localStorage.getItem('feeflow-token')
    if (!token) {
      setStudents([])
      setSource('local')
      setLoadError(null)
      setLoading(false)
      return
    }

    setLoading(true)
    try {
      const data = await apiRequest<Student[]>('/api/students')
      if (Array.isArray(data)) {
        setStudents([...data])
        setSource('api')
        setLoadError(data.length === 0 ? 'No students found in the database. Run npm run reset:students -- --confirm' : null)
      } else {
        setStudents([])
        setSource('api')
        setLoadError('Invalid student list response from API.')
      }
    } catch (err: any) {
      setStudents([])
      setSource('api')
      setLoadError(err?.message || 'Could not load students from the API.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refreshStudents()
  }, [])

  useEffect(() => {
    const onFocus = () => {
      if (localStorage.getItem('feeflow-token')) {
        void refreshStudents()
      }
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [])

  const getStudentById = (id: string) => {
    return students.find((s) => matchesStudentIdentifier(s, id))
  }

  return (
    <StudentContext.Provider value={{ students, loading, source, loadError, refreshStudents, getStudentById }}>
      {children}
    </StudentContext.Provider>
  )
}

export function useStudents() {
  const ctx = useContext(StudentContext)
  if (!ctx) throw new Error('useStudents must be used within StudentProvider')
  return ctx
}
