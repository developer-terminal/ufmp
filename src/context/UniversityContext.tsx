import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { universities as initialUniversities } from '@/data/universities'
import type { University } from '@/types'

interface UniversityContextValue {
  universities: University[]
  addUniversity: (university: University) => void
  updateUniversity: (university: University) => void
  deleteUniversity: (id: string) => void
}

const UniversityContext = createContext<UniversityContextValue | undefined>(undefined)
const STORAGE_KEY = 'feeflow-universities'

export function UniversityProvider({ children }: { children: ReactNode }) {
  const [universities, setUniversities] = useState<University[]>(() => {
    const storedUniversities = localStorage.getItem(STORAGE_KEY)
    if (storedUniversities) {
      const parsed = JSON.parse(storedUniversities) as University[]
      if (parsed.length < initialUniversities.length) {
        localStorage.removeItem(STORAGE_KEY)
        return initialUniversities
      }
      return parsed
    }
    return initialUniversities
  })

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(universities))
  }, [universities])

  const addUniversity = (university: University) => {
    setUniversities((current) => [...current, university])
  }

  const updateUniversity = (university: University) => {
    setUniversities((current) => current.map((item) => item.id === university.id ? university : item))
  }

  const deleteUniversity = (id: string) => {
    setUniversities((current) => current.filter((university) => university.id !== id))
  }

  return <UniversityContext.Provider value={{ universities, addUniversity, updateUniversity, deleteUniversity }}>{children}</UniversityContext.Provider>
}

export function useUniversities() {
  const context = useContext(UniversityContext)
  if (!context) throw new Error('useUniversities must be used within a UniversityProvider')
  return context
}
