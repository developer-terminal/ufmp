import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@/types'
import { apiRequest } from '@/utils/api'
import { SESSION_DURATION_YEARS } from '@/constants'

interface SessionContextValue {
  sessions: Session[]
  loading: boolean
  addSession: (session: Omit<Session, 'id'> & { id?: string }) => Promise<void>
  updateSession: (session: Session) => Promise<void>
  deleteSession: (id: string) => Promise<void>
  refreshSessions: () => Promise<void>
}

const SessionContext = createContext<SessionContextValue | undefined>(undefined)

export function makeSessionFromStartYear(
  startYear: number,
  status: Session['status'] = 'upcoming',
): Session {
  const endYear = startYear + SESSION_DURATION_YEARS
  const name = `${startYear}-${endYear}`
  return { id: name, name, startYear, endYear, status }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [sessions, setSessions] = useState<Session[]>([])
  const [loading, setLoading] = useState(true)

  const refreshSessions = async () => {
    const token = localStorage.getItem('feeflow-token')
    if (!token) {
      setSessions([])
      setLoading(false)
      return
    }

    setLoading(true)
    try {
      const data = await apiRequest<Session[]>('/api/sessions')
      setSessions(Array.isArray(data) ? data : [])
    } catch {
      setSessions([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refreshSessions()
  }, [])

  const addSession = async (session: Omit<Session, 'id'> & { id?: string }) => {
    const endYear = session.endYear ?? session.startYear + SESSION_DURATION_YEARS
    const name = session.name || `${session.startYear}-${endYear}`
    await apiRequest('/api/sessions', {
      method: 'POST',
      body: JSON.stringify({ name, startYear: session.startYear, endYear, status: session.status }),
    })
    await refreshSessions()
  }

  const updateSession = async (session: Session) => {
    await apiRequest(`/api/sessions/${encodeURIComponent(session.id)}`, {
      method: 'PATCH',
      body: JSON.stringify(session),
    })
    await refreshSessions()
  }

  const deleteSession = async (id: string) => {
    await apiRequest(`/api/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' })
    await refreshSessions()
  }

  return (
    <SessionContext.Provider value={{ sessions, loading, addSession, updateSession, deleteSession, refreshSessions }}>
      {children}
    </SessionContext.Provider>
  )
}

export function useSessions() {
  const context = useContext(SessionContext)
  if (!context) throw new Error('useSessions must be used within a SessionProvider')
  return context
}
