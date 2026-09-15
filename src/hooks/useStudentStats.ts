import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '@/utils/api'
import { studentListQuery, type StudentListParams, type StudentStatsResponse } from '@/types/studentList'

const emptyTotals = { USD: 0, INR: 0, RUB: 0 }

function emptyFeeBreakdown() {
  return {
    tuition: { ...emptyTotals },
    hostel: { ...emptyTotals },
    mess: { ...emptyTotals },
    otac: { ...emptyTotals },
  }
}

const emptyStats: StudentStatsResponse = {
  totalStudents: 0,
  rusticatedCount: 0,
  billedCount: 0,
  pendingCount: 0,
  paidCount: 0,
  excessCount: 0,
  overdueCount: 0,
  partialCount: 0,
  programFeeUsd: 0,
  pending: { ...emptyTotals },
  paid: { ...emptyTotals },
  excess: { ...emptyTotals },
  overdue: { ...emptyTotals },
  fixed: { ...emptyTotals },
  academic: { ...emptyTotals },
  hostel: { ...emptyTotals },
  mess: { ...emptyTotals },
  otac: { ...emptyTotals },
  feeBreakdown: {
    fixed: emptyFeeBreakdown(),
    paid: emptyFeeBreakdown(),
    pending: emptyFeeBreakdown(),
  },
  normalizedUsd: {
    totalDue: 0,
    paid: 0,
    pendingOutstanding: 0,
    excess: 0,
    overdue: 0,
  },
  byUniversity: [],
  bySession: [],
  byUniversitySession: [],
  universities: [],
  sessions: [],
  branches: [],
}

export function useStudentStats(params: StudentListParams = {}) {
  const [stats, setStats] = useState<StudentStatsResponse>(emptyStats)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const query = studentListQuery({ ...params, page: undefined, limit: undefined })

  const refresh = useCallback(async () => {
    const token = localStorage.getItem('feeflow-token')
    if (!token) {
      setStats(emptyStats)
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const data = await apiRequest<StudentStatsResponse>(`/api/students/stats${query}`, {
        cache: 'no-store',
      })
      setStats({
        ...emptyStats,
        ...data,
        mess: data.mess ?? emptyStats.mess,
        otac: data.otac ?? emptyStats.otac,
        feeBreakdown: {
          fixed: { ...emptyFeeBreakdown(), ...data.feeBreakdown?.fixed },
          paid: { ...emptyFeeBreakdown(), ...data.feeBreakdown?.paid },
          pending: { ...emptyFeeBreakdown(), ...data.feeBreakdown?.pending },
        },
        normalizedUsd: data.normalizedUsd ?? emptyStats.normalizedUsd,
      })
      setError(null)
    } catch (err: any) {
      setStats(emptyStats)
      setError(err?.message || 'Could not load stats.')
    } finally {
      setLoading(false)
    }
  }, [query])

  useEffect(() => {
    void refresh()
  }, [refresh])

  return { stats, loading, error, refresh }
}
