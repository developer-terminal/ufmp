import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { universities as fallbackUniversities } from '@/data/universities'
import type { University } from '@/types'
import { apiRequest } from '@/utils/api'

interface UniversityContextValue {
  universities: University[]
  loading: boolean
  addUniversity: (university: University) => Promise<void>
  updateUniversity: (university: University) => Promise<void>
  deleteUniversity: (id: string) => Promise<void>
  refreshUniversities: () => Promise<void>
}

const UniversityContext = createContext<UniversityContextValue | undefined>(undefined)

export function UniversityProvider({ children }: { children: ReactNode }) {
  const [universities, setUniversities] = useState<University[]>(fallbackUniversities)
  const [loading, setLoading] = useState(true)

  const refreshUniversities = async () => {
    const token = localStorage.getItem('feeflow-token')
    if (!token) {
      setUniversities(fallbackUniversities)
      setLoading(false)
      return
    }

    setLoading(true)
    try {
      const data = await apiRequest<University[]>('/api/universities')
      setUniversities(Array.isArray(data) && data.length > 0 ? data : fallbackUniversities)
    } catch {
      setUniversities(fallbackUniversities)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refreshUniversities()
  }, [])

  const addUniversity = async (university: University) => {
    await apiRequest('/api/universities', { method: 'POST', body: JSON.stringify(university) })
    await refreshUniversities()
  }

  const updateUniversity = async (university: University) => {
    await apiRequest(`/api/universities/${university.id}`, { method: 'PATCH', body: JSON.stringify(university) })
    await refreshUniversities()
  }

  const deleteUniversity = async (id: string) => {
    await apiRequest(`/api/universities/${id}`, { method: 'PATCH', body: JSON.stringify({ active: false }) })
    await refreshUniversities()
  }

  return (
    <UniversityContext.Provider value={{ universities, loading, addUniversity, updateUniversity, deleteUniversity, refreshUniversities }}>
      {children}
    </UniversityContext.Provider>
  )
}

export function useUniversities() {
  const context = useContext(UniversityContext)
  if (!context) throw new Error('useUniversities must be used within a UniversityProvider')
  return context
}
