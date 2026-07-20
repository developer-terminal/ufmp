import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Student } from '@/types'
import { apiRequest } from '@/utils/api'
import {
  students as localStudents,
  setStudentsFromApi,
  getStudentById as getLocalStudentById,
} from '@/data/mockData'

interface StudentContextType {
  students: Student[]
  loading: boolean
  source: 'api' | 'local'
  refreshStudents: () => Promise<void>
  getStudentById: (id: string) => Student | undefined
}

const StudentContext = createContext<StudentContextType | undefined>(undefined)

export function StudentProvider({ children }: { children: ReactNode }) {
  const [students, setStudents] = useState<Student[]>(localStudents)
  const [loading, setLoading] = useState(true)
  const [source, setSource] = useState<'api' | 'local'>('local')

  const refreshStudents = async () => {
    const token = localStorage.getItem('feeflow-token')
    if (!token) {
      setStudents([...localStudents])
      setSource('local')
      setLoading(false)
      return
    }

    try {
      const data = await apiRequest<Student[]>('/api/students')
      if (Array.isArray(data) && data.length > 0) {
        setStudentsFromApi(data)
        setStudents([...data])
        setSource('api')
      } else {
        setStudents([...localStudents])
        setSource('local')
      }
    } catch {
      setStudents([...localStudents])
      setSource('local')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refreshStudents()
  }, [])

  const getStudentById = (id: string) => {
    return students.find((s) => s.id === id || s.sdmId === id) || getLocalStudentById(id)
  }

  return (
    <StudentContext.Provider value={{ students, loading, source, refreshStudents, getStudentById }}>
      {children}
    </StudentContext.Provider>
  )
}

export function useStudents() {
  const ctx = useContext(StudentContext)
  if (!ctx) throw new Error('useStudents must be used within StudentProvider')
  return ctx
}
