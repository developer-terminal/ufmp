import { useEffect, useState } from 'react'
import type { Student } from '@/types'
import { useApp } from '@/context/AppContext'
import { apiRequest } from '@/utils/api'
import { hasSession } from '@/utils/session'

export function useStudentSelf() {
  const { activeStudent, setActiveStudent, currentUser } = useApp()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!hasSession() || currentUser?.role !== 'student') {
      setLoading(false)
      return
    }

    setLoading(true)
    apiRequest<Student>('/api/students/me')
      .then((data) => {
        setActiveStudent(data)
        setError(null)
      })
      .catch((err: Error) => {
        setError(err.message || 'Could not load student profile.')
      })
      .finally(() => setLoading(false))
  }, [currentUser?.role, currentUser?.studentId, setActiveStudent])

  return { student: activeStudent, loading, error }
}
