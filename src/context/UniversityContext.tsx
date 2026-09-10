import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { universities as fallbackUniversities } from '@/data/universities'
import type { University } from '@/types'
import { apiRequest } from '@/utils/api'

function normalizeUniversityRow(row: University & { _id?: string; active?: boolean }): University {
  const id = String(row.id || row._id || row.code || row.name)
  const feeCatalogs = row.feeCatalogs?.length
    ? row.feeCatalogs
    : row.session && row.years?.length
      ? [{
          session: row.session,
          currencyNote: row.currencyNote,
          grandTotal: row.grandTotal || {},
          years: row.years,
          notes: row.notes,
        }]
      : []
  return {
    ...row,
    id,
    feeCatalogs,
    status: (row.status === 'inactive' || row.active === false) ? 'inactive' : 'active',
  }
}

function mapUniversityRows(data: unknown): University[] {
  return Array.isArray(data) && data.length > 0
    ? data.map((row) => normalizeUniversityRow(row as University & { _id?: string; active?: boolean }))
    : fallbackUniversities
}

interface UniversityContextValue {
  /** University list for forms/filters (all when admin has no managed codes). */
  universities: University[]
  /** Full fee catalog — all universities regardless of admin scope. */
  catalogUniversities: University[]
  loading: boolean
  addUniversity: (university: University) => Promise<void>
  updateUniversity: (university: University) => Promise<void>
  deleteUniversity: (id: string) => Promise<void>
  refreshUniversities: () => Promise<void>
  refreshCatalogUniversities: () => Promise<void>
}

const UniversityContext = createContext<UniversityContextValue | undefined>(undefined)

export function UniversityProvider({ children }: { children: ReactNode }) {
  const [universities, setUniversities] = useState<University[]>(fallbackUniversities)
  const [catalogUniversities, setCatalogUniversities] = useState<University[]>(fallbackUniversities)
  const [loading, setLoading] = useState(true)

  const refreshUniversities = async () => {
    const token = localStorage.getItem('feeflow-token')
    if (!token) {
      setUniversities(fallbackUniversities)
      return
    }

    try {
      const data = await apiRequest<University[]>('/api/universities')
      setUniversities(mapUniversityRows(data))
    } catch {
      setUniversities(fallbackUniversities)
    }
  }

  const refreshCatalogUniversities = async () => {
    const token = localStorage.getItem('feeflow-token')
    if (!token) {
      setCatalogUniversities(fallbackUniversities)
      return
    }

    try {
      const data = await apiRequest<University[]>('/api/universities?catalog=1')
      setCatalogUniversities(mapUniversityRows(data))
    } catch {
      setCatalogUniversities(fallbackUniversities)
    }
  }

  const refreshAll = async () => {
    setLoading(true)
    try {
      await Promise.all([refreshUniversities(), refreshCatalogUniversities()])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refreshAll()
  }, [])

  const addUniversity = async (university: University) => {
    await apiRequest('/api/universities', { method: 'POST', body: JSON.stringify(university) })
    await refreshAll()
  }

  const updateUniversity = async (university: University) => {
    await apiRequest(`/api/universities/${university.id}`, { method: 'PATCH', body: JSON.stringify(university) })
    await refreshAll()
  }

  const deleteUniversity = async (id: string) => {
    await apiRequest(`/api/universities/${id}`, { method: 'PATCH', body: JSON.stringify({ active: false }) })
    await refreshAll()
  }

  return (
    <UniversityContext.Provider value={{
      universities,
      catalogUniversities,
      loading,
      addUniversity,
      updateUniversity,
      deleteUniversity,
      refreshUniversities,
      refreshCatalogUniversities,
    }}>
      {children}
    </UniversityContext.Provider>
  )
}

export function useUniversities() {
  const context = useContext(UniversityContext)
  if (!context) throw new Error('useUniversities must be used within a UniversityProvider')
  return context
}
