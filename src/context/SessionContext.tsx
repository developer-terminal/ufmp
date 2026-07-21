import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { SESSIONS, SESSION_DURATION_YEARS } from '@/constants'
import type { Session } from '@/types'

interface SessionContextValue {
  sessions: Session[]
  addSession: (session: Omit<Session, 'id'> & { id?: string }) => void
  updateSession: (session: Session) => void
  deleteSession: (id: string) => void
}

const SessionContext = createContext<SessionContextValue | undefined>(undefined)
const STORAGE_KEY = 'feeflow-sessions'

function buildInitialSessions(): Session[] {
  return SESSIONS.map((s) => ({
    ...s,
    status: s.id === '2024-2030'
      ? ('active' as const)
      : s.startYear >= 2025
        ? ('upcoming' as const)
        : ('completed' as const),
  }))
}

function loadSessions(): Session[] {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (stored) {
    try {
      const parsed = JSON.parse(stored) as Session[]
      if (parsed.length > 0 && parsed.every((s) => s.endYear - s.startYear === SESSION_DURATION_YEARS)) {
        return parsed
      }
    } catch {
      // fall through to defaults
    }
  }
  return buildInitialSessions()
}

export function makeSessionFromStartYear(
  startYear: number,
  status: Session['status'] = 'upcoming',
): Session {
  const endYear = startYear + SESSION_DURATION_YEARS
  const name = `${startYear}-${endYear}`
  return { id: name, name, startYear, endYear, status }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [sessions, setSessions] = useState<Session[]>(loadSessions)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions))
  }, [sessions])

  const addSession = (session: Omit<Session, 'id'> & { id?: string }) => {
    const endYear = session.endYear ?? session.startYear + SESSION_DURATION_YEARS
    const name = session.name || `${session.startYear}-${endYear}`
    const id = session.id ?? name
    setSessions((current) => {
      if (current.some((s) => s.id === id)) return current
      return [...current, { id, name, startYear: session.startYear, endYear, status: session.status }].sort(
        (a, b) => b.startYear - a.startYear,
      )
    })
  }

  const updateSession = (session: Session) => {
    setSessions((current) =>
      current.map((item) => (item.id === session.id ? session : item)).sort((a, b) => b.startYear - a.startYear),
    )
  }

  const deleteSession = (id: string) => {
    setSessions((current) => current.filter((s) => s.id !== id))
  }

  return (
    <SessionContext.Provider value={{ sessions, addSession, updateSession, deleteSession }}>
      {children}
    </SessionContext.Provider>
  )
}

export function useSessions() {
  const context = useContext(SessionContext)
  if (!context) throw new Error('useSessions must be used within a SessionProvider')
  return context
}
