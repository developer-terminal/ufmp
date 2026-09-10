import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import type { Student } from '@/types'
import { matchesStudentIdentifier } from '@/utils/studentId'

interface StudentContextType {
  students: Student[]
  loading: boolean
  source: 'api' | 'local'
  loadError: string | null
  refreshStudents: () => Promise<void>
  getStudentById: (id: string) => Student | undefined
  cacheStudents: (rows: Student[]) => void
}

const StudentContext = createContext<StudentContextType | undefined>(undefined)

export function StudentProvider({ children }: { children: ReactNode }) {
  const [students, setStudents] = useState<Student[]>([])

  const cacheStudents = useCallback((rows: Student[]) => {
    if (!rows.length) return
    setStudents((prev) => {
      const map = new Map(prev.map((s) => [s.id, s]))
      rows.forEach((row) => map.set(row.id, row))
      const next = Array.from(map.values())
      return next.length > 400 ? next.slice(-400) : next
    })
  }, [])

  const getStudentById = useCallback((id: string) => {
    return students.find((s) => matchesStudentIdentifier(s, id))
  }, [students])

  const refreshStudents = useCallback(async () => {}, [])

  return (
    <StudentContext.Provider
      value={{
        students,
        loading: false,
        source: 'api',
        loadError: null,
        refreshStudents,
        getStudentById,
        cacheStudents,
      }}
    >
      {children}
    </StudentContext.Provider>
  )
}

export function useStudents() {
  const ctx = useContext(StudentContext)
  if (!ctx) throw new Error('useStudents must be used within StudentProvider')
  return ctx
}
