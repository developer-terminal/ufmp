import { useEffect, useState } from 'react'
import type { Student } from '@/types'
import { useApp } from '@/context/AppContext'
import { apiRequest } from '@/utils/api'

export function useStudentSelf() {
  const { activeStudent, setActiveStudent, currentUser } = useApp()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const token = localStorage.getItem('feeflow-token')
    const studentId = currentUser?.studentId
    if (!token || !studentId) {
      setLoading(false)
      return
    }

    setLoading(true)
    apiRequest<Student>(`/api/students/${encodeURIComponent(String(studentId))}`)
      .then((data) => {
        setActiveStudent(data)
        setError(null)
      })
      .catch((err: Error) => {
        setError(err.message || 'Could not load student profile.')
      })
      .finally(() => setLoading(false))
  }, [currentUser?.studentId, setActiveStudent])

  return { student: activeStudent, loading, error }
}
