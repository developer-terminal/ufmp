import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '@/utils/api'
import { studentListQuery, type StudentListParams, type StudentListResponse } from '@/types/studentList'
import type { Student } from '@/types'

export function useStudentList(params: StudentListParams) {
  const [items, setItems] = useState<Student[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const query = studentListQuery(params)

  const refresh = useCallback(async () => {
    const token = localStorage.getItem('feeflow-token')
    if (!token) {
      setItems([])
      setTotal(0)
      setError(null)
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const data = await apiRequest<StudentListResponse>(`/api/students${query}`)
      setItems(Array.isArray(data.items) ? data.items : [])
      setTotal(Number(data.total) || 0)
      setError(null)
    } catch (err: any) {
      setItems([])
      setTotal(0)
      setError(err?.message || 'Could not load students.')
    } finally {
      setLoading(false)
    }
  }, [query])

  useEffect(() => {
    void refresh()
  }, [refresh])

  return { items, total, loading, error, refresh }
}
